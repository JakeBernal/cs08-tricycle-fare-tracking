// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Offline metadata/DDL interruption tests. No MySQL or TiDB connections.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadMigrations, migrationConfig, migrationOptions, runMigrations, validateHistory } from '../src/db/migrationRunner.js';
import { ledger, createTableSQL, verifyTable } from '../src/db/migrationSchema.js';

const env = { NODE_ENV: 'test', TRIKE_MIGRATION_PURPOSE: 'disposable', TRIKE_MIGRATION_HOST: '127.0.0.1', TRIKE_MIGRATION_PORT: '3306',
    TRIKE_MIGRATION_DATABASE: 'trike_disposable_offline', TRIKE_MIGRATION_USER: 'trike_migrator_offline', TRIKE_MIGRATION_PASSWORD: 'synthetic-test-only' };
const config = migrationConfig(env), migrations = await loadMigrations();
function metadata(table) {
    return { database: config.database, engine: 'InnoDB',
        columns: Object.entries(table.columns).map(([name, column]) => ({ COLUMN_NAME: name, COLUMN_TYPE: column.type,
            IS_NULLABLE: column.nullable === false ? 'NO' : 'YES', COLUMN_DEFAULT: column.default ?? null,
            EXTRA: (column.autoIncrement ? 'auto_increment' : '') + (column.onUpdate ? ' on update CURRENT_TIMESTAMP' : ''), GENERATION_EXPRESSION: column.generated || '' })),
        indexes: [table.primary, ...(table.unique || []), ...(table.indexes || [])].flatMap((columns, index) => columns.map((name, order) => ({
            INDEX_NAME: index === 0 ? 'PRIMARY' : 'index' + index, NON_UNIQUE: index > (table.unique?.length || 0) ? 1 : 0, SEQ_IN_INDEX: order + 1, COLUMN_NAME: name, SUB_PART: null }))),
        foreignKeys: (table.foreignKeys || []).flatMap((key, index) => key.columns.map((name, order) => ({ CONSTRAINT_NAME: 'fk' + index,
            ORDINAL_POSITION: order + 1, COLUMN_NAME: name, REFERENCED_COLUMN_NAME: key.references[order], REFERENCED_TABLE_NAME: key.table, REFERENCED_TABLE_SCHEMA: config.database, DELETE_RULE: key.onDelete }))),
        checks: (table.checks || []).map(check => ({ CHECK_CLAUSE: check, ENFORCED: 'YES' })) };
}
function database({ populated = false } = {}) {
    const definitions = [ledger, ...migrations.flatMap(migration => migration.tables)];
    const tables = new Map(populated ? migrations[0].tables.map(table => [table.name, metadata(table)]) : []);
    const historical = { users: [{ id: 91, role: 'passenger', password_hash: 'unchanged hash' }], fare_calculations: [{ id: 17, total_fare: '19.45', fare_setting_id: 3 }], fare_settings: [{ id: 3, is_active: 0 }] };
    return { tables, historical, rows: [], queries: [], failAfterCreate: null, failProgress: false, lock: 1, released: 0,
        identity: { db: config.database, version: '8.0.36', account: config.user + '@localhost', fk: 1, sql_mode: 'STRICT_TRANS_TABLES' },
        grants: [{ grant: `GRANT SELECT, INSERT, UPDATE, CREATE, ALTER, INDEX, REFERENCES ON \`${config.database}\`.* TO 'operator'@'localhost'` }],
        async execute(sql, params = []) {
            this.queries.push(sql);
            if (sql.startsWith('SELECT DATABASE()')) return [[this.identity]];
            if (sql.includes('@@GLOBAL.partial_revokes')) return [[{partial_revokes:this.partialRevokes ?? 1}]];
            if (sql === 'SHOW GRANTS') return [this.grants];
            if (sql.includes('tidb_enable_check_constraint')) return [[{ checks: this.checks ?? 1 }]];
            if (sql.includes('GET_LOCK')) return [[{ acquired: this.lock }]];
            if (sql.includes('RELEASE_LOCK')) { this.released++; return [[{ released: 1 }]]; }
            if (sql.startsWith('SELECT version')) return [structuredClone(this.rows)];
            if (sql.startsWith('CREATE TABLE')) {
                const table = definitions.find(item => createTableSQL(item) === sql);
                assert.ok(table, 'Only reviewed CREATE statements are allowed');
                this.tables.set(table.name, metadata(table));
                if (this.failAfterCreate === table.name) { this.failAfterCreate = null; throw new Error('Lost DDL acknowledgement'); }
                return [{}];
            }
            if (sql.startsWith('INSERT INTO schema_migrations')) { this.rows.push({ version: params[0], name: params[1], checksum: params[2], status: 'applying', completed_steps: 0 }); return [{}]; }
            if (sql.startsWith('UPDATE schema_migrations SET completed_steps')) {
                if (this.failProgress) { this.failProgress = false; throw new Error('Lost progress acknowledgement'); }
                this.rows.find(row => row.version === params[1]).completed_steps = params[0]; return [{}];
            }
            if (sql.startsWith("UPDATE schema_migrations SET status = 'applied'")) { this.rows.find(row => row.version === params[0]).status = 'applied'; return [{}]; }
            throw new Error('Unexpected query in offline migration test');
        }
    };
}
const run = (db, apply = true) => runMigrations(db, config, { apply, migrations, inspect: async (connection, schema, name) => structuredClone(connection.tables.get(name) || null) });
test('Migration files are contiguous, checksummed and strictly CREATE-only', () => {
    assert.deepEqual(migrations.map(item => item.version), [1, 2, 3, 4, 5]);
    for (const migration of migrations) {
        assert.match(migration.checksum, /^[a-f0-9]{64}$/);
        for (const table of migration.tables) { assert.match(table.sql, /^CREATE TABLE IF NOT EXISTS /); assert.doesNotMatch(table.sql, /(^|;)\s*(DROP|DELETE|TRUNCATE|INSERT|UPDATE)\b/); }
    }
});
test('Invalid ordering and renamed/changed migration content cannot bypass history', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'trike-migration-order-'));
    try {
        const url = pathToFileURL(directory + path.sep);
        await writeFile(path.join(directory, '0002_wrong.json'), JSON.stringify({ version: 2, name: 'wrong', tables: [] }));
        await assert.rejects(loadMigrations(url), /ordering/);
    } finally { assert.equal(path.dirname(path.resolve(directory)), path.resolve(tmpdir())); await rm(directory, { recursive: true, force: true }); }
    const row = { version: 1, name: migrations[0].name, checksum: migrations[0].checksum, completed_steps: 5, status: 'applied' };
    validateHistory(migrations, [row]);
    for (const change of [{ checksum: '0'.repeat(64) }, { version: 2 }, { status: 'applied', completed_steps: 0 }]) assert.throws(() => validateHistory(migrations, [{ ...row, ...change }]), /mismatch/);
});
test('Checksums survive CRLF checkouts but detect changed migration definitions', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'trike-migration-hash-'));
    try {
        const url = pathToFileURL(directory + path.sep);
        for (const migration of migrations) {
            const filename = `${String(migration.version).padStart(4, '0')}_${migration.name}.json`;
            const source = await readFile(new URL('../src/db/migrations/' + filename, import.meta.url), 'utf8');
            await writeFile(path.join(directory, filename), source.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n'));
        }
        assert.deepEqual((await loadMigrations(url)).map(item => item.checksum), migrations.map(item => item.checksum));
        const filename = path.join(directory, '0002_eligibility_foundation.json');
        const changed = JSON.parse(await readFile(filename, 'utf8')); changed.tables[0].columns.granted_at.nullable = true;
        await writeFile(filename, JSON.stringify(changed));
        assert.notEqual((await loadMigrations(url))[1].checksum, migrations[1].checksum);
    } finally { assert.equal(path.dirname(path.resolve(directory)), path.resolve(tmpdir())); await rm(directory, { recursive: true, force: true }); }
});
test('Target config rejects production, existing databases, remote hosts and privileged users', () => {
    for (const change of [{ NODE_ENV: 'production' }, { TRIKE_MIGRATION_DATABASE: 'cs08_fare_tracking' }, { TRIKE_MIGRATION_DATABASE: 'cs08_fare_tracking_cloud' },
        { TRIKE_MIGRATION_HOST: 'localhost' }, { TRIKE_MIGRATION_HOST: 'example.com' }, { TRIKE_MIGRATION_USER: 'root' }, { TRIKE_MIGRATION_PURPOSE: 'production' }, { TRIKE_MIGRATION_PORT: 'bad' }]) assert.throws(() => migrationConfig({ ...env, ...change }));
    assert.deepEqual(migrationOptions([], config.database), { apply: false });
    assert.throws(() => migrationOptions(['--apply'], config.database));
    assert.throws(() => migrationOptions(['--apply', '--confirm=wrong'], config.database));
    assert.throws(() => migrationConfig({ ...env, TRIKE_MIGRATION_DATABASE:'trike_v2_test' }));
    assert.equal(migrationConfig({ ...env, TRIKE_MIGRATION_DATABASE:'trike_v2_test', TRIKE_V2_TEST_ACK:'isolated-test-only' }).database,'trike_v2_test');
});
test('Actual server identity, grants, FK checks and TiDB CHECK enforcement fail closed', async () => {
    for (const change of [{ db: 'production' }, { account: 'root@localhost' }, { fk: 0 }, { version: '5.7.44' }, { version: '8.0.11-TiDB-v6.5.0' }, { sql_mode: '' }]) {
        const db = database(); Object.assign(db.identity, change); await assert.rejects(run(db)); assert.ok(!db.queries.some(sql => sql.startsWith('CREATE')));
    }
    const db = database(); db.grants = [{ grant: "GRANT ALL PRIVILEGES ON *.* TO 'operator'@'localhost'" }]; await assert.rejects(run(db), /privileges/);
    db.grants = database().grants; db.identity.version = '8.0.11-TiDB-v8.5.4'; db.checks = 0; await assert.rejects(run(db), /CHECK/);
    db.checks = 1; await run(db, false);
});
test('Plan is read-only and fresh installation creates all required structures', async () => {
    const db = database(); const plan = await run(db, false);
    assert.equal(plan.length, 18); assert.equal(db.tables.size, 0); assert.equal(db.rows.length, 0);
    assert.ok(db.queries.every(sql => sql.startsWith('SELECT') || sql === 'SHOW GRANTS'));
    await run(db); assert.equal(db.tables.size, 19); assert.ok(db.rows.every(row => row.status === 'applied'));
    const created = db.queries.filter(sql => sql.startsWith('CREATE')).length;
    await run(db); assert.equal(db.queries.filter(sql => sql.startsWith('CREATE')).length, created);
});

