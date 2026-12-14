// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
import { effectiveEligibility, EligibilityError } from './eligibilityPolicy.js';

// Lock the same account row as reviewer decisions before reading approval during
// a save. Recheck after slow route requests so revocation cannot race a save.
export async function fareEligibility(database, user, { enabled, lock = false, now = Date.now } = {}) {
    if (!user) return { discountType: 'none', source: 'guest_estimate' };
    if (lock) {
        const [[account]] = await database.execute('SELECT id, role FROM users WHERE id IN (?) ORDER BY id FOR UPDATE', [user.id]);
        if (!account || account.role !== user.role) throw new EligibilityError('Your account changed. Please log in again.', 401);
    }
    if (!enabled || user.role !== 'passenger') return { discountType: 'none', source: 'regular' };
    const [[row]] = await database.execute(`SELECT p.user_id, r.verification_required, a.id, a.category, a.status,
        CAST(a.valid_from AS CHAR) AS valid_from, CAST(a.valid_until AS CHAR) AS valid_until
        FROM users u LEFT JOIN passenger_eligibility p ON p.user_id = u.id
        LEFT JOIN passenger_account_activation r ON r.user_id = u.id
        LEFT JOIN eligibility_applications a ON a.id = p.active_application_id AND a.user_id = u.id
        WHERE u.id = ?${lock ? ' FOR UPDATE' : ''}`, [user.id]);
    const effective = effectiveEligibility(row, typeof now === 'function' ? now() : now);
    if (Number(row?.verification_required) === 1 && effective.status !== 'approved') {
        const error = new EligibilityError('Your category requires approval. Open Passenger Verification in your dashboard to check your application.', 403);
        error.code = 'ACCOUNT_VERIFICATION_REQUIRED';
        throw error;
    }
    return { discountType: effective.status === 'approved' ? effective.category : 'none',
        source: effective.status === 'approved' ? 'verified_passenger' : 'regular' };
}
