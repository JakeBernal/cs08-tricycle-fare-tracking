// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Registration and the unverified category row commit or roll back together.
export async function registerPassenger(database, { name, email, passwordHash, category }) {
    const connection = await database.getConnection();
    let destroyed = false;
    try {
        await connection.beginTransaction();
        const [result] = await connection.execute('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)', [name, email, passwordHash, 'passenger']);
        await connection.execute('INSERT INTO passenger_eligibility (user_id, declared_category) VALUES (?, ?)', [result.insertId, category]);
        await connection.execute('INSERT INTO passenger_account_activation (user_id, verification_required, created_at) VALUES (?, ?, UTC_TIMESTAMP(3))', [result.insertId, category !== 'regular']);
        await connection.execute('INSERT INTO activity_logs (user_id, action, description) VALUES (?, ?, ?)', [result.insertId, 'USER_REGISTERED', 'New passenger account registered; eligibility is unverified.']);
        await connection.commit();
        return result.insertId;
    } catch (error) {
        try { await connection.rollback(); } catch { connection.destroy(); destroyed = true; }
        throw error;
    } finally { if (!destroyed) connection.release(); }
}
