// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Offline service/authorization tests; no database or identity documents.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { eligibilityDatabase } from './helpers/eligibilityDatabase.js';
import { createEligibilityService } from '../src/services/eligibilityService.js';
import { effectiveEligibility, requireTransition, instant, approvalDates } from '../src/services/eligibilityPolicy.js';
import { requireReviewer, createReviewerMiddleware } from '../src/middleware/eligibilityAccess.js';
process.env.NODE_ENV = 'test';
const clock = Date.parse('2026-12-13T00:00:00Z');
const end = '2027-01-15T00:00:00Z', enrollment = '2027-02-01T00:00:00Z';
const payload = Buffer.from('synthetic normalized-image placeholder for service tests only');
function fixture(overrides = {}) {
    const database = eligibilityDatabase(), objects = new Map(); let sequence = 0;
    const storage = { limits: { maxBytes: 1000, maxWidth: 100, maxHeight: 100, maxPixels: 10000, maxFiles: 2 }, reads: 0, removals: 0,
        async put() { const key = String(++sequence).padStart(64, '0'); objects.set(key, payload); return { key, mimeType: 'image/png', byteSize: payload.length, width: 8, height: 8, sha256: createHash('sha256').update(payload).digest('hex') }; },
        async read(key) { this.reads++; return objects.get(key); }, async remove(key) { this.removals++; objects.delete(key); },
        async cleanup(options) { this.cleanupOptions = options; return 0; } };
    const service = createEligibilityService({ database, storage, environment: 'test', syntheticOnly: true, now: () => clock, ...overrides });
    return { database, storage, service, objects };
}
async function draft(f, actorId = 1) { return f.service.createApplication({ actorId, category: 'student', enrollmentEndsAt: enrollment }); }
async function withDocument(f, actorId = 1) {
    const app = await draft(f, actorId);
    const doc = await f.service.addDocument({ actorId, applicationId: app.id, expectedRevision: app.revision, synthetic: true });
    return { ...app, revision: doc.revision, documentId: doc.id };
}
async function submitted(f, actorId = 1) {
    const app = await withDocument(f, actorId);
    return { ...app, ...await f.service.transition({ actorId, applicationId: app.id, expectedRevision: app.revision, to: 'submitted' }) };
}
const decide = (f, app, to, extra = {}) => f.service.transition({ actorId: 3, applicationId: app.id, expectedRevision: app.revision, to, reason: ['rejected', 'revoked'].includes(to) ? 'Synthetic review reason' : undefined,
    validFrom: '2026-12-13T00:00:00Z', validUntil: end, ...extra });
