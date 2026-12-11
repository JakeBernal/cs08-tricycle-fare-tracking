// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 11, 2026
// In-memory SQL double only: no local/cloud database or external provider access.
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { generateKeyPairSync, privateDecrypt, constants } from 'node:crypto';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { cloudConfig, optionsFrom, sampleUsers, expectedColumns, TARGET, CONFIRM,
    verifyTarget, prepareRetention, exportCredentials, runSeeder } from '../src/db/seedCloud.js';
import { blockedDemoIdentity } from '../src/config/security.js';
import { calculateFare } from '../src/services/fareService.js';

import { env, settings, fakeDatabase } from './helpers/cloudDatabase.js';
import { legacySamples } from '../src/db/cloudSampleRoutes.js';

const run = (db, write = false, extra = {}) => runSeeder({ config: cloudConfig(env),
    options: { write }, samples: legacySamples(), retention: null, connect: async () => db, ...extra });

test('cloud config uses dedicated variables, verified TLS and fixed target; rejects unsafe config', () => {
    const config = cloudConfig(env);
    assert.deepEqual(config.ssl, { rejectUnauthorized: true, verifyIdentity: true });
    assert.equal(config.multipleStatements, false);
    for (const change of [{ CLOUD_SEED_HOST: 'localhost' }, { CLOUD_SEED_PORT: '3306' },
        { CLOUD_SEED_DATABASE: 'cs08_fare_tracking' }, { CLOUD_SEED_USER: 'cluster.root' },
        { CLOUD_SEED_USER: '' }, { CLOUD_SEED_PASSWORD: '' }, { NODE_TLS_REJECT_UNAUTHORIZED: '0' }]) {
        assert.throws(() => cloudConfig({ ...env, ...change }));
    }
    assert.throws(() => cloudConfig({ DB_HOST: TARGET.host, DB_PASSWORD: 'ignored' }));
});

test('writes require exact explicit confirmation; default is dry-run', () => {
    assert.deepEqual(optionsFrom([]), { write: false, discard: false });
    assert.throws(() => optionsFrom(['--write']));
    assert.throws(() => optionsFrom(['--write', `--confirm=${CONFIRM}`, '--dry-run']));
    assert.throws(() => optionsFrom(['--force']));
    assert.equal(optionsFrom(['--write', `--confirm=${CONFIRM}`, '--discard-passwords']).write, true);
});

test('40 names/emails satisfy auth limits and production domain guard', () => {
    const users = sampleUsers();
    assert.equal(new Set(users.map(user => user.email)).size, 40);
    for (const role of ['admin', 'passenger']) assert.equal(users.filter(user => user.role === role).length, 20);
    for (const user of users) {
        assert.ok(user.name.length <= 100 && user.email.length <= 150);
        assert.match(user.email, /^[^\s@]+@example\.com$/);
        assert.equal(blockedDemoIdentity(user.email, true), false);
    }
});

test('target/schema/account verification fails closed before writes', async () => {
    for (const modify of [db => { db.identity.db = 'wrong'; }, db => { db.identity.version = 'MySQL'; },
        db => { db.identity.account = 'root@%'; }, db => { db.columns.pop(); },
        db => { db.columns[0].COLUMN_TYPE = 'bigint unsigned'; },
        db => { db.grants = [{ grant: "GRANT ALL PRIVILEGES ON *.* TO 'cs08_app'@'%'" }]; }]) {
        const db = fakeDatabase(); modify(db);
        await assert.rejects(run(db, true));
        assert.equal(db.ended, 1);
        assert.equal(db.queries.some(query => query.sql.startsWith('INSERT')), false);
    }
    await verifyTarget(fakeDatabase(), cloudConfig(env));
});

test('dry-run plans records with zero mutations, hashes, exports or locks', async () => {
    const db = fakeDatabase(); const before = structuredClone(db.data);
    assert.deepEqual(await run(db), { users: 40, route_history: 20, fare_calculations: 20, activity_logs: 20 });
    assert.deepEqual(db.data, before);
    assert.ok(db.queries.every(query => /^(SELECT|SHOW)/.test(query.sql)));
    assert.equal(db.rollbacks, 1); assert.equal(db.commits, 0); assert.equal(db.ended, 1);
});

