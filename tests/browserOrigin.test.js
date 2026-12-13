// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 10, 2026
// Description: Offline browser-origin policy and application integration tests.

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { corsAllowedOrigins } from '../src/config/security.js';
import { createBrowserOriginPolicy } from '../src/middleware/browserOrigin.js';

const trusted = 'https://review.example.test';
// This worker never loads .env, contacts providers or accesses a real database.
Object.assign(process.env, {
    NODE_ENV: 'test', DB_HOST: '127.0.0.1', DB_PORT: '3306',
    DB_USER: 'offline_only', DB_PASSWORD: 'offline_only', DB_NAME: 'offline_only',
    JWT_SECRET: 'offline-browser-origin-test-key-'.repeat(3), JWT_EXPIRES_IN: '24h',
    CORS_ALLOWED_ORIGINS: trusted
});
const { default: pool } = await import('../src/db/pool.js');
pool.query = pool.execute = pool.getConnection = async () => assert.fail('Unexpected database access');
const { default: app } = await import('../src/app.js');
test.after(() => pool.end());

async function serve(t, application) {
    const server = application.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    return 'http://127.0.0.1:' + server.address().port;
}

test('Origin configuration defaults closed and accepts only exact HTTP(S) origins', () => {
    assert.deepEqual(corsAllowedOrigins({}), []);
    assert.deepEqual(corsAllowedOrigins({ CORS_ALLOWED_ORIGINS: '' }), []);
    assert.deepEqual(corsAllowedOrigins({ CORS_ALLOWED_ORIGINS: ` ${trusted},http://localhost:3003,${trusted} ` }), [trusted, 'http://localhost:3003']);
    for (const value of ['*', 'null', 'file:///tmp', 'https://*.example.test', trusted + '/',
        trusted + '/path', trusted + '?q=1', trusted + '#fragment', 'https://user:pass@example.test',
        'https://EXAMPLE.test', trusted + ',', ' ', 42]) {
        assert.throws(() => createBrowserOriginPolicy({ CORS_ALLOWED_ORIGINS: value }), /CORS_ALLOWED_ORIGINS/);
    }
});

test('Default policy preserves no-Origin and same-origin requests without granting cross-origin reads', async t => {
    const isolated = express();
    isolated.use(createBrowserOriginPolicy({}));
    isolated.get('/api/probe', (req, res) => res.json({ ok: true }));
    const base = await serve(t, isolated);
    for (const origin of [undefined, base, trusted, 'null']) {
        const res = await fetch(base + '/api/probe', { headers: origin ? { Origin: origin } : {} });
        assert.equal(res.status, 200);
        assert.deepEqual(await res.json(), { ok: true });
        assert.equal(res.headers.get('access-control-allow-origin'), null);
    }
    const preflight = await fetch(base + '/api/probe', {
        method: 'OPTIONS', headers: { Origin: trusted, 'Access-Control-Request-Method': 'POST' }
    });
    assert.equal(preflight.headers.get('access-control-allow-origin'), null);
    assert.equal(preflight.headers.get('access-control-allow-methods'), null);
});

test('Mounted policy grants only the configured origin and preserves protected endpoint authentication', async t => {
    const base = await serve(t, app);
    const res = await fetch(base + '/api/users', { headers: { Origin: trusted } });
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('access-control-allow-origin'), trusted);
    assert.match(res.headers.get('vary'), /Origin/);
    assert.equal(res.headers.get('access-control-allow-credentials'), null);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.match(res.headers.get('content-security-policy'), /connect-src 'self'/);
});

test('Disallowed, opaque and forged Host origins receive no grant; no-Origin clients retain access', async t => {
    const base = await serve(t, app);
    for (const origin of [undefined, 'null', 'https://evil.example.test', trusted + '.evil.test', 'https://forged.example.test']) {
        const res = await fetch(base + '/api/map/config', {
            headers: { Host: 'forged.example.test', ...(origin ? { Origin: origin } : {}) }
        });
        assert.equal(res.status, 200);
        assert.equal(res.headers.get('access-control-allow-origin'), null);
        await res.arrayBuffer();
    }
});

test('Permitted preflight uses fixed methods and headers and retains security headers and request ID', async t => {
    const base = await serve(t, app);
    const res = await fetch(base + '/api/fares', {
        method: 'OPTIONS', headers: {
            Origin: trusted, 'Access-Control-Request-Method': 'POST',
            'Access-Control-Request-Headers': 'authorization,content-type,idempotency-key'
        }
    });
    assert.equal(res.status, 204);
    assert.equal(await res.text(), '');
    assert.equal(res.headers.get('access-control-allow-origin'), trusted);
    assert.equal(res.headers.get('access-control-allow-methods'), 'GET,HEAD,POST,PUT,DELETE');
    assert.equal(res.headers.get('access-control-allow-headers'), 'Content-Type,Authorization,If-Match,Idempotency-Key,X-Document-Name,X-Document-Expires,X-Synthetic-Evidence');
    assert.equal(res.headers.get('access-control-allow-credentials'), null);
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.ok(res.headers.get('permissions-policy'));
    assert.ok(res.headers.get('x-request-id'));
    assert.ok(res.headers.get('content-security-policy'));
    assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('Disallowed preflight gets no grant; unsupported methods and headers are never reflected', async t => {
    const base = await serve(t, app);
    for (const origin of ['https://evil.example.test', trusted]) {
        const res = await fetch(base + '/api/fares', {
            method: 'OPTIONS', headers: {
                Origin: origin, 'Access-Control-Request-Method': 'PATCH',
                'Access-Control-Request-Headers': 'x-unapproved'
            }
        });
        if (origin !== trusted) assert.equal(res.headers.get('access-control-allow-origin'), null);
        assert.doesNotMatch(res.headers.get('access-control-allow-methods') || '', /PATCH/);
        assert.doesNotMatch(res.headers.get('access-control-allow-headers') || '', /x-unapproved/i);
        await res.arrayBuffer();
    }
});

test('CORS is API-only and normal error middleware still handles malformed JSON', async t => {
    const base = await serve(t, app);
    const home = await fetch(base + '/', { headers: { Origin: trusted } });
    assert.equal(home.status, 200);
    assert.equal(home.headers.get('access-control-allow-origin'), null);
    await home.arrayBuffer();
    const invalid = await fetch(base + '/api/auth/login', {
        method: 'POST', headers: { Origin: trusted, 'Content-Type': 'application/json' }, body: '{'
    });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.headers.get('access-control-allow-origin'), trusted);
    assert.equal((await invalid.json()).message, 'Invalid JSON request body.');
});
