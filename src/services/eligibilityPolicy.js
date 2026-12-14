// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Shared validity rules for activation, review and automatic fare discounts.
export class EligibilityError extends Error {
    constructor(message, statusCode = 400) { super(message); this.statusCode = statusCode; }
}
export const categories = Object.freeze(['regular', 'student', 'senior', 'pwd']);
export const states = Object.freeze(['draft', 'submitted', 'approved', 'rejected', 'withdrawn', 'revoked', 'superseded']);
const transitions = { draft: ['submitted', 'withdrawn'], submitted: ['approved', 'rejected', 'withdrawn'], approved: ['revoked', 'superseded'] };
export function requireTransition(from, to) {
    if (!transitions[from]?.includes(to)) throw new EligibilityError('Application transition is not allowed.', 409);
}
export function requireId(value) {
    if (!Number.isSafeInteger(value) || value < 1 || value > 4294967295) throw new EligibilityError('Invalid eligibility identifier.');
    return value;
}
export function instant(value) {
    if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : NaN;
    if (typeof value !== 'string') return NaN;
    // DATETIME values selected as CHAR are interpreted explicitly as UTC.
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?$/.test(value) ? value.replace(' ', 'T') + 'Z' : value;
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/.test(normalized)) return NaN;
    const ms = Date.parse(normalized);
    // Reject calendar rollovers (e.g. February 30).
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 19) === normalized.slice(0, 19) ? ms : NaN;
}
export const sqlDate = value => new Date(value).toISOString().replace('T', ' ').slice(0, 23);
export function decisionReason(value, required = false) {
    if (value == null && !required) return null;
    if (typeof value !== 'string' || !value.trim() || value.trim().length > 500 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) throw new EligibilityError('A reason of 1 to 500 characters is required.');
    if (required && value.trim().length < 10) throw new EligibilityError('Explain the rejection or revocation using 10 to 500 characters.');
    return value.trim();
}
export function effectiveEligibility(application, now = Date.now()) {
    if (!application || application.status !== 'approved' || !['student', 'senior', 'pwd'].includes(application.category)) return { category: 'regular', status: 'unverified', applicationId: null };
    const start = instant(application.valid_from), end = instant(application.valid_until);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return { category: 'regular', status: 'unverified', applicationId: null };
    if (now >= end) return { category: 'regular', status: 'expired', applicationId: application.id };
    if (now < start) return { category: 'regular', status: 'not_yet_valid', applicationId: application.id };
    return { category: application.category, status: 'approved', applicationId: application.id };
}
export function approvalDates(application, documents, { validFrom, validUntil }, now) {
    const start = instant(validFrom), end = instant(validUntil);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > now || end <= now || end <= start) throw new EligibilityError('Explicit current validity dates are required.');
    if (!documents.length || documents.some(document => document.validation_status !== 'ready' || document.purged_at)) throw new EligibilityError('Validated evidence is required.', 409);
    if (documents.some(document => document.expires_at != null && (!Number.isFinite(instant(document.expires_at)) || end > instant(document.expires_at)))) throw new EligibilityError('Approval exceeds evidence validity.');
    if (application.category === 'student' && (!Number.isFinite(instant(application.enrollment_ends_at)) || end > instant(application.enrollment_ends_at))) throw new EligibilityError('Student approval requires a confirmed enrollment end date.');
    return { validFrom: sqlDate(start), validUntil: sqlDate(end) };
}
