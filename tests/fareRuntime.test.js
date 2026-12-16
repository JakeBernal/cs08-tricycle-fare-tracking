// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 16, 2026
// Full Express stack + verifiedRuntimePool. SQL and provider traffic stay offline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { portalHarness, closePortalPool } from './helpers/portalHarness.js';
import { calculateFare } from '../src/services/fareService.js';
import { routeProviderConfig } from '../src/config/mapConfig.js';

const trip = {
    origin: 'Pangasinan School of Arts and Trades',
    destination: 'Pangasinan State University, Lingayen'
};
const preview = '/api/routes/calculate';
const save = '/api/fares';
const post = (user, body = trip) => ({ user, method: 'POST', body });
const requests = [];

// Reproduce the staging service with only the deployment checklist variables.
// Install the provider double before the application constructs its singletons.
for (const key of ['NOMINATIM_BASE_URL', 'NOMINATIM_USER_AGENT', 'OSRM_BASE_URL', 'OSRM_USER_AGENT', 'EXTERNAL_API_TIMEOUT_MS']) {
    delete process.env[key];
}
globalThis.fetch = async (url, options) => {
    requests.push({ url, agent: options.headers['User-Agent'] });
    if (url.pathname === '/search') {
        const query = url.searchParams.get('q');
        if (query === 'Unavailable geocoder') throw new Error('private-marker');
        const lat = query === trip.origin ? '16' : query === trip.destination ? '16.01' : '16.02';
        return Response.json([{ display_name: query, lat, lon: '120' }]);
    }
    if (url.pathname.endsWith(';120,16.02')) throw new DOMException('private-marker', 'TimeoutError');
    return Response.json({ code: 'Ok', routes: [{
        distance: 5354, duration: 528,
        geometry: { type: 'LineString', coordinates: [[120, 16], [120, 16.01]] }
    }] });
};
test.after(closePortalPool);

async function setup(t) {
    const f = await portalHarness();
    t.after(f.close);
    Object.assign(f.state.settings[0], { senior_discount: '25.00', pwd_discount: '30.00' });
    return f;
}

function passenger(state, id, category, { status = 'approved', pointer = true, expired = false } = {}) {
    state.users.push({ id, role: 'passenger', email: `fixture${id}@valid.test` });
    state.activations.push({ user_id: id, verification_required: Number(category !== 'regular') });
    const applicationId = category === 'regular' ? null : id + 500;
    state.profiles.push({ user_id: id, declared_category: category, current_application_id: applicationId,
        active_application_id: pointer ? applicationId : null });
    if (applicationId) state.applications.push({
        id: applicationId, user_id: id, category, status,
        valid_from: new Date(Date.now() - 86400000).toISOString(),
        valid_until: new Date(Date.now() + (expired ? -60000 : 86400000)).toISOString()
    });
}

test('staging defaults: reported trip, automatic discounts, saved snapshots and owned histories', async t => {
    const f = await setup(t);
    for (const path of ['/api/map/config', '/api/settings/fares']) {
        assert.equal((await f.request(path, { user: null })).status, 200);
    }
    for (const [user, category] of [[201, 'senior'], [202, 'student'], [203, 'pwd'], [204, 'regular']]) {
        const lostPointer = category === 'senior';
        passenger(f.state, user, category, { pointer: !lostPointer });
        const expected = calculateFare(5.354, f.state.settings[0], category === 'regular' ? 'none' : category);
        const source = category === 'regular' ? 'regular' : 'verified_passenger';
        const start = f.calls.length;
        const result = await f.request(preview, post(user, { ...trip, discount_type: 'none' }));
        assert.equal(result.status, 200, category);
        assert.deepEqual(result.data.fare, expected);
        assert.equal(result.data.discount_source, source);
        assert.equal(f.state.fares.some(row => row.user_id === user), false);
        const saved = await f.request(save, post(user, {
            ...trip, discount_type: 'student', total_fare: 0, distance_km: 0, user_id: 101
        }));
        assert.equal(saved.status, 201);
        assert.equal(saved.data.discount_source, source);
        assert.equal(saved.data.fare_setting_id, result.data.fare_setting_id);
        for (const [field, value] of Object.entries(expected)) assert.equal(saved.data.fare[field], value);
        const recoveries = f.calls.slice(start).filter(call => call.sql.includes('WHERE approved_user_id = ? LIMIT 1'));
        if (lostPointer) {
            assert.deepEqual(recoveries.map(call => call.transaction), [false, false, false, true]);
            assert.ok(recoveries.every(call => call.protocol === 'execute'));
        } else if (category !== 'regular') assert.equal(recoveries.length, 0);
        const routes = await f.request('/api/routes', { user });
        const fares = await f.request(save, { user });
        assert.equal(routes.data.total, 1);
        assert.equal(fares.data.total, 1);
        assert.equal(routes.data.routes[0].id, saved.data.route_id);
        assert.equal(routes.data.routes[0].distance_km, expected.distance_km);
        const detail = await f.request(`${save}/${saved.data.fare_id}`, { user });
        for (const row of [fares.data.fares[0], detail.data.fare]) {
            assert.equal(row.user_id, user);
            assert.equal(row.route_id, saved.data.route_id);
            for (const key of ['discount_type', 'discount_amount', 'subtotal', 'total_fare']) assert.equal(row[key], expected[key]);
        }
    }
    const guest = await f.request(preview, post(null, { ...trip, discount_type: 'pwd' }));
    assert.equal(guest.status, 200);
    assert.equal(guest.data.discount_source, 'guest_estimate');
    assert.equal(guest.data.fare.discount_type, 'pwd');
    assert.equal((await f.request(save, post(null))).status, 401);
    assert.equal(f.state.fares.length, 4);
    assert.equal(f.counts.guards, f.counts.checkouts);
    assert.equal(f.counts.releases, f.counts.checkouts);
    assert.deepEqual(requests.map(({ url }) => url.origin), [
        'https://nominatim.openstreetmap.org', 'https://nominatim.openstreetmap.org', 'https://router.project-osrm.org'
    ]);
    assert.ok(requests.every(({ agent }) => agent?.includes('CS08')));
});

