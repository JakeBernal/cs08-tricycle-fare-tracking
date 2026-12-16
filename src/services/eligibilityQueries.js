// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
import { requireReviewer } from '../middleware/eligibilityAccess.js';
import { EligibilityError, requireId, instant, states, effectiveEligibility } from './eligibilityPolicy.js';
import { passengerActivation } from './passengerActivation.js';
import { recordedDocumentType } from './registrationEvidence.js';
const dateFields = ['created_at','submitted_at','decided_at','valid_from','valid_until','enrollment_ends_at'];
const applicationFields = ['id','user_id','category','status','revision','previous_application_id','decision_reason'];
const selectApplication = [...applicationFields.map(field => 'a.' + field), ...dateFields.map(field => `CAST(a.${field} AS CHAR) AS ${field}`)].join(', ');
const stamp = value => value == null ? null : Number.isFinite(instant(value)) ? new Date(instant(value)).toISOString() : null;
export function applicationPublic(row) {
    return { id: row.id, category: row.category, status: row.status, effective_status: row.status === 'approved' ? effectiveEligibility(row).status : row.status, revision: row.revision,
        previous_application_id: row.previous_application_id, decision_reason: row.decision_reason,
        ...Object.fromEntries(dateFields.map(field => [field, stamp(row[field])])) };
}
export function pageOptions(query = {}) {
    const integer = (value, fallback, maximum) => {
        if (value === undefined) return fallback;
        if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > maximum) throw new EligibilityError('Invalid pagination.');
        return Number(value);
    };
    const page = integer(query.page, 1, 1000000), pageSize = integer(query.page_size, 10, 20);
    if (query.status !== undefined && query.status !== '' && !states.includes(query.status)) throw new EligibilityError('Invalid application status.');
    if (query.category !== undefined && query.category !== '' && !['student','senior','pwd'].includes(query.category)) throw new EligibilityError('Invalid category filter.');
    if(query.q!==undefined&&(typeof query.q!=='string'||query.q.trim().length>150))throw new EligibilityError('Search must be at most 150 characters.');
    return { page, pageSize, offset: (page - 1) * pageSize, status: query.status || '', category: query.category || '',q:query.q?.trim()||'' };
}
export function createEligibilityQueries(database, service) {
    async function passenger(userId) {
        const [rows] = await database.execute("SELECT id FROM users WHERE id = ? AND role = 'passenger'", [requireId(userId)]);
        if (rows.length !== 1) throw new EligibilityError('Passenger account not found.', 404);
    }
    return {
        async summary(actorId) {
            await passenger(actorId);
            const [[profile]] = await database.execute('SELECT declared_category, current_application_id, active_application_id FROM passenger_eligibility WHERE user_id = ?', [actorId]);
            return { declared_category: profile?.declared_category || 'regular', current_application_id: profile?.current_application_id || null,
                effective: await service.getEligibility(actorId), activation:await passengerActivation(database,{id:actorId,role:'passenger'}) };
        },
        async list(actorId, query, reviewer = false) {
            if (reviewer) await requireReviewer(database, actorId); else await passenger(actorId);
            const options = pageOptions(query), parameters = [actorId];
            let where = reviewer ? 'a.user_id <> ?' : 'a.user_id = ?';
            for (const key of ['status','category']) if (options[key]) { where += ` AND a.${key} = ?`; parameters.push(options[key]); }
            if(options.q){where+=' AND EXISTS (SELECT 1 FROM users s WHERE s.id=a.user_id AND (LOCATE(LOWER(?),LOWER(s.name))>0 OR LOCATE(LOWER(?),LOWER(s.email))>0))';parameters.push(options.q,options.q);}
            const [[count]] = await database.execute('SELECT COUNT(*) AS total FROM eligibility_applications a WHERE ' + where, parameters);
            // pageOptions permits only bounded integers. TiDB 8.5 rejects the
            // DOUBLE types mysql2 encodes for numeric LIMIT/OFFSET bindings.
            // Interpolate only those validated integers; bind all identities
            // and category/status filters as before.
            // Keep removed evidence in the audit trail, not in the current queue.
            const reviewFields = reviewer ? `, u.name AS passenger_name, u.email AS passenger_email,
                (SELECT GROUP_CONCAT(DISTINCT SUBSTRING(e.reason,16) SEPARATOR ',')
                 FROM eligibility_events e JOIN eligibility_documents d
                    ON d.id=e.document_id AND d.application_id=e.application_id
                 WHERE e.application_id=a.id AND d.purged_at IS NULL
                    AND e.event_type='document_added' AND e.reason LIKE 'Evidence type: %') AS document_types` : '';
            const [rows] = await database.execute(`SELECT ${selectApplication}${reviewFields} FROM eligibility_applications a
                ${reviewer ? 'JOIN users u ON u.id = a.user_id' : ''} WHERE ${where} ORDER BY a.id DESC LIMIT ${options.pageSize} OFFSET ${options.offset}`, parameters);
            const counts = {};
            if (reviewer) {
                const [groups] = await database.execute('SELECT status, COUNT(*) AS total FROM eligibility_applications WHERE user_id <> ? GROUP BY status', [actorId]);
                for (const group of groups) counts[group.status] = Number(group.total);
            }
            return { applications: rows.map(row => ({ ...applicationPublic(row), ...(reviewer ? { passenger: { id: row.user_id, name: row.passenger_name,email:row.passenger_email },document_types:row.document_types?.split(',')||[] } : {}) })),
                total: Number(count.total), page: options.page, page_size: options.pageSize, ...(reviewer ? { counts } : {}) };
        },
        async detail(actorId, applicationId, reviewer = false) {
            requireId(applicationId);
            if (reviewer) await requireReviewer(database, actorId); else await passenger(actorId);
            const [[row]] = await database.execute(`SELECT ${selectApplication}${reviewer ? ', u.name AS passenger_name, u.email AS passenger_email' : ''} FROM eligibility_applications a
                ${reviewer ? 'JOIN users u ON u.id = a.user_id' : ''} WHERE a.id = ? AND a.user_id ${reviewer ? '<>' : '='} ?`, [applicationId, actorId]);
            if (!row) throw new EligibilityError('Application not found.', 404);
            const [documents] = await database.execute(`SELECT id, mime_type, byte_size, width, height, validation_status, CAST(expires_at AS CHAR) AS expires_at,
                (SELECT e.reason FROM eligibility_events e WHERE e.document_id=eligibility_documents.id AND e.event_type='document_added' ORDER BY e.id ASC LIMIT 1) AS evidence_reason
                FROM eligibility_documents WHERE application_id = ? AND user_id = ? AND purged_at IS NULL ORDER BY id`, [row.id, row.user_id]);
            const [events] = await database.execute(`SELECT event_type, from_status, to_status, reason, CAST(created_at AS CHAR) AS created_at
                FROM eligibility_events WHERE application_id = ? ORDER BY id`, [row.id]);
            return { application: { ...applicationPublic(row), ...(reviewer ? { passenger: { id: row.user_id, name: row.passenger_name,email:row.passenger_email } } : {}) },
                documents: documents.map(doc => ({ id:doc.id,document_type:recordedDocumentType(doc.evidence_reason),mime_type:doc.mime_type,byte_size:doc.byte_size,width:doc.width,height:doc.height,validation_status:doc.validation_status,expires_at:stamp(doc.expires_at) })),
                activation:await passengerActivation(database,{id:row.user_id,role:'passenger'}),
                events: events.map(event => ({ event_type:event.event_type,from_status:event.from_status,to_status:event.to_status,reason:event.reason,created_at:stamp(event.created_at) })) };
        }
    };
}
