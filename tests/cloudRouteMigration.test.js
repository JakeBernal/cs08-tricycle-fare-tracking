// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 11, 2026
// Offline fixtures and SQL doubles only. No credentials, providers or databases.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudConfig, runSeeder, sampleUsers } from '../src/db/seedCloud.js';
import { migrationOptions, migrateSamples, runMigration, MIGRATION_CONFIRM } from '../src/db/migrateCloudRoutes.js';
import { legacySamples, verifiedSamples, sampleFare, creationLog, routeEvidence, sameGeometry } from '../src/db/cloudSampleRoutes.js';
import { createOSRMService } from '../src/services/osrmService.js';
import { historicalRoute } from '../public/js/passenger-data.js';
import { fakeDatabase, env, settings } from './helpers/cloudDatabase.js';

function populatedDatabase() {
    const db = fakeDatabase();
    db.data.users.push(...sampleUsers().map((user, i) => ({ id: i + 10, ...user, password_hash: '$2b$10$' + 'A'.repeat(53) })));
    // Existing API-generated history must survive unchanged.
    for (let i = 1; i <= 3; i++) {
        db.data.route_history.push({ id: i, user_id: 1, origin_name: `API original ${i}`, destination_name: 'Original destination', route_geometry: { type: 'LineString', coordinates: [[120, 16], [120.01, 16.01]] } });
        db.data.fare_calculations.push({ id: i, user_id: 1, route_id: i, total_fare: '15.00' });
    }
    for (const [i, sample] of legacySamples().entries()) {
        const user = db.data.users.find(user => user.email === `trike.cloud.v1.passenger${sample.number}@example.com`);
        const route = { id: i + 10, user_id: user.id, ...sample.route };
        // Store decimal strings exactly as the real driver returns them.
        for (const key of ['origin_lat', 'origin_lon', 'destination_lat', 'destination_lon']) route[key] = route[key].toFixed(7);
        route.distance_km = route.distance_km.toFixed(3);
        db.data.route_history.push(route);
        db.data.fare_calculations.push({ id: i + 10, ...sampleFare(user.id, route.id, settings, sample) });
        db.data.activity_logs.push({ id: i + 10, ...creationLog(user.id, sample, true) });
    }
    return db;
}
const run = (db, write = false) => runMigration({ config: cloudConfig(env), options: { write }, connect: async () => db });

test('migration requires exact write confirmation and defaults to read-only', () => {
    assert.deepEqual(migrationOptions([]), { write: false });
    assert.equal(migrationOptions(['--write', `--confirm=${MIGRATION_CONFIRM}`]).write, true);
    for (const args of [['--write'], ['--force'], ['--dry-run', '--write'], ['--write', '--confirm=wrong']]) assert.throws(() => migrationOptions(args));
});

test('retained real OSRM responses pass the existing service and historical map parser offline', async () => {
    const samples = verifiedSamples();
    assert.equal(samples.length, 20);
    assert.deepEqual(new Set(samples.map(sample => sample.category)), new Set(['none', 'student', 'senior', 'pwd']));
    for (const [i, evidence] of routeEvidence.routes.entries()) {
        const origin = routeEvidence.geocodes.find(row => row.id === evidence.originId);
        const destination = routeEvidence.geocodes.find(row => row.id === evidence.destinationId);
        const router = createOSRMService({ baseUrl: 'https://router.project-osrm.org', fetchFn: async url => {
            assert.equal(String(url), evidence.url); return Response.json(evidence.response);
        } });
        const result = await router.getRoute(origin.location, destination.location);
        assert.equal(result.distance_km, samples[i * 4].route.distance_km);
        assert.equal(result.duration_seconds, samples[i * 4].route.duration_seconds);
        assert.deepEqual(result.route_geometry, samples[i * 4].route.route_geometry);
        assert.ok(historicalRoute(samples[i * 4].route));
        assert.equal(sameGeometry(JSON.stringify(result.route_geometry), result.route_geometry), true);
    }
});

test('migration dry-run plans only 20 dedicated pairs without any mutation', async () => {
    const db = populatedDatabase(); const before = structuredClone(db.data);
    const result = await run(db);
    assert.equal(result.route_updates, 20); assert.equal(result.fare_updates, 20); assert.equal(result.audit_inserts, 20);
    assert.ok(result.minimum_examples > 0);
    assert.deepEqual(db.data, before);
    assert.ok(db.queries.every(query => /^(SELECT|SHOW)/.test(query.sql)));
    assert.equal(db.rollbacks, 1); assert.equal(db.commits, 0); assert.equal(db.ended, 1);
});

