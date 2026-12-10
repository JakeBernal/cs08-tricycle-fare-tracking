// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import { setTimeout as delay } from 'node:timers/promises';

// Shared by all callers of one service instance; never retries upstream calls.
export function createProviderQueue({ intervalMs = 1100, maxPending = 10,
    cacheMs = 300000, maxCache = 100, now = Date.now, wait = delay } = {}) {
    const cache = new Map();
    const pending = new Map();
    let tail = Promise.resolve();
    let lastStart = -Infinity;
    let blockedUntil = 0;
    return async function schedule(key, request) {
        const hit = cache.get(key);
        if (hit && now() - hit.time < cacheMs) return structuredClone(hit.value);
        cache.delete(key);
        if (pending.has(key)) return structuredClone(await pending.get(key));
        if (pending.size >= maxPending) {
            const error = new Error('Routing service is currently busy.');
            error.statusCode = 503;
            throw error;
        }
        const task = tail.then(async () => {
            if (now() < blockedUntil) {
                const error = new Error('Routing service is currently busy.'); error.statusCode = 503; throw error;
            }
            const remaining = intervalMs - (now() - lastStart);
            if (remaining > 0) await wait(remaining);
            lastStart = now();
            let value;
            try { value = await request(); }
            catch (error) { if (error.cooldownMs) blockedUntil = now() + error.cooldownMs; throw error; }
            if (cache.size >= maxCache) cache.delete(cache.keys().next().value);
            cache.set(key, { time: now(), value: structuredClone(value) });
            return value;
        });
        pending.set(key, task);
        tail = task.catch(() => {});
        try { return structuredClone(await task); }
        finally { pending.delete(key); }
    };
}
