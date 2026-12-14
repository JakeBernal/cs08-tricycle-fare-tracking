// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 9, 2026
import { createHash } from 'node:crypto';
export function protectFareSave(handler, { now = Date.now, ttlMs = 600000, maxEntries = 1000 } = {}) {
    const attempts = new Map();
    return async (req, res, next) => {
        const header = req.get('Idempotency-Key');
        if (header && !/^[A-Za-z0-9_-]{16,128}$/.test(header)) return res.status(400).json({ error: 'Bad Request', message: 'Invalid Idempotency-Key.', statusCode: 400 });
        const body = req.body || {};
        const normalized = [body.origin, body.destination].map(value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').toLowerCase() : null);
        // Client categories no longer affect a saved fare. Changing them must
        // not bypass duplicate protection for the same authenticated trip.
        const fingerprint = createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
        // Content guard also catches accidental retries with a newly generated key.
        const key = req.user.id + ':' + fingerprint;
        for (const [id, entry] of attempts) if (!entry.active && entry.until <= now()) attempts.delete(id);
        if (attempts.has(key)) return res.status(409).json({ error: 'Conflict', message: 'This fare save was already submitted. Check saved history before submitting it again.', statusCode: 409 });
        if (header && [...attempts.values()].some(entry => entry.user === req.user.id && entry.header === header)) return res.status(409).json({ error: 'Conflict', message: 'This Idempotency-Key was already used. Check saved history.', statusCode: 409 });
        if (attempts.size >= maxEntries) return res.status(503).json({ error: 'Service Unavailable', message: 'Saving is busy. Try again later.', statusCode: 503 });
        const entry = { active: true, user: req.user.id, header, until: Infinity };
        attempts.set(key, entry);
        let failure;
        try { await handler(req, res, error => { failure = error; }); }
        catch (error) { failure = error; }
        finally {
            entry.active = false; entry.until = now() + ttlMs;
            const status = failure?.statusCode || failure?.status || res.statusCode;
            // Known rejected inputs never wrote a fare; uncertain failures remain blocked.
            if (status >= 400 && status < 500) attempts.delete(key);
        }
        if (failure) next(failure);
    };
}
