// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
// Review-form rules and markup contracts; no browser and no database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { decisionValidation } from '../public/js/admin-eligibility.js';
import { activationSummary } from '../public/js/eligibility-ui.js';

const now = Date.parse('2026-12-16T00:00:00Z');
const valid = { decision: 'approved', checked: 4, total: 4, validFrom: '2026-12-15T08:00', validUntil: '2027-12-15T08:00', now };

test('approval needs every checklist item, both PHT dates and a forward window', () => {
    assert.equal(decisionValidation(valid), '');
    assert.match(decisionValidation({ ...valid, checked: 3 }), /remaining checklist item/);
    assert.match(decisionValidation({ ...valid, checked: 0 }), /remaining 4 checklist items/);
    assert.match(decisionValidation({ ...valid, validUntil: '' }), /valid-from and valid-until/);
    assert.match(decisionValidation({ ...valid, validUntil: '2026-12-14T08:00' }), /must be after the valid-from/);
    assert.match(decisionValidation({ ...valid, validUntil: '2026-12-16T08:00' }), /in the future/);
    assert.match(decisionValidation({ ...valid, validFrom: '2026-12-20T08:00', validUntil: '2027-12-20T08:00' }), /current time or earlier/);
    assert.match(decisionValidation({ ...valid, validFrom: '2026-02-30T08:00' }), /valid date and time/);
    assert.match(decisionValidation({ ...valid, validFrom: '' }), /valid-from and valid-until/);
});

test('rejection and revocation keep the ten-character reason rule', () => {
    assert.match(decisionValidation({ decision: 'rejected', reason: 'short', now }), /at least 10 characters/);
    assert.match(decisionValidation({ decision: 'revoked', reason: '   ', now }), /at least 10 characters/);
    assert.equal(decisionValidation({ decision: 'rejected', reason: 'Evidence is unreadable.', now }), '');
    assert.equal(decisionValidation({ decision: 'revoked', reason: 'Approval replaced by renewal.', now }), '');
});

test('account access wording names the exact reason behind limited access', () => {
    assert.match(activationSummary({ status: 'active', reason: null }), /^Active/);
    assert.match(activationSummary({ status: 'pending_verification', reason: 'expired' }), /validity has ended/);
    assert.match(activationSummary({ status: 'pending_verification', reason: 'not_yet_valid' }), /starts in the future/);
    assert.match(activationSummary({ status: 'pending_verification', reason: 'unverified' }), /no current approval/);
    assert.equal(activationSummary({ status: 'pending_verification', reason: null }), 'Pending verification — limited access.');
});

test('verification markup exposes static navigation, feedback and labelled validity fields', async () => {
    const html = await readFile(new URL('../public/admin.html', import.meta.url), 'utf8');
    for (const marker of ['data-admin-section="verification"', 'id="review-access"', 'id="review-count-note"', 'id="review-result"', 'id="review-form-error"', 'id="review-submit"', 'id="review-detail-close"', 'id="review-valid-until-help"'])
        assert.ok(html.includes(marker), marker);
    assert.match(html, /Verified valid until, exclusive \(PHT\)/);
    const source = await readFile(new URL('../public/js/admin-eligibility.js', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /insertBefore|innerHTML/);
    assert.match(source, /designated eligibility reviewer/);
});
