// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
// One lookup for "does this passenger currently hold an approved discount?".
//
// The pointer row (passenger_eligibility.active_application_id) remains the
// primary source. This module only adds a recovery read for inconsistent state,
// such as an approval whose pointer update was lost. It can never widen access:
// eligibility_applications.approved_user_id is a generated column with a unique
// index, so at most one approved application can exist per passenger. Draft,
// submitted, rejected, withdrawn, revoked and superseded rows are excluded by
// that generated column, and effectiveEligibility still rejects expired,
// future-dated, malformed or wrong-category validity windows.
import { effectiveEligibility } from './eligibilityPolicy.js';

export const approvedApplicationSql = `SELECT id, category, status, CAST(valid_from AS CHAR) AS valid_from,
    CAST(valid_until AS CHAR) AS valid_until FROM eligibility_applications
    WHERE approved_user_id = ? LIMIT 1`;

export async function approvedEligibility(database, userId, now) {
    try {
        const [[row]] = await database.execute(approvedApplicationSql, [userId]);
        return effectiveEligibility(row, now);
    } catch (error) {
        // Both activation and fare eligibility can reach this read.
        if (Object.isExtensible(error)) error.runtimeOperation = 'eligibility.recovery';
        throw error;
    }
}

// Resolve the pointer first so the authoritative reason (expired, not yet valid,
// unverified) is preserved. A recovery read is attempted only when the pointer
// does not currently grant the discount, and it is used only when it grants it.
// `recover` is false where an existing contract says a missing eligibility
// profile grants nothing at all, so recovery can never create eligibility.
export async function eligibilityWithRecovery(database, userId, application, now, { recover = true } = {}) {
    const effective = effectiveEligibility(application, now);
    if (effective.status === 'approved' || !recover) return effective;
    const recovered = await approvedEligibility(database, userId, now);
    if (recovered.status === 'approved') return recovered;
    // Without a pointer there is no application to explain the refusal. Report
    // the real approved application's reason (expired, not yet valid) instead.
    return effective.applicationId == null && recovered.applicationId != null ? recovered : effective;
}
