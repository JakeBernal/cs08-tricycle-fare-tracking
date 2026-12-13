// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Not mounted in Batch 2. Services repeat authorization inside transactions.
import { EligibilityError, requireId } from '../services/eligibilityPolicy.js';
export async function requireReviewer(database, actorId, ownerId, { lock = false } = {}) {
    requireId(actorId);
    if (ownerId != null && actorId === ownerId) throw new EligibilityError('Self-review is not allowed.', 403);
    const [rows] = await database.execute(`SELECT u.id FROM users u JOIN eligibility_reviewers r ON r.user_id = u.id
        WHERE u.id = ? AND u.role = 'admin' AND r.revoked_at IS NULL${lock ? ' FOR UPDATE' : ''}`, [actorId]);
    if (rows.length !== 1) throw new EligibilityError('Designated reviewer access is required.', 403);
    return rows[0];
}
export function createReviewerMiddleware(database) {
    return async (req, res, next) => {
        try {
            if (!req.user) throw new EligibilityError('Authentication is required.', 401);
            await requireReviewer(database, req.user.id);
            next();
        } catch (error) { next(error); }
    };
}
