// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Transactional SQL double only; never imports a driver or application pool.
export function eligibilityDatabase() {
    const state = { users: [{ id: 1, role: 'passenger' }, { id: 2, role: 'passenger' }, { id: 3, role: 'admin' }, { id: 4, role: 'admin' }],
        reviewers: [{ user_id: 3, revoked_at: null }], profiles: [], applications: [], documents: [], events: [],
        fares: [{ id: 81, discount_type: 'student', total_fare: '20.00' }], settings: [{ id: 9, is_active: 0 }] };
    const db = { state, queries: [], failEvent: false, failCommit: false, commits: 0, lock: 1, locks: 0, releases: 0, destroyed: 0 };
    db.execute = async (source, values = []) => {
        const sql = source.replace(/\s+/g, ' ').trim(); db.queries.push(sql);
        if (sql.includes('GET_LOCK')) { db.locks++; return [[{ acquired: db.lock }]]; }
        if (sql.includes('RELEASE_LOCK')) { db.releases++; return [[{ released: 1 }]]; }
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
        if (sql.startsWith('UPDATE passenger_eligibility SET active_application_id')) { state.profiles.find(profile => profile.user_id === values[1]).active_application_id = values[0]; return [{}]; }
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
            Object.assign(app, { status: values[0], reviewed_by: values[1], decision_reason: values[2], valid_from: values[3], valid_until: values[4], revision: app.revision + 1 }); return [{}];
        }
        if (sql.startsWith('INSERT INTO eligibility_events')) {
            if (db.failEvent) throw new Error('Synthetic audit failure');
            state.events.push({ application_id: values[0], actor_id: values[1], event_type: values[2], from_status: values[3], to_status: values[4], reason: values[5], document_id: values[6], created_at: values[7] }); return [{}];
        }
        if (sql.startsWith('SELECT * FROM eligibility_documents')) return [structuredClone(state.documents.filter(document => document.id === values[0]))];
        if (sql.startsWith('SELECT storage_key FROM eligibility_documents')) return [structuredClone(state.documents.filter(document => !document.purged_at))];
        if (sql.startsWith('SELECT a.id, a.category')) {
            const profile = state.profiles.find(person => person.user_id === values[0]);
            return [structuredClone(state.applications.filter(app => app.id === profile?.active_application_id && app.user_id === values[0]))];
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