test('write + repeat preserves passwords/history; hashes unique secrets and reuses actual fare service', async (t) => {
    const db = fakeDatabase();
    const captured = [];
    const retention = { selected: sampleUsers().map(user => user.email) };
    await run(db, true, { retention, exportFn: async (_, credentials) => captured.push(...credentials) });
    assert.equal(captured.length, 40);
    assert.equal(new Set(captured.map(item => item.password)).size, 40);
    for (const item of captured) {
        assert.equal(Buffer.byteLength(item.password), 43);
        assert.ok(await bcrypt.compare(item.password, db.data.users.find(user => user.email === item.email).password_hash));
    }
    assert.equal(db.data.users[0].password_hash, 'untouched');
    assert.deepEqual(db.data.fare_settings, [settings]);
    assert.deepEqual(new Set(db.data.fare_calculations.map(fare => fare.discount_type)), new Set(['none', 'student', 'senior', 'pwd']));
    assert.ok(db.data.fare_calculations.some(fare => fare.minimum_fare_applied));
    for (const fare of db.data.fare_calculations) {
        const route = db.data.route_history.find(row => row.id === fare.route_id);
        assert.equal(fare.user_id, route.user_id);
        assert.equal(Number(fare.total_fare), calculateFare(Number(route.distance_km), settings, fare.discount_type).total_fare);
        assert.match(route.origin_name, /SIMULATED/);
    }
    await t.test('database-rounded DECIMAL coordinate strings allow a read-only rerun with zero additions', async () => {
        assert.notEqual(16.03 + 4 * 0.001, Number('16.0340000'));
        assert.equal(db.data.route_history[4].destination_lat, '16.0340000');
        const snapshot = structuredClone(db.data);
        const queryOffset = db.queries.length;
        assert.deepEqual(await run(db), { users: 0, route_history: 0, fare_calculations: 0, activity_logs: 0 });
        assert.deepEqual(db.data, snapshot);
        assert.ok(db.queries.slice(queryOffset).every(query => /^(SELECT|SHOW)/.test(query.sql)));
    });
    await t.test('coordinates are normalized before insertion to seven decimal places', () => {
        const inserts = db.queries.filter(query => query.sql.startsWith('INSERT INTO route_history'));
        assert.equal(inserts.length, 20);
        for (const query of inserts) {
            for (const coordinate of query.params.slice(3, 7)) {
                assert.equal(coordinate, Number(coordinate.toFixed(7)));
            }
        }
    });
    await t.test('a genuine one-unit change at seven decimal places still rejects the route', async () => {
        const original = db.data.route_history[4].destination_lat;
        try {
            db.data.route_history[4].destination_lat = '16.0340001';
            await assert.rejects(run(db), /Sample route collision or changed record/);
        } finally { db.data.route_history[4].destination_lat = original; }
    });
    const before = structuredClone(db.data);
    // A changed active setting must not rewrite historical fares.
    db.data.fare_settings[0].is_active = 0;
    db.data.fare_settings.push({ ...settings, id: 8, base_fare: '20.00', minimum_fare: '20.00' });
    assert.deepEqual(await run(db, true), { users: 0, route_history: 0, fare_calculations: 0, activity_logs: 0 });
    for (const table of ['users', 'route_history', 'fare_calculations', 'activity_logs']) assert.deepEqual(db.data[table], before[table]);
    const firstLock = db.queries.findIndex(query => query.sql.includes('FOR UPDATE'));
    assert.match(db.queries[firstLock].sql, /fare_settings/);
    // Missing individual records are repaired without duplicating others.
    db.data.activity_logs.pop(); db.data.fare_calculations.pop();
    assert.deepEqual(await run(db, true), { users: 0, route_history: 0, fare_calculations: 1, activity_logs: 1 });
    // Changed sample markers/owners abort the entire batch.
    db.data.route_history[0].user_id = 1;
    await assert.rejects(run(db, true), /collision/);
    assert.equal(db.data.route_history.length, 20);
});

test('account collisions, missing settings and driver failures rollback and close', async () => {
    for (const change of [db => { db.data.users.push({ ...sampleUsers()[0], id: 4, name: 'Unrelated person' }); },
        db => { db.data.fare_settings = []; }, db => { db.data.fare_settings.push({ ...settings, id: 8 }); },
        db => { db.failOn = 'INSERT INTO users'; }]) {
        const db = fakeDatabase(); change(db); const before = structuredClone(db.data);
        await assert.rejects(run(db, true));
        assert.deepEqual(db.data, before); assert.equal(db.commits, 0);
        assert.equal(db.rollbacks, 1); assert.equal(db.ended, 1);
    }
    const db = fakeDatabase(); db.rollback = async () => { throw new Error('rollback unavailable'); };
    await assert.rejects(run(db)); assert.equal(db.ended, 1);
});

test('private retention is opt-in, external, encrypted, exclusive and decryptable only with private key', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'trike-seed-test-'));
    try {
        const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 3072 });
        const publicPath = path.join(dir, 'public.pem');
        await writeFile(publicPath, publicKey.export({ type: 'spki', format: 'pem' }));
        const retentionEnv = { CLOUD_SEED_RETAIN: sampleUsers()[0].email,
            CLOUD_SEED_PUBLIC_KEY: publicPath, CLOUD_SEED_CREDENTIAL_FILE: path.join(dir, 'encrypted.json') };
        await assert.rejects(prepareRetention({}, { write: true }), /retention/);
        assert.equal(await prepareRetention({}, { write: true, discard: true }), null);
        await assert.rejects(prepareRetention({ ...retentionEnv, CLOUD_SEED_CREDENTIAL_FILE: path.resolve('private.json') }, { write: true }), /outside/);
        await assert.rejects(prepareRetention({ ...retentionEnv, CLOUD_SEED_RETAIN: 'unrelated@example.com' }, { write: true }));
        const retention = await prepareRetention(retentionEnv, { write: true });
        const credential = { email: sampleUsers()[0].email, password: 'mock-only-unique-password' };
        await exportCredentials(retention, [credential]);
        const contents = await readFile(retention.filename, 'utf8');
        assert.equal(contents.includes(credential.password), false);
        const stored = JSON.parse(contents);
        const plaintext = privateDecrypt({ key: privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING,
            oaepHash: 'sha256' }, Buffer.from(stored.accounts[0].ciphertext, 'base64'));
        assert.deepEqual(JSON.parse(plaintext), credential);
        await assert.rejects(exportCredentials(retention, [credential]), { code: 'EEXIST' });
    } finally { await rm(dir, { recursive: true, force: true }); }
});

test('credential export failure rolls back inserts and closes connection', async () => {
    const db = fakeDatabase(); const before = structuredClone(db.data);
    await assert.rejects(run(db, true, { retention: { selected: [sampleUsers()[0].email] },
        exportFn: async () => { throw new Error('private export unavailable'); } }));
    assert.deepEqual(db.data, before); assert.equal(db.commits, 0);
    assert.equal(db.rollbacks, 1); assert.equal(db.ended, 1);
});
