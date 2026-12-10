// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateCalculation, displayValues, changedValues, validateInput, calculationError } from '../public/js/fare-view.js';
import { createProviderQueue } from '../src/utils/providerQueue.js';
import { createOSRMService } from '../src/services/osrmService.js';
import { publicMapConfig } from '../src/config/mapConfig.js';

// Offline API fixtures only; never displayed as production data or written to MySQL.
function result() {
    return {
        fare_id: 1, fare_setting_id: 1,
        route: { origin: { name: 'Test A', lat: 16, lon: 120 }, destination: { name: 'Test B', lat: 16.01, lon: 120.01 },
            distance_km: 2, duration_minutes: 6, route_geometry: { type: 'LineString', coordinates: [[120,16],[120.01,16.01]] } },
        fare: { distance_km: 2, base_fare: 18, additional_charge: 7, subtotal: 25, discount_amount: 5,
            discounted_fare: 20, minimum_fare: 22, minimum_fare_applied: true, total_fare: 22,
            discount_type: 'student', discount_rate: 20 }
    };
}
test('Fare display uses server amounts and reports the server minimum adjustment', () => {
    const data = validateCalculation(result());
    const display = displayValues(data);
    assert.match(display.total_fare, /22\.00/);
    assert.match(display.minimum_adjustment, /2\.00/);
    assert.match(display.discount_amount, /5\.00.*20%/);
});
test('Missing or invalid route geometry cannot become a successful preview', () => {
    const data = result(); data.route.route_geometry.coordinates[0][0] = Infinity;
    assert.throws(() => validateCalculation(data), /incomplete/);
    delete data.route; assert.throws(() => validateCalculation(data));
});
test('Malformed amounts and saved IDs are rejected', () => {
    const data = result(); data.fare.total_fare = '22';
    assert.throws(() => validateCalculation(data));
    const saved = result(); delete saved.fare_id;
    assert.throws(() => validateCalculation(saved, true));
});
test('Saved comparison includes changed breakdown values even with unchanged total', () => {
    const before = result(), after = result(); after.fare.base_fare = 19;
    assert.deepEqual(changedValues(before, after).map(item => item.key), ['base_fare']);
});
test('Locations and discount input match the backend constraints', () => {
    assert.equal(validateInput({ origin: 'Alpha', destination: 'Beta', discount_type: 'none' }), null);
    assert.match(validateInput({ origin: 'Alpha', destination: 'alpha', discount_type: 'none' }), /different/);
    assert.match(validateInput({ origin: 'a', destination: 'Beta', discount_type: 'none' }), /2 to 200/);
    assert.match(validateInput({ origin: 'Alpha', destination: 'Beta', discount_type: 'invalid' }), /discount/);
});
test('Provider and rate-limit errors get actionable messages without a simulated route', () => {
    for (const status of [400,404,429,502,503,504]) assert.ok(calculationError({ message: 'Request failed.', status }).length > 20);
});
function fakeQueue(options = {}) {
    let time = 1000;
    const starts = [];
    const schedule = createProviderQueue({ now: () => time, wait: async ms => { time += ms; }, ...options });
    return { schedule, starts, request: async () => { starts.push(time); return { ok: true }; }, advance: ms => { time += ms; } };
}
test('Shared provider queue paces and serializes distinct requests', async () => {
    const q = fakeQueue();
    await Promise.all(['a','b','c'].map(key => q.schedule(key, q.request)));
    assert.deepEqual(q.starts, [1000,2100,3200]);
});
test('Concurrent identical routing requests coalesce and cache is isolated from mutation', async () => {
    const q = fakeQueue();
    const [a,b] = await Promise.all([q.schedule('a',q.request), q.schedule('a',q.request)]);
    a.ok = false; assert.equal(b.ok,true);
    assert.equal((await q.schedule('a',q.request)).ok,true); assert.equal(q.starts.length,1);
});
test('Expired route cache refreshes through the paced queue', async () => {
    const q = fakeQueue({ cacheMs: 100 });
    await q.schedule('a',q.request); q.advance(101); await q.schedule('a',q.request);
    assert.equal(q.starts.length,2);
});
test('Routing admission is bounded and failures do not poison later requests', async () => {
    const q = fakeQueue({ maxPending: 1 });
    const failed = q.schedule('a',async () => { throw new Error('upstream failure'); });
    await assert.rejects(q.schedule('b',q.request), error => error.statusCode === 503);
    await assert.rejects(failed, /upstream/);
    assert.equal((await q.schedule('b',q.request)).ok,true);
});
test('OSRM wrapper coalesces calls while preserving each caller location names', async () => {
    let calls = 0;
    const service = createOSRMService({ baseUrl: 'https://example.invalid', fetchFn: async () => {
        calls++;
        return { ok: true, json: async () => ({ code: 'Ok', routes: [{ distance: 2000, duration: 360,
            geometry: { type: 'LineString', coordinates: [[120,16],[120.01,16.01]] } }] }) };
    } });
    const a = { name: 'A', lat: 16, lon: 120 }, b = { name: 'B', lat: 16.01, lon: 120.01 };
    const values = await Promise.all([service.getRoute(a,b), service.getRoute({ ...a, name: 'Other A' },b)]);
    assert.equal(calls,1); assert.equal(values[1].origin.name,'Other A');
});
test('Public map configuration exposes only approved values and supports switching', () => {
    const config = publicMapConfig({ MAP_TILE_URL: 'https://tiles.example.invalid/{z}/{x}/{y}.png', JWT_SECRET: 'not-public', DB_PASSWORD: 'not-public' });
    assert.equal(config.tileUrl,'https://tiles.example.invalid/{z}/{x}/{y}.png');
    assert.deepEqual(config.center,[16.02182,120.23194]);
    assert.equal(JSON.stringify(config).includes('not-public'),false);
});
test('Insecure or non-template tile configuration is rejected', () => {
    assert.throws(() => publicMapConfig({ MAP_TILE_URL: 'http://example.invalid/{z}/{x}/{y}.png' }));
    assert.throws(() => publicMapConfig({ MAP_TILE_URL: 'https://example.invalid/image.png' }));
});
test('Leaflet is pinned with SRI and no browser geocoding/routing provider URL', async () => {
    const html = await readFile(new URL('../public/calculator.html', import.meta.url),'utf8');
    assert.match(html,/leaflet@1\.9\.4/); assert.equal((html.match(/integrity="sha256-/g)||[]).length,2);
    for (const file of ['calculator.js','map.js']) {
        const js = await readFile(new URL('../public/js/'+file,import.meta.url),'utf8');
        assert.doesNotMatch(js,/nominatim\.openstreetmap\.org|router\.project-osrm\.org/);
    }
});
