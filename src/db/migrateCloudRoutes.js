// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 11, 2026
// Explicitly approved operator migration only. No local .env, schema or account writes.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cloudConfig, verifyTarget, matching, sampleUsers } from './seedCloud.js';
import { legacySamples, verifiedSamples, sampleFare, creationLog, sameGeometry, SAMPLE_TAG, FIXTURE_HASH } from './cloudSampleRoutes.js';

export const MIGRATION_CONFIRM = 'UPGRADE-CS08-SAMPLE-ROUTES';
export function migrationOptions(args) {
    if (args.length === 0 || (args.length === 1 && args[0] === '--dry-run')) return { write: false };
    if (args.length === 2 && args.includes('--write') && args.includes(`--confirm=${MIGRATION_CONFIRM}`)) return { write: true };
    throw new Error('Use --dry-run or --write with the exact migration confirmation.');
}
const stop = () => { throw new Error('Sample migration precondition failed; review records privately.'); };
const audit = (userId, sample) => ({ user_id: userId, action: 'CLOUD_SAMPLE_ROUTE_UPGRADED',
    description: `${SAMPLE_TAG} migrated route/fare ${sample.number} to reviewed OSRM fixture ${FIXTURE_HASH}; DEMO, not an actual trip.` });

function routeMatches(rows, userId, sample) {
    const { route_geometry: geometry, ...fields } = sample.route;
    try { return Boolean(matching(rows, { user_id: userId, ...fields }, 'route') && sameGeometry(rows[0].route_geometry, geometry)); }
    catch { return false; }
}

async function update(connection, table, fields, id, userId) {
    // Fixed internal tables/columns only; values, IDs and owner constraints are bound.
    const [result] = await connection.execute(`UPDATE ${table} SET ${Object.keys(fields).map(key => `${key} = ?`).join(', ')} WHERE id = ? AND user_id = ?`, [...Object.values(fields), id, userId]);
    if (result.affectedRows !== 1) stop();
}

export async function migrateSamples(connection, { write = false } = {}) {
    const lock = write ? ' FOR UPDATE' : '';
    // Same first-row lock used by the application's settings updater.
    await connection.execute(`SELECT id FROM fare_settings ORDER BY id ASC LIMIT 1${lock}`);
    const [active] = await connection.execute(`SELECT * FROM fare_settings WHERE is_active = TRUE ORDER BY id${lock}`);
    if (active.length !== 1) stop();
    const users = new Map();
    for (const expected of sampleUsers()) {
        const [rows] = await connection.execute(`SELECT id, name, email, role FROM users WHERE email = ?${lock}`, [expected.email]);
        const user = matching(rows, expected, 'account');
        if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) stop();
        users.set(expected.email, user);
    }
    const oldSamples = legacySamples();
    const newSamples = verifiedSamples();
    const plan = [];
    let minimumExamples = 0;
    for (const [i, sample] of newSamples.entries()) {
        const old = oldSamples[i];
        const user = users.get(`trike.cloud.v1.passenger${sample.number}@example.com`);
        const [routes] = await connection.execute(`SELECT * FROM route_history WHERE origin_name IN (?, ?) OR destination_name IN (?, ?)${lock}`,
            [old.route.origin_name, sample.route.origin_name, old.route.destination_name, sample.route.destination_name]);
        if (routes.length !== 1) stop();
        const route = routes[0];
        const migrated = routeMatches(routes, user.id, sample);
        if (!migrated && !routeMatches(routes, user.id, old)) stop();
        const [fares] = await connection.execute(`SELECT * FROM fare_calculations WHERE route_id = ?${lock}`, [route.id]);
        if (fares.length !== 1) stop();
        const fare = fares[0];
        const [settings] = await connection.execute(`SELECT * FROM fare_settings WHERE id = ?${lock}`, [fare.fare_setting_id]);
        if (settings.length !== 1) stop();
        matching(fares, sampleFare(user.id, route.id, settings[0], migrated ? sample : old), 'fare');
        const recalculated = sampleFare(user.id, route.id, settings[0], sample);
        if (recalculated.total_fare === Number(settings[0].minimum_fare)) minimumExamples++;
        const originalLog = creationLog(user.id, sample, !migrated);
        const [creation] = await connection.execute(`SELECT * FROM activity_logs WHERE description = ?${lock}`, [originalLog.description]);
        if (!matching(creation, originalLog, 'creation log')) {
            // A migrated legacy batch retains the original historical creation log.
            if (!migrated) stop();
            const previousLog = creationLog(user.id, sample, true);
            const [previous] = await connection.execute(`SELECT * FROM activity_logs WHERE description = ?${lock}`, [previousLog.description]);
            if (!matching(previous, previousLog, 'original creation log')) stop();
        }
        const log = audit(user.id, sample);
        const [logs] = await connection.execute(`SELECT * FROM activity_logs WHERE description = ?${lock}`, [log.description]);
        const recorded = matching(logs, log, 'migration audit');
        if (!migrated && recorded) stop();
        if (!migrated) plan.push({ route, fare, sample, recalculated, log });
    }
    if (!minimumExamples) stop();
    // Validate all 20 pairs before the first write. Original API routes never match these labels.
    if (write) for (const item of plan) {
        await update(connection, 'route_history', { ...item.sample.route, route_geometry: JSON.stringify(item.sample.route.route_geometry) }, item.route.id, item.route.user_id);
        const { user_id, route_id, fare_setting_id, discount_type, ...amounts } = item.recalculated;
        await update(connection, 'fare_calculations', amounts, item.fare.id, user_id);
        await connection.execute('INSERT INTO activity_logs (user_id, action, description) VALUES (?, ?, ?)', Object.values(item.log));
    }
    return { route_updates: plan.length, fare_updates: plan.length, audit_inserts: plan.length,
        already_current: 20 - plan.length, minimum_examples: minimumExamples };
}

export async function runMigration({ config, options, connect }) {
    const connection = await connect(config);
    let transaction = false;
    try {
        await verifyTarget(connection, config);
        if (options.write) await connection.execute("SET SESSION tidb_txn_mode = 'pessimistic'");
        await connection.beginTransaction(); transaction = true;
        const result = await migrateSamples(connection, options);
        if (options.write) await connection.commit(); else await connection.rollback();
        transaction = false;
        return result;
    } finally {
        try { if (transaction) await connection.rollback(); }
        finally { await connection.end(); }
    }
}

async function main() {
    try {
        const options = migrationOptions(process.argv.slice(2));
        const config = cloudConfig();
        const mysql = await import('mysql2/promise');
        const result = await runMigration({ config, options, connect: mysql.createConnection });
        console.log(options.write ? 'Sample route migration committed.' : 'Read-only sample route migration plan.');
        console.table(result);
    } catch {
        console.error('Sample route migration stopped. Review target, TLS, grants, schema, original sample records and fixture integrity. No driver details or credentials are logged. Inspect a dry-run if commit acknowledgement was interrupted.');
        process.exitCode = 1;
    }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
