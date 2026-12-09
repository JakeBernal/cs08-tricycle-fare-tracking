// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 9, 2026
import { createHash } from 'node:crypto';
// Bounded single-process fixed-window limits; forwarded headers are trusted only by Express configuration.
export function createRateLimit({ limit, windowMs, key = req => req.ip, maxKeys = 10000, now = Date.now }) {
    const entries = new Map();
    return (req, res, next) => {
        const time = now();
        for (const [id, entry] of entries) if (entry.until <= time) entries.delete(id);
        const id = String(key(req) || 'unknown');
        let entry = entries.get(id);
        if (!entry && entries.size < maxKeys) { entry = { count: 0, until: time + windowMs }; entries.set(id, entry); }
        if (!entry || entry.count >= limit) {
            res.setHeader('Retry-After', String(Math.max(1, Math.ceil(((entry?.until || time + windowMs) - time) / 1000))));
            return res.status(429).json({ error: 'Too Many Requests', message: 'Too many requests. Please wait before trying again.', statusCode: 429 });
        }
        entry.count++; next();
    };
}
export const loginLimit = createRateLimit({ limit: 30, windowMs: 15 * 60 * 1000 });
export const registrationLimit = createRateLimit({ limit: 5, windowMs: 60 * 60 * 1000 });
export const accountLoginLimit = createRateLimit({ limit: 15, windowMs: 15 * 60 * 1000,
    key: req => createHash('sha256').update(typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : 'invalid').digest('hex') });
export const authGlobalLimit = createRateLimit({ limit: 120, windowMs: 60 * 1000, key: () => 'application' });
export const calculationLimit = createRateLimit({ limit: 20, windowMs: 60 * 1000 });
export function createConcurrencyLimit(maximum = 8) {
    let active = 0;
    return handler => async (req, res, next) => {
        if (active >= maximum) return res.status(503).json({ error: 'Service Unavailable', message: 'Authentication is busy. Try again later.', statusCode: 503 });
        active++;
        // Keep the slot until controller completion, even if the client disconnects.
        try { await handler(req, res, next); }
        finally { active--; }
    };
}
