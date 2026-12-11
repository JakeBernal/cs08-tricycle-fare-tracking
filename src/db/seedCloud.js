// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 11, 2026
// Separate, opt-in TiDB sample seeder. Never imports local environment/pool code.
import bcrypt from 'bcrypt';
import { randomBytes, createPublicKey, publicEncrypt, constants } from 'node:crypto';
import { readFile, realpath, open } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculateFare } from '../services/fareService.js';
import { verifiedSamples, creationLog, sameGeometry } from './cloudSampleRoutes.js';

export const TARGET = Object.freeze({
    host: 'gateway01.ap-southeast-1.prod.aws.tidbcloud.com',
    port: 4000, database: 'cs08_fare_tracking_cloud'
});
export const CONFIRM = 'ADD-CS08-CLOUD-SAMPLES';
const TAG = 'CS08-CLOUD-SAMPLE-v1';
const roles = ['admin', 'passenger'];
const repo = fileURLToPath(new URL('../../', import.meta.url));
class SeedSafetyError extends Error {}
const fail = message => { throw new SeedSafetyError(message); };

export function cloudConfig(env = process.env) {
    if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0') fail('TLS verification must remain enabled.');
    if (env.CLOUD_SEED_HOST !== TARGET.host || env.CLOUD_SEED_PORT !== '4000' ||
        env.CLOUD_SEED_DATABASE !== TARGET.database) fail('Cloud target does not match the approved host, port and database.');
    if (!/^[\w.-]+$/.test(env.CLOUD_SEED_USER || '') ||
        /(^|[.])root$/i.test(env.CLOUD_SEED_USER) || !env.CLOUD_SEED_PASSWORD) {
        fail('A restricted application account and temporary cloud password are required.');
    }
    return { ...TARGET, user: env.CLOUD_SEED_USER, password: env.CLOUD_SEED_PASSWORD,
        ssl: { rejectUnauthorized: true, verifyIdentity: true },
        multipleStatements: false, connectTimeout: 10000 };
}

export function optionsFrom(args) {
    const allowed = ['--dry-run', '--write', `--confirm=${CONFIRM}`, '--discard-passwords'];
    if (args.some(arg => !allowed.includes(arg)) || new Set(args).size !== args.length ||
        (args.includes('--write') && args.includes('--dry-run'))) fail('Invalid seeder arguments.');
    const write = args.includes('--write');
    if (write && !args.includes(`--confirm=${CONFIRM}`)) fail('Writes require the explicit confirmation argument.');
    if (!write && args.some(arg => arg !== '--dry-run')) fail('Dry-run accepts only --dry-run.');
    return { write, discard: args.includes('--discard-passwords') };
}

export function sampleUsers() {
    return roles.flatMap(role => Array.from({ length: 20 }, (_, index) => {
        const number = String(index + 1).padStart(2, '0');
        return { role, name: `${TAG} Fictional ${role} ${number}`,
            email: `trike.cloud.v1.${role}${number}@example.com` };
    }));
}

// Explicit column contract from schema.sql; no schema initialization is performed.
export const expectedColumns = {
    users: { id: 'int unsigned', name: 'varchar(100)', email: 'varchar(150)', password_hash: 'varchar(255)', role: "enum('passenger','admin')" },
    fare_settings: { id: 'int unsigned', base_fare: 'decimal(10,2)', included_km: 'decimal(8,3)', rate_per_km: 'decimal(10,2)', minimum_fare: 'decimal(10,2)', student_discount: 'decimal(5,2)', senior_discount: 'decimal(5,2)', pwd_discount: 'decimal(5,2)', is_active: 'tinyint', updated_by: 'int unsigned' },
    route_history: { id: 'int unsigned', user_id: 'int unsigned', origin_name: 'varchar(255)', destination_name: 'varchar(255)', origin_lat: 'decimal(10,7)', origin_lon: 'decimal(10,7)', destination_lat: 'decimal(10,7)', destination_lon: 'decimal(10,7)', distance_km: 'decimal(10,3)', duration_seconds: 'int unsigned', route_geometry: 'json' },
    fare_calculations: { id: 'int unsigned', user_id: 'int unsigned', route_id: 'int unsigned', fare_setting_id: 'int unsigned', discount_type: "enum('none','student','senior','pwd')", base_fare: 'decimal(10,2)', additional_charge: 'decimal(10,2)', subtotal: 'decimal(10,2)', discount_amount: 'decimal(10,2)', minimum_fare_applied: 'tinyint', total_fare: 'decimal(10,2)' },
    activity_logs: { id: 'int unsigned', user_id: 'int unsigned', action: 'varchar(100)', description: 'text' }
};
const foreignKeys = [
    'fare_settings.updated_by:users.id', 'route_history.user_id:users.id',
    'fare_calculations.user_id:users.id', 'fare_calculations.route_id:route_history.id',
    'fare_calculations.fare_setting_id:fare_settings.id', 'activity_logs.user_id:users.id'
];
const normalizeType = value => value.toLowerCase().replace(/\b(int|tinyint)\(\d+\)/g, '$1');