test('migration preserves IDs, accounts, historical rules and original API routes; reruns and seeder are consistent', async () => {
    const db = populatedDatabase();
    // Active version differs; dedicated fares still reference historical version 7.
    db.data.fare_settings[0].is_active = 0;
    db.data.fare_settings.push({ ...settings, id: 8, base_fare: '25.00', minimum_fare: '25.00' });
    const before = structuredClone(db.data);
    assert.equal((await run(db, true)).route_updates, 20);
    assert.deepEqual(db.data.users, before.users);
    assert.deepEqual(db.data.fare_settings, before.fare_settings);
    assert.deepEqual(db.data.route_history.slice(0, 3), before.route_history.slice(0, 3));
    assert.deepEqual(db.data.fare_calculations.slice(0, 3), before.fare_calculations.slice(0, 3));
    assert.deepEqual(db.data.activity_logs.slice(0, 20), before.activity_logs);
    assert.equal(db.data.activity_logs.length, 40);
    for (const [i, sample] of verifiedSamples().entries()) {
        const route = db.data.route_history[i + 3], fare = db.data.fare_calculations[i + 3];
        assert.equal(route.id, before.route_history[i + 3].id);
        assert.equal(fare.id, before.fare_calculations[i + 3].id);
        assert.equal(fare.route_id, route.id); assert.equal(fare.user_id, route.user_id);
        assert.equal(fare.fare_setting_id, 7); assert.equal(fare.discount_type, sample.category);
        assert.equal(Number(fare.total_fare), sampleFare(route.user_id, route.id, settings, sample).total_fare);
        assert.ok(historicalRoute(route));
    }
    const after = structuredClone(db.data);
    assert.equal((await run(db, true)).route_updates, 0);
    assert.deepEqual(db.data, after);
    const counts = await runSeeder({ config: cloudConfig(env), options: { write: false }, connect: async () => db });
    assert.deepEqual(counts, { users: 0, route_history: 0, fare_calculations: 0, activity_logs: 0 });
    assert.deepEqual(db.data, after);
    assert.ok(!db.queries.some(query => /UPDATE (users|fare_settings)/.test(query.sql)));
});

test('new seeder refuses to duplicate the existing simulated batch', async () => {
    const db = populatedDatabase(); const before = structuredClone(db.data);
    await assert.rejects(runSeeder({ config: cloudConfig(env), options: { write: false }, connect: async () => db }), /migration first/);
    assert.deepEqual(db.data, before);
});

test('reusable seeder creates verified samples for existing sample accounts without regenerating passwords', async () => {
    const db = populatedDatabase();
    db.data.route_history = db.data.route_history.slice(0, 3);
    db.data.fare_calculations = db.data.fare_calculations.slice(0, 3);
    db.data.activity_logs = [];
    const users = structuredClone(db.data.users);
    const invoke = write => runSeeder({ config: cloudConfig(env), options: { write }, connect: async () => db });
    assert.deepEqual(await invoke(true), { users: 0, route_history: 20, fare_calculations: 20, activity_logs: 20 });
    assert.deepEqual(db.data.users, users);
    assert.ok(db.data.route_history.slice(3).every(historicalRoute));
    assert.ok(db.data.activity_logs.every(log => log.action === 'CLOUD_SAMPLE_OSRM'));
    assert.deepEqual(await invoke(false), { users: 0, route_history: 0, fare_calculations: 0, activity_logs: 0 });
});

test('migration rejects changed owners, labels, coordinates, amounts, category, geometry and missing/duplicate pairs before writes', async () => {
    for (const change of [db => { db.data.route_history[3].user_id = 1; },
        db => { db.data.route_history[3].origin_name += ' changed'; },
        db => { db.data.route_history[3].destination_lat = '16.0200001'; },
        db => { db.data.route_history[3].route_geometry = { type: 'LineString', coordinates: [[120,16],[120.01,16.01]] }; },
        db => { db.data.fare_calculations[3].total_fare = '99.00'; },
        db => { db.data.fare_calculations[3].discount_type = 'pwd'; },
        db => { db.data.route_history.pop(); },
        db => { db.data.route_history.push({ ...db.data.route_history[3], id: 99 }); },
        db => { db.data.fare_settings.push({ ...settings, id: 8 }); },
        db => { db.data.users[1].name = 'Unrelated person'; },
        db => { db.data.activity_logs.pop(); }]) {
        const db = populatedDatabase(); change(db); const before = structuredClone(db.data);
        await assert.rejects(run(db, true));
        assert.deepEqual(db.data, before);
        assert.ok(!db.queries.some(query => /^(UPDATE|INSERT)/.test(query.sql)));
        assert.equal(db.rollbacks, 1); assert.equal(db.ended, 1);
    }
});

test('migration failures after updates rollback the entire batch and close the connection', async () => {
    const db = populatedDatabase(); const before = structuredClone(db.data);
    db.failOn = 'INSERT INTO activity_logs';
    await assert.rejects(run(db, true));
    assert.deepEqual(db.data, before); assert.equal(db.commits, 0); assert.equal(db.ended, 1);
    const dry = populatedDatabase(); await migrateSamples(dry); // Pure planner also stays read-only.
    assert.ok(dry.queries.every(query => query.sql.startsWith('SELECT')));
});
