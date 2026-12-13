// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// No application pool, .env loader, seed import, or automatic startup integration.
import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createTableSQL } from './migrationSchema.js';
import { executeMigrationPlan } from './migrationExecution.js';

export function migrationConfig(env) {
    const purpose = env.TRIKE_MIGRATION_PURPOSE;
    const database = env.TRIKE_MIGRATION_DATABASE;
    if (!['development', 'test'].includes(env.NODE_ENV) || !['development', 'disposable'].includes(purpose) ||
        !(new RegExp(`^trike_${purpose}_[a-z0-9_]{1,32}$`).test(database || '') || (purpose === 'disposable' && database === 'trike_v2_test' && env.TRIKE_V2_TEST_ACK === 'isolated-test-only')) ||
        !['127.0.0.1', '::1'].includes(env.TRIKE_MIGRATION_HOST) ||
        !/^trike_migrator_[a-z0-9_]{1,24}$/.test(env.TRIKE_MIGRATION_USER || '') || !env.TRIKE_MIGRATION_PASSWORD) {
        throw new Error('Migrations require a dedicated local nonproduction target and migration account.');
    }
    const port = Number(env.TRIKE_MIGRATION_PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid migration port.');
    return { host: env.TRIKE_MIGRATION_HOST, port, database, user: env.TRIKE_MIGRATION_USER,
        password: env.TRIKE_MIGRATION_PASSWORD, connectTimeout: 10000, multipleStatements: false, dateStrings: true };
}
export function migrationOptions(args, database) {
    if (!args.length || (args.length === 1 && args[0] === '--plan')) return { apply: false };
    if (args.length === 2 && args.includes('--apply') && args.includes(`--confirm=${database}`)) return { apply: true };
    throw new Error('Use --plan or --apply --confirm=<exact dedicated database name>.');
}
export async function loadMigrations(directory = new URL('./migrations/', import.meta.url)) {
    const files = (await readdir(directory)).filter(file => file.endsWith('.json')).sort();
    const migrations = [];
    for (const [index, file] of files.entries()) {
        const bytes = await readFile(new URL(file, directory));
        const migration = JSON.parse(bytes.toString('utf8'));
        if (migration.version !== index + 1 || file !== `${String(migration.version).padStart(4, '0')}_${migration.name}.json` ||
            !/^[a-z][a-z0-9_]+$/.test(migration.name) || !migration.tables?.length) throw new Error('Migration ordering or name is invalid.');
        const tables = migration.tables.map(table => ({ ...table, sql: createTableSQL(table) }));
        if (new Set([...migrations.flatMap(item => item.tables.map(table => table.name)), ...tables.map(table => table.name)]).size !==
            migrations.reduce((count, item) => count + item.tables.length, 0) + tables.length) throw new Error('Duplicate migration table.');
        // Stable across Windows/Linux checkouts; compiler changes that alter DDL
        // also invalidate the checksum instead of silently changing old migrations.
        migrations.push({ ...migration, tables, checksum: createHash('sha256').update(bytes.toString('utf8').replaceAll('\r\n', '\n'))
            .update('\n--compiled-ddl--\n').update(tables.map(table => table.sql).join('\n')).digest('hex') });
    }
    if (!migrations.length) throw new Error('No migrations found.');
    return migrations;
}
export async function verifyMigrationTarget(connection, config) {
    if (process.env.NODE_ENV === 'production' || !['127.0.0.1', '::1'].includes(config.host) || !(/^trike_(development|disposable)_[a-z0-9_]{1,32}$/.test(config.database || '') || config.database === 'trike_v2_test') ||
        !/^trike_migrator_[a-z0-9_]{1,24}$/.test(config.user || '')) throw new Error('Only dedicated local nonproduction targets are supported.');
    const [[identity]] = await connection.execute('SELECT DATABASE() AS db, VERSION() AS version, CURRENT_USER() AS account, @@foreign_key_checks AS fk, @@sql_mode AS sql_mode');
    const version = /^(\d+)\.(\d+)\.(\d+)/.exec(identity?.version || '');
    const tidb = /TiDB-v(\d+)\.(\d+)\.(\d+)/i.exec(identity?.version || '');
    const supported = tidb ? Number(tidb[1]) > 8 || (Number(tidb[1]) === 8 && Number(tidb[2]) >= 5) :
        version && !/mariadb/i.test(identity.version) && (Number(version[1]) > 8 || (Number(version[1]) === 8 && (Number(version[2]) > 0 || Number(version[3]) >= 16)));
    if (identity?.db !== config.database || identity?.account?.split('@')[0] !== config.user || !supported ||
        Number(identity.fk) !== 1 || !/STRICT_(TRANS|ALL)_TABLES/.test(identity.sql_mode || '')) throw new Error('Target identity, version or integrity settings rejected.');
    if (tidb) {
        const [[settings]] = await connection.execute('SELECT @@tidb_enable_check_constraint AS checks');
        if (!['1', 'ON'].includes(String(settings?.checks).toUpperCase())) throw new Error('TiDB CHECK enforcement must already be enabled by an operator.');
    }
    let grantDatabase = config.database;
    if (!tidb) {
        const [[settings]] = await connection.execute('SELECT @@GLOBAL.partial_revokes AS partial_revokes');
        if (!['0','1','OFF','ON'].includes(String(settings?.partial_revokes).toUpperCase())) throw new Error('Cannot verify exact schema grant scope.');
        if (['0','OFF'].includes(String(settings.partial_revokes).toUpperCase())) grantDatabase = grantDatabase.replaceAll('_','\\_');
    }
    const [grants] = await connection.execute('SHOW GRANTS');
    if (!grants.length || grants.some(row => {
        const match = /^GRANT (.+) ON (.+) TO /i.exec(Object.values(row)[0]);
        if (!match || /WITH GRANT OPTION/i.test(Object.values(row)[0])) return true;
        if (match[1] === 'USAGE') return false;
        return match[2].replaceAll('`', '') !== `${grantDatabase}.*` ||
            match[1].split(',').some(privilege => !['SELECT', 'INSERT', 'UPDATE', 'CREATE', 'ALTER', 'INDEX', 'REFERENCES'].includes(privilege.trim()));
    })) throw new Error('Migration account must have only dedicated-schema privileges.');
}
export { validateHistory } from './migrationExecution.js';
export async function runMigrations(connection, config, options = {}) {
    await verifyMigrationTarget(connection, config);
    return executeMigrationPlan(connection, config, { ...options, migrations: options.migrations || await loadMigrations() });
}