export async function verifyTarget(connection, config) {
    const [[identity]] = await connection.execute('SELECT DATABASE() AS db, VERSION() AS version, CURRENT_USER() AS account');
    const actualUser = identity?.account?.split('@')[0];
    if (identity?.db !== TARGET.database || !/TiDB/i.test(identity?.version || '') ||
        ![config.user, config.user.split('.').at(-1)].includes(actualUser) || /(^|[.])root$/i.test(actualUser)) {
        fail('Database, TiDB identity or authenticated account verification failed.');
    }
    const [grants] = await connection.execute('SHOW GRANTS');
    // Fail closed on global/schema-management privileges; app DELETE permission is allowed,
    // but this workflow contains no destructive SQL.
    if (!grants.length || grants.some(row => {
        const grant = Object.values(row)[0];
        const match = /^GRANT (.+) ON (.+) TO /i.exec(grant);
        return !match || /ALL PRIVILEGES|GRANT OPTION|CREATE|ALTER|DROP|SUPER|FILE|PROCESS/i.test(grant) ||
            (match[1] !== 'USAGE' && match[2].replaceAll('`', '') !== `${TARGET.database}.*`);
    })) fail('Account grants are broader than the restricted application scope.');
    const [tables] = await connection.execute('SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [TARGET.database]);
    const [columns] = await connection.execute('SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, COLUMN_KEY, EXTRA, IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ?', [TARGET.database]);
    for (const [table, required] of Object.entries(expectedColumns)) {
        if (!tables.some(row => row.TABLE_NAME === table && row.ENGINE?.toLowerCase() === 'innodb')) fail('Expected transactional tables are missing.');
        for (const [column, type] of Object.entries(required)) {
            const found = columns.find(row => row.TABLE_NAME === table && row.COLUMN_NAME === column);
            if (!found || normalizeType(found.COLUMN_TYPE) !== type ||
                (column === 'id' && (found.COLUMN_KEY !== 'PRI' || !found.EXTRA.includes('auto_increment')))) fail('Expected schema column contract does not match.');
        }
    }
    const [indexes] = await connection.execute('SELECT INDEX_NAME, COLUMN_NAME, SEQ_IN_INDEX FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND NON_UNIQUE = 0', [TARGET.database, 'users']);
    if (!indexes.some(row => row.COLUMN_NAME === 'email' && indexes.filter(other => other.INDEX_NAME === row.INDEX_NAME).length === 1)) fail('Unique email index is required.');
    const [keys] = await connection.execute('SELECT TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_SCHEMA = ?', [TARGET.database, TARGET.database]);
    if (foreignKeys.some(key => !keys.some(row => `${row.TABLE_NAME}.${row.COLUMN_NAME}:${row.REFERENCED_TABLE_NAME}.${row.REFERENCED_COLUMN_NAME}` === key))) fail('Expected foreign keys are missing.');
}

export async function prepareRetention(env, options) {
    const values = [env.CLOUD_SEED_RETAIN, env.CLOUD_SEED_PUBLIC_KEY, env.CLOUD_SEED_CREDENTIAL_FILE];
    if (!values.some(Boolean)) {
        if (options.write && !options.discard) fail('Choose encrypted credential retention or explicitly --discard-passwords.');
        return null;
    }
    if (!values.every(Boolean) || options.discard) fail('Credential retention requires all three retention variables and no discard flag.');
    const selected = env.CLOUD_SEED_RETAIN.split(',');
    if (new Set(selected).size !== selected.length || selected.some(email => !sampleUsers().some(user => user.email === email))) fail('Retention selection must contain dedicated sample email addresses.');
    const key = createPublicKey(await readFile(env.CLOUD_SEED_PUBLIC_KEY));
    if (key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails.modulusLength < 3072) fail('Retention requires an RSA public key of at least 3072 bits.');
    const filename = env.CLOUD_SEED_CREDENTIAL_FILE;
    if (!path.isAbsolute(filename)) fail('Credential export path must be absolute.');
    const parent = await realpath(path.dirname(filename));
    const root = await realpath(repo);
    const relative = path.relative(root, parent);
    if (!relative || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))) fail('Credential export must be outside the repository.');
    return { selected, key, filename: path.join(parent, path.basename(filename)) };
}

