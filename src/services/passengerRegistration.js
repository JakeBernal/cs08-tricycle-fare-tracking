// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Registration and the unverified category row commit or roll back together.
export async function registerPassenger(database, { name, email, passwordHash, category, evidence=null, declaration=false }) {
    const connection = await database.getConnection();
    let destroyed = false, localKey=null, commitAttempted=false;
    try {
        await connection.beginTransaction();
        const [result] = await connection.execute('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)', [name, email, passwordHash, 'passenger']);
        await connection.execute('INSERT INTO passenger_eligibility (user_id, declared_category) VALUES (?, ?)', [result.insertId, category]);
        await connection.execute('INSERT INTO passenger_account_activation (user_id, verification_required, created_at) VALUES (?, ?, UTC_TIMESTAMP(3))', [result.insertId, category !== 'regular']);
        if(declaration)await connection.execute('INSERT INTO activity_logs (user_id, action, description) VALUES (?, ?, ?)',[result.insertId,'DECLARATION_ACCEPTED','Passenger accepted Declaration and Agreement v1; hosted evidence remains synthetic-only.']);
        if(evidence){
            const {sqlDate}=await import('./eligibilityPolicy.js'),now=sqlDate(Date.now()),userId=result.insertId;
            // Storage, account, application and submission commit together. The
            // document type is durable metadata in the existing document_added
            // audit event; no new schema or public storage identifier is needed.
            const [application]=await connection.execute(`INSERT INTO eligibility_applications (user_id, category, attempt_number, previous_application_id, enrollment_ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`,[userId,category,1,null,evidence.enrollmentEndsAt?sqlDate(Date.parse(evidence.enrollmentEndsAt)):null,now]);
            const stored=evidence.storage.transactional?evidence.image:await evidence.storage.put(evidence.input);
            if(!evidence.storage.transactional)localKey=stored.key;
            const [document]=await connection.execute(`INSERT INTO eligibility_documents (application_id, user_id, storage_key, mime_type, byte_size, width, height, sha256, validation_status, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?)`,[application.insertId,userId,stored.key,stored.mimeType,stored.byteSize,stored.width,stored.height,stored.sha256,null,now]);
            if(evidence.storage.transactional)await evidence.storage.write(connection,document.insertId,stored);
            for(const [event,from,to,reason,doc]of [['created',null,'draft',null,null],['document_added','draft','draft','Evidence type: '+evidence.type,document.insertId],['submitted','draft','submitted',null,null]])await connection.execute(`INSERT INTO eligibility_events (application_id, actor_id, event_type, from_status, to_status, reason, document_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,[application.insertId,userId,event,from,to,reason,doc,now]);
            await connection.execute('UPDATE passenger_eligibility SET declared_category = ?, current_application_id = ?, revision = revision + 1 WHERE user_id = ?',[category,application.insertId,userId]);
            await connection.execute(`UPDATE eligibility_applications SET status = ?, revision = revision + 1, reviewed_by = ?, decision_reason = ?, valid_from = ?, valid_until = ?, submitted_at = CASE WHEN ? = 'submitted' THEN ? ELSE submitted_at END, decided_at = CASE WHEN ? IN ('approved','rejected','revoked') THEN ? ELSE decided_at END WHERE id = ?`,['submitted',null,null,null,null,'submitted',now,'submitted',now,application.insertId]);
        }
        await connection.execute('INSERT INTO activity_logs (user_id, action, description) VALUES (?, ?, ?)', [result.insertId, 'USER_REGISTERED', 'New passenger account registered; eligibility is unverified.']);
        commitAttempted=true;await connection.commit();
        return result.insertId;
    } catch (error) {
        try { await connection.rollback(); } catch { connection.destroy(); destroyed = true; }
        if(localKey&&!commitAttempted)await evidence.storage.remove(localKey).catch(()=>{});
        throw error;
    } finally { if (!destroyed) connection.release(); }
}
