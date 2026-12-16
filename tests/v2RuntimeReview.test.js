// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 16, 2026
// Mounted HTTP routes and verifiedRuntimePool; only in-memory fixtures are mutated.
import test from 'node:test';
import assert from 'node:assert/strict';
import { portalHarness, closePortalPool } from './helpers/portalHarness.js';
import { philippineTime } from '../public/js/passenger-data.js';

test.after(closePortalPool);

const applications = '/api/eligibility/applications';
const review = '/api/admin/eligibility/applications';
const revision = id => ({ 'If-Match': `"${id}"` });
const approve = () => ({
    decision: 'approved', valid_from: new Date(Date.now() - 60000).toISOString(),
    valid_until: new Date(Date.now() + 86400000).toISOString()
});

test('reviewer can replace and revoke a recovered approval, with rollback, revision and actor checks', async t => {
    const f = await portalHarness();
    t.after(f.close);
    const registered = await f.request('/api/auth/register', { user: null, method: 'POST', body: f.registration('senior') });
    assert.equal(registered.status, 201);
    const user = registered.data.user.id;
    const first = f.state.applications[0];
    const decision = await f.request(`${review}/${first.id}/decision`, {
        method: 'POST', headers: revision(first.revision), body: approve()
    });
    assert.equal(decision.status, 200);
    f.state.profiles[0].active_application_id = null;
    const created = await f.request(applications, { user, method: 'POST', body: { category: 'senior' } });
    assert.equal(created.status, 201);
    const draft = created.data.application;
    const upload = await f.request(`${applications}/${draft.id}/documents`, {
        user, method: 'POST', raw: f.image, headers: { ...revision(draft.revision),
            'Content-Type': 'image/png', 'X-Document-Name': 'sample.png', 'X-Synthetic-Evidence': 'true', 'X-Document-Type': 'senior_id' }
    });
    assert.equal(upload.status, 201);
    const submit = await f.request(`${applications}/${draft.id}/submit`, {
        user, method: 'POST', headers: revision(upload.data.document.revision)
    });
    assert.equal(submit.status, 200);
    const options = { method: 'POST', headers: revision(submit.data.application.revision), body: approve() };
    const path = `${review}/${draft.id}/decision`;
    f.fail = { match: /UPDATE passenger_eligibility SET active_application_id/, error: new Error('offline failure') };
    assert.equal((await f.request(path, options)).status, 503);
    assert.deepEqual(f.state.applications.map(row => row.status), ['approved', 'submitted']);
    f.fail = null;
    const renewed = await f.request(path, options);
    assert.equal(renewed.status, 200);
    assert.deepEqual(f.state.applications.map(row => row.status), ['superseded', 'approved']);
    f.state.profiles[0].active_application_id = first.id;
    assert.equal((await f.request('/api/eligibility/me', { user })).data.effective.applicationId, draft.id);
    const revoke = `${review}/${draft.id}/revoke`;
    const request = { method: 'POST', headers: revision(renewed.data.application.revision), body: { reason: 'Withdraw the synthetic approval.' } };
    assert.equal((await f.request(revoke, { ...request, user: 104 })).status, 403);
    assert.equal((await f.request(revoke, { ...request, headers: options.headers })).status, 409);
    assert.equal((await f.request(revoke, request)).status, 200);
    assert.equal(f.state.profiles[0].active_application_id, null);
    assert.equal((await f.request('/api/fares', { user })).status, 403);
    assert.equal((await f.request('/api/eligibility/me', { user })).data.effective.status, 'unverified');
    assert.ok(f.calls.some(call => call.transaction && call.sql.includes('approved_user_id = ? LIMIT 1 FOR UPDATE')));
    assert.equal(f.counts.guards, f.counts.checkouts);
    assert.equal(f.counts.releases, f.counts.checkouts);
});

test('draft removal removes the old evidence type from the queue, retains the audit and permits withdrawal', async t => {
    const f = await portalHarness();
    t.after(f.close);
    const user = 101;
    const created = await f.request(applications, { user, method: 'POST', body: { category: 'senior' } });
    const path = `${applications}/${created.data.application.id}`;
    const add = (version, type) => f.request(`${path}/documents`, {
        user, method: 'POST', raw: f.image, headers: { ...revision(version), 'Content-Type': 'image/png',
            'X-Document-Name': 'sample.png', 'X-Synthetic-Evidence': 'true', 'X-Document-Type': type }
    });
    const first = (await add(1, 'senior_id')).data.document;
    const removed = await f.request(`${path}/documents/${first.id}`, { user, method: 'DELETE', headers: revision(first.revision) });
    assert.equal(removed.status, 200);
    assert.equal((await f.request(`/api/eligibility/documents/${first.id}/content`, { user })).status, 404);
    const second = (await add(removed.data.revision, 'birth_certificate')).data.document;
    const submitted = await f.request(`${path}/submit`, { user, method: 'POST', headers: revision(second.revision) });
    const queue = await f.request(`${review}?status=submitted`);
    assert.deepEqual(queue.data.applications[0].document_types, ['birth_certificate']);
    const detail = await f.request(path, { user });
    assert.deepEqual(detail.data.documents.map(doc => doc.document_type), ['birth_certificate']);
    assert.equal(detail.data.events.filter(event => event.event_type === 'document_added').length, 2);
    const withdrawn = await f.request(`${path}/withdraw`, { user, method: 'POST', headers: revision(submitted.data.application.revision) });
    assert.equal(withdrawn.data.application.status, 'withdrawn');
    assert.equal((await f.request(`${review}?status=submitted`)).data.total, 0);
});

test('missing profile cannot activate a verification-required passenger through approval recovery', async t => {
    const f = await portalHarness();
    t.after(f.close);
    const user = 101;
    f.state.activations.push({ user_id: user, verification_required: 1 });
    f.state.applications.push({ id: 1, user_id: user, status: 'approved', category: 'pwd', ...approve() });
    const me = await f.request('/api/eligibility/me', { user });
    assert.equal(me.data.activation.status, 'pending_verification');
    assert.equal(me.data.effective.status, 'unverified');
    assert.equal((await f.request('/api/routes', { user })).status, 403);
    assert.equal((await f.request(`/api/admin/accounts/${user}`)).data.user.activation_status, 'pending_verification');
    assert.equal((await f.request('/api/routes', { user: 102 })).status, 200);
});

test('staging date strings render consistent PHT across overview, fare history and settings', async t => {
    const f = await portalHarness();
    t.after(f.close);
    assert.equal((await f.request('/api/health', { user: null })).status, 200);
    const raw = '2026-12-15 16:05:00';
    const iso = '2026-12-15T16:05:00.000Z';
    f.state.routes.push({ id: 9, user_id: 101, origin_name: 'Origin A', destination_name: 'Destination B', distance_km: 2 });
    f.state.fares.push({ id: 8, route_id: 9, user_id: 101, total_fare: 16, created_at: raw });
    Object.assign(f.state.settings[0], { created_at: raw, updated_at: raw });
    const dashboard = await f.request('/api/admin/dashboard');
    const history = await f.request('/api/fares', { user: 101 });
    const settings = await f.request('/api/settings/fares', { user: null });
    for (const row of [dashboard.data.fareRecords[0], history.data.fares[0], settings.data.settings]) {
        assert.equal(row.created_at, iso);
        assert.match(philippineTime(row.created_at), /Dec 16, 2026.*12:05.*PHT/);
        assert.equal('created_at_epoch' in row, false);
    }
    assert.equal(settings.data.settings.updated_at, iso);
    assert.equal('updated_at_epoch' in settings.data.settings, false);
});