export async function exportCredentials(retention, credentials) {
    const encrypted = credentials.map(credential => ({ email: credential.email,
        ciphertext: publicEncrypt({ key: retention.key, padding: constants.RSA_PKCS1_OAEP_PADDING,
            oaepHash: 'sha256' }, Buffer.from(JSON.stringify(credential))).toString('base64') }));
    // Exclusive creation prevents overwriting a previous export; plaintext never touches disk.
    const file = await open(retention.filename, 'wx', 0o600);
    try {
        await file.writeFile(JSON.stringify({ format: 'RSA-OAEP-SHA256', batch: TAG,
            note: 'Verify successful commit before use; commit acknowledgement can be uncertain after disconnect.', accounts: encrypted }, null, 2));
        await file.sync();
    } finally { await file.close(); }
}

export function matching(rows, expected, label) {
    if (rows.length > 1 || (rows.length === 1 && Object.entries(expected).some(([key, value]) =>
        typeof value === 'number' || typeof value === 'boolean'
            ? Number(rows[0][key]) !== Number(value) : rows[0][key] !== value))) fail(`Sample ${label} collision or changed record; review manually.`);
    return rows[0];
}

async function insert(connection, table, record) {
    // Table/column identifiers come only from fixed code-owned objects below.
    const [result] = await connection.execute(`INSERT INTO ${table} (${Object.keys(record).join(', ')}) VALUES (${Object.keys(record).map(() => '?').join(', ')})`, Object.values(record));
    return result.insertId;
}