test('MySQL schema grants reject wildcard underscores unless server treats them literally', async () => {
    const db = database(); db.partialRevokes = 0;
    await assert.rejects(run(db,false),/privileges/);
    db.grants = [{grant:database().grants[0].grant.replace(config.database,config.database.replaceAll('_','\\_'))}];
    await run(db,false);
    db.partialRevokes = 1;
    await assert.rejects(run(db,false),/privileges/);
    db.grants = database().grants;
    await run(db,false);
    db.partialRevokes = 'unknown';
    await assert.rejects(run(db,false),/grant scope/);
    assert.ok(!db.queries.some(sql=>sql.startsWith('CREATE')));
});
test('Populated legacy tables, IDs, password hashes, fare values and versions are untouched', async () => {
    const db = database({ populated: true }), before = structuredClone(db.historical);
    await run(db); assert.deepEqual(db.historical, before);
    assert.ok(!db.queries.some(sql => /^(INSERT INTO|UPDATE|DELETE FROM) (users|fare_settings|fare_calculations|route_history|activity_logs)\b/.test(sql)));
    assert.ok(!db.queries.some(sql => /^CREATE TABLE.*`(users|fare_settings|fare_calculations|route_history|activity_logs)`/.test(sql)));
    const original = await readFile(new URL('../src/db/schema.sql', import.meta.url), 'utf8');
    assert.match(original, /role ENUM\('passenger', 'admin'\)/);
    assert.equal(migrations[1].tables.find(table => table.name === 'eligibility_applications').unique.some(columns => columns[0] === 'approved_user_id'), true);
});
test('Lost DDL acknowledgement and failed progress write resume without duplicate creation', async () => {
    for (const type of ['ddl', 'progress']) {
        const db = database({ populated: true });
        if (type === 'ddl') db.failAfterCreate = 'eligibility_applications'; else db.failProgress = true;
        await assert.rejects(run(db)); assert.ok(db.rows.some(row => row.status === 'applying'));
        await run(db); assert.ok(db.rows.every(row => row.status === 'applied'));
        assert.equal(db.queries.filter(sql => sql.startsWith('CREATE TABLE IF NOT EXISTS `eligibility_applications` (')).length, 1);
        assert.equal(db.released, 2);
    }
});
test('Schema drift and checksum corruption stop before any additional DDL', async () => {
    const db = database({ populated: true }); db.tables.get('users').columns[0].COLUMN_TYPE = 'bigint unsigned';
    await assert.rejects(run(db), /drift/); assert.ok(!db.queries.some(sql => sql.startsWith('CREATE')));
    const clean = database(); await run(clean); clean.rows[0].checksum = 'tampered';
    const count = clean.queries.length; await assert.rejects(run(clean), /checksum/);
    assert.ok(!clean.queries.slice(count).some(sql => sql.startsWith('CREATE')));
});
test('Missing unique approval constraint, owner FK, generated expression and CHECK are detected', () => {
    const table = migrations[1].tables.find(item => item.name === 'eligibility_applications');
    for (const mutate of [m => { m.indexes = m.indexes.filter(index => index.COLUMN_NAME !== 'approved_user_id'); }, m => { m.foreignKeys = []; },
        m => { m.columns.find(column => column.COLUMN_NAME === 'approved_user_id').GENERATION_EXPRESSION = ''; }, m => { m.checks = []; }]) {
        const altered = metadata(table); mutate(altered); assert.throws(() => verifyTable(table, altered), /drift/);
    }
});
test('Concurrent runner lock failure does not write or release another runner lock', async () => {
    const db = database(); db.lock = 0; await assert.rejects(run(db), /lock/); assert.equal(db.tables.size, 0); assert.equal(db.released, 0);
});
