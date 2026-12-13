// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Controlled synthetic reviewer provisioning. No account creation/public endpoint.
import { pathToFileURL } from 'node:url';
import { migrationConfig, verifyMigrationTarget } from './migrationRunner.js';
import { requireId, sqlDate } from '../services/eligibilityPolicy.js';
export async function provisionReviewer(connection, { reviewerId, grantorId, revoke = false }) {
    requireId(reviewerId); requireId(grantorId);
    await connection.beginTransaction();
    try {
        const [rows] = await connection.execute('SELECT id, role, email FROM users WHERE id IN (?, ?) ORDER BY id FOR UPDATE', [Math.min(reviewerId,grantorId),Math.max(reviewerId,grantorId)]);
        if (![reviewerId,grantorId].every(id => rows.some(row => row.id === id && row.role === 'admin' && /^[^@]+@synthetic\.test$/.test(row.email)))) throw new Error('Only existing synthetic.test administrators may be designated here.');
        await connection.execute(`INSERT INTO eligibility_reviewers (user_id, granted_by, granted_at, revoked_at) VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE granted_by = VALUES(granted_by), granted_at = VALUES(granted_at), revoked_at = VALUES(revoked_at)`, [reviewerId,grantorId,sqlDate(Date.now()),revoke ? sqlDate(Date.now()) : null]);
        await connection.execute('INSERT INTO activity_logs (user_id, action, description) VALUES (?, ?, ?)', [grantorId,revoke ? 'ELIGIBILITY_REVIEWER_REVOKED' : 'ELIGIBILITY_REVIEWER_GRANTED','Synthetic reviewer designation for account #' + reviewerId + '.']);
        await connection.commit();
    } catch (error) { await connection.rollback(); throw error; }
}
export async function main(args = process.argv.slice(2), env = process.env) {
    let connection;
    try {
        const config = migrationConfig(env), action = args.find(arg => /^--(grant|revoke)=/.test(arg)), by = args.find(arg => arg.startsWith('--by='));
        if (args.length !== 3 || !action || !by || !args.includes('--confirm=' + config.database)) throw new Error('Explicit action, grantor and database confirmation are required.');
        const { default: mysql } = await import('mysql2/promise'); connection = await mysql.createConnection(config);
        await verifyMigrationTarget(connection,config);
        await provisionReviewer(connection,{reviewerId:Number(action.split('=')[1]),grantorId:Number(by.slice(5)),revoke:action.startsWith('--revoke=')});
        console.log('Synthetic reviewer designation recorded.'); return true;
    } catch { console.error('Reviewer provisioning stopped. Inspect the dedicated target and synthetic administrator IDs privately.'); return false; }
    finally { if (connection) await connection.end().catch(() => {}); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !await main()) process.exitCode = 1;
