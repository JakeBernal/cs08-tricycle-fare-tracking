// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Injected DB/storage; synthetic development foundation only. No HTTP routes.
import { createHash } from 'node:crypto';
import { requireReviewer } from '../middleware/eligibilityAccess.js';
import { requireSyntheticMode, documentLimits } from './documentStorage.js';
import { EligibilityError, requireId, requireTransition, instant, sqlDate, decisionReason, approvalDates } from './eligibilityPolicy.js';
import { approvedApplicationSql, eligibilityWithRecovery } from './approvalLookup.js';
import { evidenceType, registrationEnrollmentEnd } from './registrationEvidence.js';

const applicationSelect = `SELECT a.*, CAST(a.valid_from AS CHAR) AS valid_from, CAST(a.valid_until AS CHAR) AS valid_until,
    CAST(a.enrollment_ends_at AS CHAR) AS enrollment_ends_at FROM eligibility_applications a`;
const documentsSelect = `SELECT d.*, CAST(d.expires_at AS CHAR) AS expires_at FROM eligibility_documents d`;
export function createEligibilityService({ database, storage, environment = 'disabled', syntheticOnly = false, staging = false, now = Date.now, limits: overrides } = {}) {
    const limits = documentLimits(overrides || storage?.limits);
    const gate = () => requireSyntheticMode(environment, syntheticOnly, staging);
    async function transaction(action, { storageLock = false } = {}) {
        gate();
        const connection = await database.getConnection();
        let began = false, commitAttempted = false, locked = false, destroyed = false;
        const createdKeys = [];
        try {
            if (storageLock) {
                const [[result]] = await connection.execute("SELECT GET_LOCK('trike-eligibility-storage', 1) AS acquired");
                if (Number(result?.acquired) !== 1) throw new EligibilityError('Private storage maintenance is busy.', 503);
                locked = true;
            }
            await connection.beginTransaction(); began = true;
            const result = await action(connection, createdKeys);
            commitAttempted = true;
            await connection.commit();
            return result;
        } catch (error) {
            if (began) {
                try { await connection.rollback(); }
                catch { connection.destroy(); destroyed = true; }
            }
            // A lost COMMIT acknowledgement can still mean committed metadata.
            // Keep those objects; authoritative reconciliation handles orphans.
            if (!commitAttempted) for (const key of createdKeys) await storage.remove(key).catch(() => {});
            throw error;
        } finally {
            if (locked && !destroyed) {
                try { await connection.execute("SELECT RELEASE_LOCK('trike-eligibility-storage')"); }
                catch { connection.destroy(); destroyed = true; }
            }
            if (!destroyed) connection.release();
        }
    }
    async function lockAccounts(connection, ids) {
        const ordered = [...new Set(ids.map(requireId))].sort((a, b) => a - b);
        const [rows] = await connection.execute(`SELECT id, role FROM users WHERE id IN (${ordered.map(() => '?').join(',')}) ORDER BY id FOR UPDATE`, ordered);
        if (rows.length !== ordered.length) throw new EligibilityError('Account unavailable.', 403);
        return new Map(rows.map(row => [row.id, row]));
    }
    async function profile(connection, userId) {
        await connection.execute('INSERT INTO passenger_eligibility (user_id) VALUES (?) ON DUPLICATE KEY UPDATE user_id = user_id', [userId]);
        const [[row]] = await connection.execute('SELECT * FROM passenger_eligibility WHERE user_id = ? FOR UPDATE', [userId]);
        return row;
    }
    async function application(connection, id) {
        const [[row]] = await connection.execute(applicationSelect + ' WHERE a.id = ? FOR UPDATE', [requireId(id)]);
        if (!row) throw new EligibilityError('Application not found.', 404);
        return row;
    }
    async function context(connection, actorId, applicationId) {
        const [[owner]] = await connection.execute('SELECT user_id FROM eligibility_applications WHERE id = ?', [requireId(applicationId)]);
        if (!owner) throw new EligibilityError('Application not found.', 404);
        const accounts = await lockAccounts(connection, [actorId, owner.user_id]);
        const person = await profile(connection, owner.user_id);
        const app = await application(connection, applicationId);
        return { accounts, person, app };
    }
    const requireOwner = (accounts, app, actorId) => {
        if (app.user_id !== actorId || accounts.get(actorId)?.role !== 'passenger') throw new EligibilityError('Application not found.', 404);
    };
    function revision(app, expectedRevision) {
        if (!Number.isSafeInteger(expectedRevision) || expectedRevision !== app.revision) throw new EligibilityError('Application changed. Reload before continuing.', 409);
    }
    async function event(connection, app, actor, type, from = null, to = null, reason = null, documentId = null) {
        await connection.execute(`INSERT INTO eligibility_events (application_id, actor_id, event_type, from_status, to_status, reason, document_id, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [app.id, actor, type, from, to, reason, documentId, sqlDate(now())]);
    }
    async function documents(connection, id) {
        const [rows] = await connection.execute(documentsSelect + ' WHERE d.application_id = ? FOR UPDATE', [id]);
        return rows.filter(row => !row.purged_at);
    }
    function readyEvidence(rows) {
        if (!rows.length || rows.length > limits.maxFiles || rows.some(row => row.validation_status !== 'ready' ||
            (row.expires_at != null && (!Number.isFinite(instant(row.expires_at)) || instant(row.expires_at) <= now())))) throw new EligibilityError('Current validated evidence is required.', 409);
    }
    return Object.freeze({
        async getEligibility(userId) {
            requireId(userId);
            const [users] = await database.execute("SELECT id FROM users WHERE id = ? AND role = 'passenger'", [userId]);
            if (users.length !== 1) throw new EligibilityError('Passenger account not found.', 404);
            const [rows] = await database.execute(`SELECT a.id, a.category, a.status, CAST(a.valid_from AS CHAR) AS valid_from, CAST(a.valid_until AS CHAR) AS valid_until
                FROM passenger_eligibility p LEFT JOIN eligibility_applications a ON a.id = p.active_application_id AND a.user_id = p.user_id WHERE p.user_id = ?`, [userId]);
            return eligibilityWithRecovery(database, userId, rows[0], now(), { recover: rows.length === 1 });
        },
        createApplication({ actorId, category, enrollmentEndsAt = null }) {
            if (!['student', 'senior', 'pwd'].includes(category)) throw new EligibilityError('A discount category is required.');
            if(enrollmentEndsAt!=null){if(category!=='student')throw new EligibilityError('Only Student applications require an enrollment end date.');enrollmentEndsAt=registrationEnrollmentEnd(enrollmentEndsAt,now());}
            return transaction(async connection => {
                const accounts = await lockAccounts(connection, [actorId]);
                if (accounts.get(actorId).role !== 'passenger') throw new EligibilityError('Passenger access is required.', 403);
                const person = await profile(connection, actorId);
                if (person.current_application_id) {
                    const current = await application(connection, person.current_application_id);
                    if (['draft', 'submitted'].includes(current.status)) throw new EligibilityError('An open application already exists.', 409);
                }
                const [[last]] = await connection.execute('SELECT COALESCE(MAX(attempt_number), 0) AS attempt FROM eligibility_applications WHERE user_id = ?', [actorId]);
                const [result] = await connection.execute(`INSERT INTO eligibility_applications (user_id, category, attempt_number, previous_application_id, enrollment_ends_at, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)`, [actorId, category, Number(last.attempt) + 1, person.current_application_id || null, enrollmentEndsAt == null ? null : sqlDate(instant(enrollmentEndsAt)), sqlDate(now())]);
                await connection.execute('UPDATE passenger_eligibility SET declared_category = ?, current_application_id = ?, revision = revision + 1 WHERE user_id = ?', [category, result.insertId, actorId]);
                await event(connection, { id: result.insertId }, actorId, 'created', null, 'draft');
                return { id: result.insertId, status: 'draft', revision: 1 };
            });
        },
        async addDocument({ actorId, applicationId, expectedRevision, bytes, filename, mimeType, synthetic, expiresAt = null, documentType=null }) {
            gate();
            if (expiresAt != null && (!Number.isFinite(instant(expiresAt)) || instant(expiresAt) <= now())) throw new EligibilityError('Invalid evidence expiry.');
            if (!storage) throw new EligibilityError('Private storage is unavailable.', 503);
            const prepared = storage.transactional ? await storage.prepare({bytes,filename,mimeType,synthetic,documentType}) : null;
            return transaction(async (connection, createdKeys) => {
                const { accounts, person, app } = await context(connection, actorId, applicationId);
                requireOwner(accounts, app, actorId); revision(app, expectedRevision);
                if(documentType)evidenceType(app.category,documentType);
                if (app.status !== 'draft' || person.current_application_id !== app.id) throw new EligibilityError('Only the current draft accepts evidence.', 409);
                const rows = await documents(connection, app.id);
                if (rows.length >= limits.maxFiles) throw new EligibilityError('Application document limit reached.', 413);
                const stored = prepared || await storage.put({ bytes, filename, mimeType, synthetic });
                if (!storage.transactional) createdKeys.push(stored.key);
                const [result] = await connection.execute(`INSERT INTO eligibility_documents (application_id, user_id, storage_key, mime_type, byte_size, width, height, sha256, validation_status, expires_at, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?)`, [app.id, actorId, stored.key, stored.mimeType, stored.byteSize, stored.width, stored.height, stored.sha256, expiresAt == null ? null : sqlDate(instant(expiresAt)), sqlDate(now())]);
                if (storage.transactional) await storage.write(connection, result.insertId, stored);
                await connection.execute('UPDATE eligibility_applications SET revision = revision + 1 WHERE id = ?', [app.id]);
                await event(connection, app, actorId, 'document_added', app.status, app.status, documentType?'Evidence type: '+documentType:null, result.insertId);
                return { id: result.insertId, revision: app.revision + 1 };
            }, { storageLock: true });
        },
        transition({ actorId, applicationId, expectedRevision, to, reason, validFrom, validUntil }) {
            if (!['submitted', 'approved', 'rejected', 'withdrawn', 'revoked'].includes(to)) throw new EligibilityError('Unsupported requested transition.');
            const cleanReason = decisionReason(reason, ['rejected', 'revoked'].includes(to));
            return transaction(async connection => {
                const { accounts, person, app } = await context(connection, actorId, applicationId);
                if (['submitted', 'withdrawn'].includes(to)) requireOwner(accounts, app, actorId);
                else await requireReviewer(connection, actorId, app.user_id, { lock: true });
                revision(app, expectedRevision); requireTransition(app.status, to);
                if (['submitted', 'approved', 'rejected'].includes(to) && person.current_application_id !== app.id) throw new EligibilityError('Only the current application can be decided.', 409);
                let dates = { validFrom: app.valid_from, validUntil: app.valid_until };
                if (['submitted', 'approved'].includes(to)) {
                    const rows = await documents(connection, app.id); readyEvidence(rows);
                    if (storage?.transactional) await storage.validateEvidence(connection, rows);
                    if (to === 'approved') dates = approvalDates(app, rows, { validFrom, validUntil }, now());
                }
                if (to === 'approved' || to === 'revoked') {
                    // The pointer can be stale. Lock the same unique approval recovery
                    // reads, including expired rows that still occupy the unique key.
                    const [[previous]] = await connection.execute(approvedApplicationSql + ' FOR UPDATE', [app.user_id]);
                    if (to === 'revoked' && previous?.id !== app.id) throw new EligibilityError('Application is not the active approval.', 409);
                    if (to === 'approved' && previous) {
                        requireTransition(previous.status, 'superseded');
                        await connection.execute("UPDATE eligibility_applications SET status = 'superseded', revision = revision + 1 WHERE id = ?", [previous.id]);
                        await event(connection, previous, actorId, 'superseded', 'approved', 'superseded', 'Replaced by a new approval.');
                    }
                }
                const reviewer = ['approved', 'rejected', 'revoked'].includes(to) ? actorId : app.reviewed_by;
                await connection.execute(`UPDATE eligibility_applications SET status = ?, revision = revision + 1, reviewed_by = ?, decision_reason = ?, valid_from = ?, valid_until = ?,
                    submitted_at = CASE WHEN ? = 'submitted' THEN ? ELSE submitted_at END,
                    decided_at = CASE WHEN ? IN ('approved','rejected','revoked') THEN ? ELSE decided_at END WHERE id = ?`,
                [to, reviewer || null, cleanReason, dates.validFrom, dates.validUntil, to, sqlDate(now()), to, sqlDate(now()), app.id]);
                if (['approved', 'revoked'].includes(to)) {
                    // Never report a decision that the account cannot see. The
                    // revision bump guarantees this always matches one row.
                    const [linked] = await connection.execute('UPDATE passenger_eligibility SET active_application_id = ?, revision = revision + 1 WHERE user_id = ?', [to === 'approved' ? app.id : null, app.user_id]);
                    if (Number(linked?.affectedRows) !== 1) throw new EligibilityError('The decision could not be linked to the passenger account. Reload and try again.', 503);
                }
                await event(connection, app, actorId, to, app.status, to, cleanReason);
                return { id: app.id, status: to, revision: app.revision + 1 };
            });
        },
        async removeDocument({ actorId, applicationId, documentId, expectedRevision }) {
            if (!storage) throw new EligibilityError('Private storage is unavailable.', 503);
            const removed = await transaction(async connection => {
                const { accounts, person, app } = await context(connection, actorId, applicationId);
                requireOwner(accounts, app, actorId); revision(app, expectedRevision);
                if (app.status !== 'draft' || person.current_application_id !== app.id) throw new EligibilityError('Only the current draft permits document removal.', 409);
                const rows = await documents(connection, app.id);
                const document = rows.find(row => row.id === requireId(documentId) && row.user_id === actorId);
                if (!document) throw new EligibilityError('Document not found.', 404);
                if (storage.transactional) await storage.remove(connection, document.storage_key);
                await connection.execute("UPDATE eligibility_documents SET validation_status = 'purged', purged_at = ? WHERE id = ?", [sqlDate(now()), document.id]);
                await connection.execute('UPDATE eligibility_applications SET revision = revision + 1 WHERE id = ?', [app.id]);
                // The immutable Batch 2 event enum has no document_removed value.
                // Audit this action in the existing transactional DB log, without
                // publishing document details to the supplemental file logger.
                await connection.execute('INSERT INTO activity_logs (user_id, action, description) VALUES (?, ?, ?)', [actorId, 'ELIGIBILITY_DOCUMENT_REMOVED', `Application #${app.id}: draft document #${document.id} removed.`]);
                return { key: document.storage_key, revision: app.revision + 1 };
            }, { storageLock: true });
            // Metadata has committed. A failed physical unlink is reconciled later;
            // a lost commit reply never reaches this deletion.
            if (!storage.transactional) await storage.remove(removed.key).catch(() => {});
            return { revision: removed.revision };
        },
        cleanupStorage({ olderThanMs } = {}) {
            if (!storage) throw new EligibilityError('Private storage is unavailable.', 503);
            return transaction(async connection => {
                if (storage.transactional) return storage.cleanup(connection);
                const [rows] = await connection.execute('SELECT storage_key FROM eligibility_documents WHERE purged_at IS NULL');
                return storage.cleanup({ olderThanMs, referencedKeys: new Set(rows.map(row => row.storage_key)) });
            }, { storageLock: true });
        },
        async readDocument({ actorId, documentId }) {
            if (!storage) throw new EligibilityError('Private storage is unavailable.', 503);
            const document = await transaction(async connection => {
                const [[initial]] = await connection.execute('SELECT * FROM eligibility_documents WHERE id = ?', [requireId(documentId)]);
                if (!initial) throw new EligibilityError('Document not found.', 404);
                const { accounts, app } = await context(connection, actorId, initial.application_id);
                // A preceding nonlocking read may be stale after waiting for a
                // draft removal. Reload current document state under the lock.
                const [[row]] = await connection.execute('SELECT * FROM eligibility_documents WHERE id = ? FOR UPDATE', [documentId]);
                if (!row || row.purged_at || row.validation_status !== 'ready') throw new EligibilityError('Document not found.', 404);
                if (row.user_id !== app.user_id || row.application_id !== app.id) throw new EligibilityError('Document owner mismatch.', 403);
                if (actorId === app.user_id) requireOwner(accounts, app, actorId);
                else await requireReviewer(connection, actorId, app.user_id, { lock: true });
                let bytes;
                if (storage.transactional) {
                    bytes = await storage.read(connection, row.storage_key);
                    if (createHash('sha256').update(bytes).digest('hex') !== row.sha256 || bytes.length !== row.byte_size) throw new EligibilityError('Document integrity check failed.', 503);
                }
                // Commit the authorized-read audit BEFORE releasing any bytes.
                await event(connection, app, actorId, 'document_read', app.status, app.status, null, row.id);
                return { ...row, ...(bytes ? { privateBytes: bytes } : {}) };
            });
            const bytes = document.privateBytes || await storage.read(document.storage_key);
            if (createHash('sha256').update(bytes).digest('hex') !== document.sha256 || bytes.length !== document.byte_size) throw new EligibilityError('Document integrity check failed.', 503);
            return { bytes, mimeType: document.mime_type };
        }
    });
}
