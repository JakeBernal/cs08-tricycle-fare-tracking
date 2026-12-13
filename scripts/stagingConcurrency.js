// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
import assert from 'node:assert/strict';
import { safeRecoveryReason } from './stagingRecovery.js';

// Both service database interfaces must acquire a currently verified session.
export function verifiedServiceDatabase(pool, policy, verify) {
    const database = {
        async getConnection() {
            const connection = await pool.getConnection();
            try { await verify(connection, policy); return connection; }
            catch (error) { connection.release(); throw error; }
        },
        async execute(sql, params) {
            const connection = await database.getConnection();
            try { return await connection.execute(sql, params); }
            finally { connection.release(); }
        }
    };
    return database;
}

function safeOutcome(outcome) {
    if (outcome.status === 'fulfilled') return 'FULFILLED';
    const error = outcome.reason;
    const code = /^(ER_[A-Z0-9_]{1,80}|ECONNRESET|ETIMEDOUT|ECONNREFUSED)$/.test(error?.code || '') ? error.code : 'UNCLASSIFIED';
    const status = Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode <= 599 ? error.statusCode : 'NONE';
    return 'REJECTED/status=' + status + '/code=' + code + '/' + safeRecoveryReason(error);
}

export async function verifyConcurrentDecisions(service, approval) {
    const outcomes = await Promise.allSettled([service.transition(approval), service.transition(approval)]);
    // A driver/locking failure must never masquerade as the expected stale conflict.
    const successes = outcomes.filter(item => item.status === 'fulfilled');
    const failures = outcomes.filter(item => item.status === 'rejected');
    const diagnostic = ' expected=ONE_SUCCESS_ONE_409 observed=' + outcomes.map(safeOutcome).join(';');
    assert.equal(successes.length, 1, 'CONCURRENCY_SINGLE_SUCCESS' + diagnostic);
    assert.equal(failures[0].reason?.statusCode, 409, 'CONCURRENCY_STALE_CONFLICT' + diagnostic);
}

export function concurrencyDiagnostic(error) {
    const first = String(error?.message || '').split('\n')[0];
    if (['CONCURRENCY_LEGACY_ELIGIBILITY','CONCURRENCY_COMMITTED_STATUS','CONCURRENCY_ACTIVE_APPROVAL','CONCURRENCY_SINGLE_AUDIT'].includes(first)) return ' [' + first + ']';
    return /^CONCURRENCY_(SINGLE_SUCCESS|STALE_CONFLICT) expected=/.test(first) ? ' [' + first + ']' : '';
}