test('Legacy accounts have no inferred eligibility or automatic migration writes', async () => {
    const f = fixture(), before = structuredClone(f.database.state);
    assert.deepEqual(await f.service.getEligibility(1), { category: 'regular', status: 'unverified', applicationId: null });
    assert.deepEqual(f.database.state, before); assert.equal(f.database.state.profiles.length, 0);
    assert.equal(f.database.state.fares[0].discount_type, 'student');
});
test('Expiry is derived at the exact boundary and never mutates decision history', () => {
    const app = { id: 1, category: 'student', status: 'approved', valid_from: '2026-12-13 00:00:00.000', valid_until: end };
    assert.equal(effectiveEligibility(app, clock).category, 'student');
    assert.equal(effectiveEligibility(app, Date.parse(end)).status, 'expired');
    assert.equal(effectiveEligibility(app, clock - 1).status, 'not_yet_valid');
    for (const status of ['draft','submitted','rejected','withdrawn','revoked','superseded']) assert.equal(effectiveEligibility({ ...app, status }, clock).category, 'regular');
    assert.equal(app.status, 'approved'); assert.ok(Number.isNaN(instant('2026-02-30T00:00:00Z'))); assert.ok(Number.isNaN(instant('2026-12-13')));
});
test('Only valid lifecycle transitions are accepted; expired is not a mutable application state', () => {
    for (const [from, to] of [['draft','submitted'],['draft','withdrawn'],['submitted','approved'],['submitted','rejected'],['submitted','withdrawn'],['approved','revoked'],['approved','superseded']]) requireTransition(from, to);
    for (const [from, to] of [['rejected','draft'],['approved','submitted'],['draft','approved'],['approved','expired']]) assert.throws(() => requireTransition(from, to));
});
test('Draft, evidence, submission and approval are transactionally audited', async () => {
    const f = fixture(), app = await submitted(f); await decide(f, app, 'approved');
    assert.equal((await f.service.getEligibility(1)).category, 'student');
    assert.deepEqual(f.database.state.events.map(event => event.event_type), ['created','document_added','submitted','approved']);
    assert.equal(f.database.state.profiles[0].active_application_id, app.id);
    assert.ok(!JSON.stringify(f.database.state.events).includes(payload.toString()));
});
test('One open application, stale revisions and cross-account modifications are rejected', async () => {
    const f = fixture(), app = await draft(f);
    await assert.rejects(draft(f), /open application/);
    await assert.rejects(f.service.addDocument({ actorId: 2, applicationId: app.id, expectedRevision: 1 }), /not found/);
    await assert.rejects(f.service.addDocument({ actorId: 1, applicationId: app.id, expectedRevision: 9 }), /changed/);
    assert.equal(f.objects.size, 0); assert.equal(f.database.state.events.length, 1);
});
test('File count is checked under the application lock before storage is called', async () => {
    const f = fixture(), app = await withDocument(f);
    const second = await f.service.addDocument({ actorId: 1, applicationId: app.id, expectedRevision: app.revision });
    await assert.rejects(f.service.addDocument({ actorId: 1, applicationId: app.id, expectedRevision: second.revision }), /limit/);
    assert.equal(f.objects.size, 2); assert.equal(f.database.state.documents.length, 2);
});
test('Submission requires current validated evidence; submitted evidence is immutable', async () => {
    const f = fixture(), app = await draft(f);
    await assert.rejects(f.service.transition({ actorId: 1, applicationId: app.id, expectedRevision: 1, to: 'submitted' }), /evidence/);
    const ready = await f.service.addDocument({ actorId: 1, applicationId: app.id, expectedRevision: 1 });
    const result = await f.service.transition({ actorId: 1, applicationId: app.id, expectedRevision: ready.revision, to: 'submitted' });
    await assert.rejects(f.service.addDocument({ actorId: 1, applicationId: app.id, expectedRevision: result.revision }), /draft/);
});
test('Rejected applications are retained and resubmission creates a linked new attempt', async () => {
    const f = fixture(), app = await submitted(f); await decide(f, app, 'rejected');
    const next = await draft(f); assert.notEqual(next.id, app.id);
    const rows = f.database.state.applications; assert.equal(rows[0].status, 'rejected'); assert.equal(rows[1].previous_application_id, app.id); assert.equal(rows[1].attempt_number, 2);
    assert.equal(rows[0].decision_reason, 'Synthetic review reason');
});
test('Pending or rejected renewal preserves the prior valid approval', async () => {
    const f = fixture(), first = await submitted(f); await decide(f, first, 'approved');
    const renewal = await submitted(f);
    assert.equal((await f.service.getEligibility(1)).applicationId, first.id);
    await decide(f, renewal, 'rejected');
    assert.equal((await f.service.getEligibility(1)).applicationId, first.id); assert.equal(f.database.state.applications[0].status, 'approved');
});
test('Replacement approval supersedes the old approval atomically; revocation clears active access', async () => {
    const f = fixture(), first = await submitted(f); await decide(f, first, 'approved');
    const replacement = await submitted(f), approved = await decide(f, replacement, 'approved');
    assert.equal(f.database.state.applications.filter(app => app.status === 'approved').length, 1);
    assert.equal(f.database.state.applications[0].status, 'superseded'); assert.equal((await f.service.getEligibility(1)).applicationId, replacement.id);
    await decide(f, approved, 'revoked'); assert.equal((await f.service.getEligibility(1)).category, 'regular');
    assert.ok(f.database.state.events.some(event => event.event_type === 'superseded'));
});
test('Withdrawal preserves the application and permits a later application', async () => {
    const f = fixture(), app = await draft(f);
    await f.service.transition({ actorId: 1, applicationId: app.id, expectedRevision: 1, to: 'withdrawn' });
    assert.equal(f.database.state.applications[0].status, 'withdrawn'); assert.equal((await draft(f)).id, 2);
});
test('Reviewer access reloads current DB role and designation; demo admins get no implicit access', async () => {
    const f = fixture(), app = await submitted(f);
    for (const actorId of [1, 2, 4]) await assert.rejects(decide(f, app, 'approved', { actorId }), /review|access/i);
    await requireReviewer(f.database, 3, 1);
    f.database.state.reviewers[0].revoked_at = '2026-12-13'; await assert.rejects(decide(f, app, 'approved'), /reviewer/);
    f.database.state.reviewers[0].revoked_at = null; f.database.state.users[2].role = 'passenger'; await assert.rejects(requireReviewer(f.database, 3, 1), /reviewer/);
    await assert.rejects(requireReviewer(f.database, 3, 3), /Self-review/);
});
test('Reviewer middleware never trusts a browser/token admin role', async () => {
    const f = fixture(), middleware = createReviewerMiddleware(f.database); let result;
    await middleware({ user: { id: 4, role: 'admin' } }, {}, error => { result = error; }); assert.equal(result.statusCode, 403);
    await middleware({}, {}, error => { result = error; }); assert.equal(result.statusCode, 401);
});
test('Document reads enforce owner/designated-reviewer access and audit before releasing bytes', async () => {
    const f = fixture(), app = await withDocument(f);
    for (const actorId of [2,4]) await assert.rejects(f.service.readDocument({ actorId, documentId: app.documentId }));
    assert.equal(f.storage.reads, 0);
    assert.deepEqual((await f.service.readDocument({ actorId: 1, documentId: app.documentId })).bytes, payload);
    await f.service.readDocument({ actorId: 3, documentId: app.documentId });
    assert.equal(f.database.state.events.filter(event => event.event_type === 'document_read').length, 2);
    f.database.failEvent = true;
    await assert.rejects(f.service.readDocument({ actorId: 1, documentId: app.documentId }), /audit/); assert.equal(f.storage.reads, 2);
});
test('Purged or altered document content cannot be returned', async () => {
    const f = fixture(), app = await withDocument(f), document = f.database.state.documents[0];
    f.objects.set(document.storage_key, Buffer.from('altered'));
    await assert.rejects(f.service.readDocument({ actorId: 1, documentId: app.documentId }), /integrity/);
    document.purged_at = '2026-12-13'; await assert.rejects(f.service.readDocument({ actorId: 1, documentId: app.documentId }), /not found/);
});
test('Document removal committed while a read waits is rechecked before audit or bytes',async()=>{
    const f=fixture(),app=await withDocument(f),execute=f.database.execute;
    f.database.execute=async(sql,args)=>{
        const result=await execute(sql,args);
        if(sql.startsWith('SELECT id, role FROM users WHERE id IN')) f.database.state.documents[0].purged_at='2026-12-13';
        return result;
    };
    await assert.rejects(f.service.readDocument({actorId:1,documentId:app.documentId}),/not found/);
    assert.equal(f.storage.reads,0);assert.equal(f.database.state.events.some(event=>event.event_type==='document_read'),false);
});
test('Approval requires explicit dates, enrollment bounds and mandatory rejection/revocation reasons', async () => {
    const f = fixture(), app = await submitted(f);
    for (const change of [{ validUntil: null }, { validFrom: '2028-01-01T00:00:00Z' }, { validUntil: '2028-01-01T00:00:00Z' }]) await assert.rejects(decide(f, app, 'approved', change));
    assert.throws(() => f.service.transition({ actorId: 3, applicationId: app.id, expectedRevision: app.revision, to: 'rejected' }), /reason/);
    assert.throws(() => approvalDates({ category: 'pwd' }, [{ validation_status: 'ready', expires_at: '2027-01-01T00:00:00Z' }], { validFrom: '2026-12-13T00:00:00Z', validUntil: end }, clock), /evidence validity/);
    assert.throws(() => approvalDates({ category: 'student' }, [{ validation_status: 'ready' }], { validFrom: '2026-12-13T00:00:00Z', validUntil: end }, clock), /enrollment/);
});
test('Audit failure rolls back approval and supersession together', async () => {
    const f = fixture(), first = await submitted(f); await decide(f, first, 'approved');
    const renewal = await submitted(f), before = structuredClone(f.database.state);
    f.database.failEvent = true; await assert.rejects(decide(f, renewal, 'approved'));
    assert.deepEqual(f.database.state, before);
});
test('Failed metadata write cleans new object; ambiguous commit retains it for reconciliation', async () => {
    const f = fixture(), app = await draft(f); f.database.failEvent = true;
    await assert.rejects(f.service.addDocument({ actorId: 1, applicationId: app.id, expectedRevision: 1 }));
    assert.equal(f.objects.size, 0); assert.equal(f.database.state.documents.length, 0);
    f.database.failEvent = false; f.database.failCommit = true;
    await assert.rejects(f.service.addDocument({ actorId: 1, applicationId: app.id, expectedRevision: 1 }), /commit/);
    assert.equal(f.objects.size, 1); assert.equal(f.database.state.documents.length, 1);
});
test('Cleanup uses complete DB references under the same storage lock; lock denial does no work', async () => {
    const f = fixture(); await withDocument(f); await f.service.cleanupStorage({ olderThanMs: 60000 });
    assert.deepEqual([...f.storage.cleanupOptions.referencedKeys], f.database.state.documents.map(doc => doc.storage_key));
    assert.equal(f.database.locks, f.database.releases);
    f.database.lock = 0; await assert.rejects(f.service.cleanupStorage({ olderThanMs: 60000 }), /busy/);
});
test('Verification service never mutates historical fares/settings or integrates fare calculation', async () => {
    const f = fixture(), before = structuredClone({ fares: f.database.state.fares, settings: f.database.state.settings });
    const app = await submitted(f); await decide(f, app, 'approved');
    assert.deepEqual({ fares: f.database.state.fares, settings: f.database.state.settings }, before);
    assert.ok(!f.database.queries.some(sql => /^(UPDATE|INSERT INTO|DELETE FROM) (fare_calculations|fare_settings|route_history|users)\b/.test(sql)));
    const source = await readFile(new URL('../src/services/eligibilityService.js', import.meta.url), 'utf8'); assert.doesNotMatch(source, /calculateFare|fare_calculations|fare_settings/);
});
test('Mutation service fails closed by default and in production', async () => {
    const f = fixture({ environment: 'production' }); await assert.rejects(draft(f), /disabled/); assert.equal(f.database.queries.length, 0);
    const disabled = fixture({ syntheticOnly: false }); await assert.rejects(draft(disabled), /disabled/);
});
