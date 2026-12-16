// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
// Lost-pointer recovery must never widen access: revoked, replaced, expired and
// future-dated approvals stay limited and never grant a fare discount.
import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { blobDatabase } from './helpers/blobDatabase.js';
import { passengerActivation } from '../src/services/passengerActivation.js';
import { fareEligibility } from '../src/services/fareEligibility.js';
import { createEligibilityService } from '../src/services/eligibilityService.js';
import { createDatabasePrivateStore } from '../src/services/databaseDocumentStorage.js';

const user = { id: 1, role: 'passenger' };
const reviewer = 3;

function setup() {
    const database = blobDatabase();
    database.state.activations.push({ user_id: 1, verification_required: 1 });
    const service = createEligibilityService({ database, storage: createDatabasePrivateStore(), environment: 'test', syntheticOnly: true });
    return { database, service };
}

async function approved(database, service, category, { validFrom = new Date(Date.now() - 60000), validUntil = new Date(Date.now() + 86400000) } = {}) {
    const bytes = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#50356d' } }).png().toBuffer();
    const app = await service.createApplication({ actorId: 1, category });
    const doc = await service.addDocument({ actorId: 1, applicationId: app.id, expectedRevision: app.revision, bytes, filename: 'synthetic.png', mimeType: 'image/png', synthetic: true });
    const submitted = await service.transition({ actorId: 1, applicationId: app.id, expectedRevision: doc.revision, to: 'submitted' });
    return service.transition({ actorId: reviewer, applicationId: app.id, expectedRevision: submitted.revision, to: 'approved', validFrom: validFrom.toISOString(), validUntil: validUntil.toISOString() });
}

test('a lost active pointer is recovered from the single approved application', async () => {
    const { database, service } = setup();
    await approved(database, service, 'senior');
    assert.equal((await passengerActivation(database, user)).status, 'active');
    // Emulate an approval whose passenger_eligibility pointer update was lost.
    database.state.profiles[0].active_application_id = null;
    assert.equal((await passengerActivation(database, user)).status, 'active');
    assert.equal((await service.getEligibility(1)).status, 'approved');
    assert.equal((await fareEligibility(database, user, { enabled: true })).discountType, 'senior');
});

test('recovery refuses expired, future-dated, revoked and replaced approvals', async () => {
    const { database, service } = setup();
    await approved(database, service, 'pwd');
    database.state.profiles[0].active_application_id = null;
    const dayAfter = Date.now() + 3 * 86400000;

    assert.deepEqual(
        await passengerActivation(database, user, { now: dayAfter }),
        { status: 'pending_verification', verification_required: true, reason: 'expired' }
    );
    assert.equal((await service.getEligibility(1)).status, 'approved');
    await assert.rejects(fareEligibility(database, user, { enabled: true, now: () => dayAfter }), error => error.code === 'ACCOUNT_VERIFICATION_REQUIRED');

    const future = new Date(Date.now() + 2 * 86400000);
    database.state.applications[0].valid_from = future.toISOString().replace('T', ' ').slice(0, 23);
    database.state.applications[0].valid_until = new Date(Date.now() + 30 * 86400000).toISOString().replace('T', ' ').slice(0, 23);
    assert.equal((await passengerActivation(database, user)).reason, 'not_yet_valid');
    await assert.rejects(fareEligibility(database, user, { enabled: true }), error => error.code === 'ACCOUNT_VERIFICATION_REQUIRED');
});

test('a superseded pointer recovers to the replacement approval but a revocation removes access', async () => {
    const { database, service } = setup();
    const first = await approved(database, service, 'senior');
    const second = await approved(database, service, 'senior');
    assert.equal(database.state.applications[0].status, 'superseded');
    // A stale pointer to the replaced approval must resolve to the live one.
    database.state.profiles[0].active_application_id = first.id;
    assert.equal((await passengerActivation(database, user)).status, 'active');
    assert.equal((await service.getEligibility(1)).status, 'approved');
    await service.transition({ actorId: reviewer, applicationId: second.id, expectedRevision: second.revision, to: 'revoked', reason: 'Synthetic revocation of the recovered approval.' });
    assert.equal(database.state.profiles[0].active_application_id, null);
    assert.equal((await passengerActivation(database, user)).status, 'pending_verification');
    assert.equal((await service.getEligibility(1)).status, 'unverified');
});

test('recovery never creates eligibility where the profile row is missing or the category is unsupported', async () => {
    const { database, service } = setup();
    await approved(database, service, 'senior');
    database.state.profiles = [];
    // Existing contract: no eligibility profile row means no eligibility at all.
    assert.equal((await passengerActivation(database, user)).status, 'pending_verification');
    assert.equal((await service.getEligibility(1)).status, 'unverified');
    await assert.rejects(fareEligibility(database, user, { enabled: true }), error => error.code === 'ACCOUNT_VERIFICATION_REQUIRED');
    database.state.profiles = [{ user_id: 1, declared_category: 'student', current_application_id: 1, active_application_id: null, revision: 1 }];
    database.state.applications[0].category = 'regular';
    assert.equal((await passengerActivation(database, user)).status, 'pending_verification');
});

test('an approval whose account pointer cannot be written fails loudly and rolls back', async () => {
    const { database, service } = setup();
    const bytes = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#50356d' } }).png().toBuffer();
    const app = await service.createApplication({ actorId: 1, category: 'pwd' });
    const doc = await service.addDocument({ actorId: 1, applicationId: app.id, expectedRevision: app.revision, bytes, filename: 'synthetic.png', mimeType: 'image/png', synthetic: true });
    const submitted = await service.transition({ actorId: 1, applicationId: app.id, expectedRevision: doc.revision, to: 'submitted' });
    const base = database.execute;
    database.execute = async (sql, values = []) => sql.startsWith('UPDATE passenger_eligibility SET active_application_id') ? [{ affectedRows: 0 }] : base(sql, values);
    try {
        await assert.rejects(
            service.transition({ actorId: reviewer, applicationId: app.id, expectedRevision: submitted.revision, to: 'approved', validFrom: new Date(Date.now() - 60000).toISOString(), validUntil: new Date(Date.now() + 86400000).toISOString() }),
            error => error.statusCode === 503
        );
        assert.equal(database.state.applications[0].status, 'submitted');
        assert.equal(database.state.profiles[0].active_application_id, null);
    } finally {
        database.execute = base;
    }
});