test('required verification: pending, rejected, expired and revoked cannot calculate, save or read history', async t => {
    const f = await setup(t);
    for (const [user, status] of [[301, 'submitted'], [302, 'rejected'], [303, 'expired'], [304, 'revoked']]) {
        const expired = status === 'expired';
        passenger(f.state, user, 'senior', { status: expired ? 'approved' : status, expired, pointer: expired });
        for (const [path, options] of [[preview, post(user)], [save, post(user)], [save, { user }], ['/api/routes', { user }]]) {
            const result = await f.request(path, options);
            assert.equal(result.status, 403, status);
            assert.equal(result.data.code, 'ACCOUNT_VERIFICATION_REQUIRED');
        }
    }
    assert.equal(f.counts.begins, 0);
});

test('provider and approval errors produce request-correlated, sanitized diagnostics and no saves', async t => {
    const f = await setup(t);
    passenger(f.state, 401, 'senior', { pointer: false });
    const logs = [];
    t.mock.method(console, 'error', line => logs.push(JSON.parse(line)));
    for (const [path, body, status, operation, match] of [
        [preview, { ...trip, origin: 'Unavailable geocoder' }, 502, 'fare.geocode'],
        [save, { ...trip, destination: 'Routing timeout' }, 504, 'fare.route'],
        [preview, trip, 500, 'auth.activation', /SELECT r.verification_required/],
        [preview, trip, 500, 'fare.settings', /FROM fare_settings/],
        [preview, trip, 500, 'fare.eligibility', /SELECT p.user_id/],
        [preview, trip, 500, 'eligibility.recovery', /WHERE approved_user_id/]
    ]) {
        if (match) f.fail = { match, error: Object.assign(new Error('private-marker'), { code: 'ER_WRONG_ARGUMENTS', errno: 1210 }) };
        const result = await f.request(path, post(401, body));
        assert.equal(result.status, status);
        const log = logs.at(-1);
        assert.equal(log.request_id, result.headers.get('x-request-id'));
        assert.equal(log.operation, operation);
        if (match) assert.equal(log.code, 'ER_WRONG_ARGUMENTS');
        assert.doesNotMatch(JSON.stringify([log, result.data]), /private-marker|Bearer|valid.test|Pangasinan|SELECT /);
    }
    assert.equal(f.counts.begins, 0);
    assert.equal(f.counts.checkouts, f.counts.releases);
});

test('configured providers take precedence; invalid settings never redirect a trip to public services', async () => {
    const { createNominatimService } = await import('../src/services/nominatimService.js');
    const { createOSRMService } = await import('../src/services/osrmService.js');
    const env = {
        TRIKE_DEPLOYMENT: 'synthetic-staging', NOMINATIM_BASE_URL: 'https://geo.invalid',
        NOMINATIM_USER_AGENT: 'TRIKE-test', OSRM_BASE_URL: 'https://route.invalid', EXTERNAL_API_TIMEOUT_MS: '3000'
    };
    const { nominatim, osrm } = routeProviderConfig(env);
    assert.equal(nominatim.baseUrl, env.NOMINATIM_BASE_URL);
    assert.equal(osrm.baseUrl, env.OSRM_BASE_URL);
    assert.equal(osrm.userAgent, env.NOMINATIM_USER_AGENT);
    assert.equal(nominatim.timeoutMs, 3000);
    const invalid = routeProviderConfig({ ...env, NOMINATIM_BASE_URL: 'bad URL', OSRM_BASE_URL: 'bad URL' });
    const before = requests.length;
    const configError = { statusCode: 503, code: 'INVALID_PROVIDER_CONFIG' };
    await assert.rejects(createNominatimService(invalid.nominatim).searchLocations(trip.origin), configError);
    await assert.rejects(createOSRMService(invalid.osrm).getRoute({ lat: 16, lon: 120 }, { lat: 16.01, lon: 120 }), configError);
    assert.equal(requests.length, before);
});