export async function seedSamples(connection, { write = false, retention = null, samples = verifiedSamples() } = {}) {
    const lock = write ? ' FOR UPDATE' : '';
    // Lock the existing active row first, serializing simultaneous seeder executions.
    // TiDB pessimistic transactions + current reads avoid stale duplicate checks.
    const [settingsRows] = await connection.execute(`SELECT * FROM fare_settings WHERE is_active = TRUE ORDER BY id${lock}`);
    if (settingsRows.length !== 1) fail('Exactly one existing active fare setting is required; no settings will be created.');
    const settings = settingsRows[0];
    if (!samples.some(sample => calculateFare(sample.route.distance_km, settings, sample.category).total_fare === Number(settings.minimum_fare))) fail('Current settings cannot demonstrate a minimum-fare example; review manually.');
    const counts = { users: 0, route_history: 0, fare_calculations: 0, activity_logs: 0 };
    const credentials = [];
    const generatedPasswords = new Set();
    const passengers = [];
    for (const user of sampleUsers()) {
        const [rows] = await connection.execute(`SELECT * FROM users WHERE email = ?${lock}`, [user.email]);
        const existing = matching(rows, user, 'account');
        if (existing && !/^\$2[aby]\$10\$[./A-Za-z0-9]{53}$/.test(existing.password_hash)) fail('Sample account password format changed; review manually.');
        if (existing && retention?.selected.includes(user.email)) fail('Selected credentials already exist and cannot be recovered; omit retention on rerun.');
        let id = existing?.id;
        if (!existing) {
            counts.users++;
            if (write) {
                let password;
                do { password = randomBytes(32).toString('base64url'); }
                while (generatedPasswords.has(password));
                generatedPasswords.add(password);
                id = await insert(connection, 'users', { ...user, password_hash: await bcrypt.hash(password, 10) });
                if (retention?.selected.includes(user.email)) credentials.push({ email: user.email, password });
            }
        }
        if (user.role === 'passenger') passengers.push(id);
    }
    for (const [i, fixture] of samples.entries()) {
        const userId = passengers[i];
        const { route_geometry: geometry, ...fields } = fixture.route;
        const route = { user_id: userId, ...fields };
        // Global marker lookup detects an unrelated owner instead of silently reusing it.
        const [routes] = await connection.execute(`SELECT * FROM route_history WHERE origin_name = ? OR destination_name = ?${lock}`, [route.origin_name, route.destination_name]);
        const existing = matching(routes, route, 'route');
        if (existing && !sameGeometry(existing.route_geometry, geometry)) fail('Sample route geometry changed; review manually.');
        let routeId = existing?.id;
        if (!existing) {
            // Never create a second batch over legacy records; use the reviewed migration.
            if (geometry) {
                const [legacy] = await connection.execute(`SELECT * FROM route_history WHERE origin_name = ? OR destination_name = ?${lock}`,
                    [`${TAG} SIMULATED origin ${fixture.number}`, `${TAG} SIMULATED destination ${fixture.number}`]);
                if (legacy.length) fail('Legacy sample routes exist; use the guarded route migration first.');
            }
            counts.route_history++;
            if (write) {
                routeId = await insert(connection, 'route_history', { ...route, route_geometry: geometry === null ? null : JSON.stringify(geometry) });
            }
        }
        const [fares] = routeId ? await connection.execute(`SELECT * FROM fare_calculations WHERE route_id = ?${lock}`, [routeId]) : [[]];
        let fareSettings = settings;
        if (fares.length) {
            const [historical] = await connection.execute(`SELECT * FROM fare_settings WHERE id = ?${lock}`, [fares[0].fare_setting_id]);
            if (historical.length !== 1) fail('Historical fare settings are missing.');
            fareSettings = historical[0];
        }
        const result = calculateFare(fixture.route.distance_km, fareSettings, fixture.category);
        const fare = { user_id: userId, route_id: routeId, fare_setting_id: fareSettings.id,
            discount_type: fixture.category, base_fare: result.base_fare,
            additional_charge: result.additional_charge, subtotal: result.subtotal,
            discount_amount: result.discount_amount, minimum_fare_applied: result.minimum_fare_applied,
            total_fare: result.total_fare };
        if (!matching(fares, fare, 'fare')) {
            counts.fare_calculations++;
            if (write) await insert(connection, 'fare_calculations', fare);
        }
        let log = creationLog(userId, fixture, geometry === null);
        // Preserve truthful historical creation events from the original simulated batch.
        if (geometry !== null) {
            const oldLog = creationLog(userId, fixture, true);
            const [oldLogs] = await connection.execute(`SELECT * FROM activity_logs WHERE description = ?${lock}`, [oldLog.description]);
            if (matching(oldLogs, oldLog, 'original creation log')) log = oldLog;
        }
        const [logs] = await connection.execute(`SELECT * FROM activity_logs WHERE description = ?${lock}`, [log.description]);
        if (!matching(logs, log, 'activity log')) {
            counts.activity_logs++;
            if (write) await insert(connection, 'activity_logs', log);
        }
    }
    return { counts, credentials };
}

export async function runSeeder({ config, options, retention, connect, exportFn = exportCredentials, samples }) {
    const connection = await connect(config);
    let transaction = false;
    try {
        await verifyTarget(connection, config);
        if (options.write) await connection.execute("SET SESSION tidb_txn_mode = 'pessimistic'");
        await connection.beginTransaction();
        transaction = true;
        const result = await seedSamples(connection, { write: options.write, retention, samples });
        if (options.write) {
            if (retention) await exportFn(retention, result.credentials);
            await connection.commit();
        } else await connection.rollback();
        transaction = false;
        return result.counts;
    } finally {
        try { if (transaction) await connection.rollback(); }
        finally { await connection.end(); }
    }
}

async function main() {
    try {
        const options = optionsFrom(process.argv.slice(2));
        const config = cloudConfig();
        const retention = await prepareRetention(process.env, options);
        const mysql = await import('mysql2/promise');
        const counts = await runSeeder({ config, options, retention, connect: mysql.createConnection });
        console.log(options.write ? 'Cloud sample transaction committed. Inserted:' : 'Read-only dry-run complete. Would insert:');
        console.table(counts);
    } catch (error) {
        // Driver/fs errors may contain SQL parameters, paths or credentials. Never log them.
        if (error instanceof SeedSafetyError) console.error(error.message);
        console.error('Cloud seeder stopped safely. Verify target, schema, grants, options, sample collisions and private export configuration. No credentials are logged. If commit was interrupted, inspect with dry-run before retrying.');
        process.exitCode = 1;
    }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
