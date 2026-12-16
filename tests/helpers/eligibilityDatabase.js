// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Transactional SQL double only; never imports a driver or application pool.
export function eligibilityDatabase() {
    const state = { users: [{ id: 1, role: 'passenger' }, { id: 2, role: 'passenger' }, { id: 3, role: 'admin' }, { id: 4, role: 'admin' }],
        reviewers: [{ user_id: 3, revoked_at: null }], activations: [], profiles: [], applications: [], documents: [], events: [],
        fares: [{ id: 81, discount_type: 'student', total_fare: '20.00' }], settings: [{ id: 9, is_active: 0 }], activity_logs: [] };
    const db = { state, queries: [], failEvent: false, failCommit: false, commits: 0, lock: 1, locks: 0, releases: 0, destroyed: 0 };
    db.execute = async (source, values = []) => {
        const sql = source.replace(/\s+/g, ' ').trim(); db.queries.push(sql);
        if(sql.startsWith('SELECT r.verification_required')){
            const row=state.activations.find(row=>row.user_id===values[0]);if(!row)return[[]];
            const profile=state.profiles.find(row=>row.user_id===values[0]);
            const app=state.applications.find(row=>row.id===profile?.active_application_id&&row.user_id===values[0]);
            return[[{verification_required:row.verification_required,profile_user_id:profile?.user_id??null,...app}]];
        }
        if (sql.includes('GET_LOCK')) { db.locks++; return [[{ acquired: db.lock }]]; }
        if (sql.includes('RELEASE_LOCK')) { db.releases++; return [[{ released: 1 }]]; }
        if (sql.startsWith('SELECT version FROM schema_migrations')) return [db.schemaReady === false ? [] : [{version:2}]];
        if (sql.startsWith('SELECT declared_category')) return [structuredClone(state.profiles.filter(profile => profile.user_id === values[0]))];
        if (sql.startsWith('SELECT COUNT(*) AS total FROM eligibility_applications a WHERE')) {
            let rows = state.applications.filter(app => sql.includes('a.user_id <> ?') ? app.user_id !== values[0] : app.user_id === values[0]); let index = 1;
            for (const key of ['status','category']) if (sql.includes('a.' + key + ' = ?')) { const value = values[index++]; rows = rows.filter(app => app[key] === value); }
            if(sql.includes('LOCATE')){const q=values[index].toLowerCase();rows=rows.filter(app=>{const user=state.users.find(user=>user.id===app.user_id);return [user?.name,user?.email].some(value=>value?.toLowerCase().includes(q));});}
            return [[{total:rows.length}]];
        }
        if (sql.startsWith('SELECT status, COUNT(*)')) {
            const groups = {}; for (const app of state.applications.filter(app => app.user_id !== values[0])) groups[app.status] = (groups[app.status] || 0) + 1;
            return [Object.entries(groups).map(([status,total]) => ({status,total}))];
        }
        if (sql.startsWith('SELECT a.id, a.user_id')) {
            const detail = sql.includes('WHERE a.id = ?');
            let rows = state.applications.filter(app => detail ? app.id === values[0] && (sql.includes('a.user_id <> ?') ? app.user_id !== values[1] : app.user_id === values[1]) : sql.includes('a.user_id <> ?') ? app.user_id !== values[0] : app.user_id === values[0]);
            if (!detail) {
                let index = 1; for (const key of ['status','category']) if (sql.includes('a.' + key + ' = ?')) { const value = values[index++]; rows = rows.filter(app => app[key] === value); }
                if(sql.includes('LOCATE')){const q=values[index].toLowerCase();rows=rows.filter(app=>{const user=state.users.find(user=>user.id===app.user_id);return [user?.name,user?.email].some(value=>value?.toLowerCase().includes(q));});}
                const pagination=/LIMIT (\d+) OFFSET (\d+)$/.exec(sql);
                const size=pagination?Number(pagination[1]):values.at(-2),offset=pagination?Number(pagination[2]):values.at(-1);
                rows = rows.toSorted((a,b) => b.id-a.id).slice(offset, offset+size);
            }
            const documentTypes = app => [...new Set(state.events.filter(event =>
                event.application_id === app.id && event.event_type === 'document_added' && event.reason?.startsWith('Evidence type: ') &&
                (!sql.includes('d.purged_at IS NULL') || state.documents.some(doc => doc.id === event.document_id && !doc.purged_at))
            ).map(event => event.reason.slice(15)))].join(',') || null;
            return [structuredClone(rows.map(app => ({...app,passenger_name:state.users.find(user => user.id === app.user_id)?.name || 'Synthetic passenger',passenger_email:state.users.find(user=>user.id===app.user_id)?.email,document_types:documentTypes(app)})))];
        }
        if (sql.startsWith('SELECT id, mime_type')) return [structuredClone(state.documents.filter(doc => doc.application_id === values[0] && doc.user_id === values[1] && !doc.purged_at).map(doc=>({...doc,evidence_reason:state.events.find(event=>event.document_id===doc.id&&event.event_type==='document_added')?.reason})))];
        if (sql.startsWith('SELECT event_type, from_status')) return [structuredClone(state.events.filter(event => event.application_id === values[0]))];
        if (sql.startsWith("UPDATE eligibility_documents SET validation_status = 'purged'")) { Object.assign(state.documents.find(doc => doc.id === values[1]),{validation_status:'purged',purged_at:values[0]}); return [{}]; }
        if (sql.startsWith('INSERT INTO activity_logs')) { state.activity_logs.push({user_id:values[0],action:values[1],description:values[2]}); return [{}]; }
        if (sql.startsWith('SELECT id, role FROM users WHERE id IN')) return [state.users.filter(user => values.includes(user.id))];
        if (sql.startsWith('SELECT id FROM users')) return [state.users.filter(user => user.id === values[0] && user.role === 'passenger')];
        if (sql.startsWith('SELECT u.id FROM users u JOIN eligibility_reviewers')) return [state.users.filter(user => user.id === values[0] && user.role === 'admin' && state.reviewers.some(reviewer => reviewer.user_id === user.id && !reviewer.revoked_at))];
        if (sql.startsWith('INSERT INTO passenger_eligibility')) {
            if (!state.profiles.some(profile => profile.user_id === values[0])) state.profiles.push({ user_id: values[0], declared_category: 'regular', current_application_id: null, active_application_id: null, revision: 1 });
            return [{}];
        }
        if (sql.startsWith('SELECT * FROM passenger_eligibility')) return [structuredClone(state.profiles.filter(profile => profile.user_id === values[0]))];
        if (sql.startsWith('SELECT user_id FROM eligibility_applications')) return [structuredClone(state.applications.filter(app => app.id === values[0]).map(app => ({ user_id: app.user_id })))];
        if (sql.startsWith('SELECT a.*, CAST')) return [structuredClone(state.applications.filter(app => app.id === values[0]))];
        if (sql.startsWith('SELECT COALESCE(MAX')) return [[{ attempt: Math.max(0, ...state.applications.filter(app => app.user_id === values[0]).map(app => app.attempt_number)) }]];
        if (sql.startsWith('INSERT INTO eligibility_applications')) {
            const id = state.applications.length + 1;
            state.applications.push({ id, user_id: values[0], category: values[1], attempt_number: values[2], previous_application_id: values[3], enrollment_ends_at: values[4], created_at: values[5], status: 'draft', revision: 1, valid_from: null, valid_until: null });
            return [{ insertId: id }];
        }
        if (sql.startsWith('UPDATE passenger_eligibility SET declared_category')) {
            Object.assign(state.profiles.find(profile => profile.user_id === values[2]), { declared_category: values[0], current_application_id: values[1] }); return [{}];
        }
        if (sql.startsWith('UPDATE passenger_eligibility SET active_application_id')) { state.profiles.find(profile => profile.user_id === values[1]).active_application_id = values[0]; return [{ affectedRows: 1 }]; }
        if (sql.startsWith('SELECT d.*, CAST')) return [structuredClone(state.documents.filter(document => document.application_id === values[0]))];
        if (sql.startsWith('INSERT INTO eligibility_documents')) {
            const id = state.documents.length + 1;
            const fields = ['application_id', 'user_id', 'storage_key', 'mime_type', 'byte_size', 'width', 'height', 'sha256', 'expires_at', 'created_at'];
            state.documents.push({ id, ...Object.fromEntries(fields.map((field, index) => [field, values[index]])), validation_status: 'ready', purged_at: null }); return [{ insertId: id }];
        }
        if (sql.startsWith('UPDATE eligibility_applications SET revision')) { state.applications.find(app => app.id === values[0]).revision++; return [{}]; }
        if (sql.startsWith("UPDATE eligibility_applications SET status = 'superseded'")) { const app = state.applications.find(app => app.id === values[0]); app.status = 'superseded'; app.revision++; return [{}]; }
        if (sql.startsWith('UPDATE eligibility_applications SET status = ?')) {
            const app = state.applications.find(app => app.id === values[9]);
            if (values[0] === 'approved' && state.applications.some(other => other.id !== app.id && other.user_id === app.user_id && other.status === 'approved')) throw new Error('Unique approved_user_id');
            Object.assign(app, { status: values[0], reviewed_by: values[1], decision_reason: values[2], valid_from: values[3], valid_until: values[4], revision: app.revision + 1,...(values[0]==='submitted'?{submitted_at:values[6]}:{}),...(['approved','rejected','revoked'].includes(values[0])?{decided_at:values[8]}:{}) }); return [{}];
        }
        if (sql.startsWith('INSERT INTO eligibility_events')) {
            if (db.failEvent) throw new Error('Synthetic audit failure');
            state.events.push({ application_id: values[0], actor_id: values[1], event_type: values[2], from_status: values[3], to_status: values[4], reason: values[5], document_id: values[6], created_at: values[7] }); return [{}];
        }
        if (sql.startsWith('SELECT * FROM eligibility_documents')) return [structuredClone(state.documents.filter(document => document.id === values[0]))];
        if (sql.startsWith('SELECT storage_key FROM eligibility_documents')) return [structuredClone(state.documents.filter(document => !document.purged_at))];
        if (sql.startsWith('SELECT a.id, a.category')) {
            const profile = state.profiles.find(person => person.user_id === values[0]);
            if (!profile) return [[]];
            const app = state.applications.find(row => row.id === profile.active_application_id && row.user_id === values[0]);
            return [structuredClone([app || { id: null, category: null, status: null, valid_from: null, valid_until: null }])];
        }
        // Mirrors users LEFT JOIN passenger_eligibility LEFT JOIN activation
        // LEFT JOIN the pointed application: always one row per existing user.
        if (sql.startsWith('SELECT p.user_id, r.verification_required')) {
            const profile = state.profiles.find(person => person.user_id === values[0]);
            const app = state.applications.find(row => row.id === profile?.active_application_id && row.user_id === values[0]);
            const { user_id: owner, ...application } = app || {};
            const activation = state.activations.find(row => row.user_id === values[0]);
            return [[{ user_id: profile?.user_id ?? null, verification_required: activation?.verification_required ?? null, ...application }]];
        }
        // Mirrors eligibility_applications.approved_user_id: the unique approved
        // application per passenger, if any.
        if (sql.startsWith('SELECT id, category, status')) {
            const approved = state.applications.filter(app => app.user_id === values[0] && app.status === 'approved');
            return [structuredClone(approved.slice(0, 1))];
        }
        throw new Error('Unhandled eligibility SQL double query');
    };
    db.getConnection = async () => {
        let snapshot;
        return { execute: db.execute, async beginTransaction() { snapshot = structuredClone(state); },
            async commit() { db.commits++; if (db.failCommit) { snapshot = null; throw new Error('Synthetic lost commit reply'); } snapshot = null; },
            async rollback() { if (snapshot) Object.assign(state, snapshot); snapshot = null; },
            release() {}, destroy() { db.destroyed++; } };
    };
    return db;
}
