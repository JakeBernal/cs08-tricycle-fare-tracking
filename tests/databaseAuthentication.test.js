// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 10, 2026
// Description: Offline trusted-key validation; no database or provider requests.

import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { databaseAuthenticationOptions } from '../src/config/databaseAuthentication.js';

const directory = mkdtempSync(join(tmpdir(), 'trike-offline-rsa-'));
const keyPath = join(directory, 'public.pem');
const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = pair.publicKey.export({ type: 'spki', format: 'pem' });
writeFileSync(keyPath, pem);
const local = { NODE_ENV: 'development', DB_HOST: '127.0.0.1', DB_SERVER_PUBLIC_KEY_PATH: keyPath };
test.after(() => rmSync(directory, { recursive: true, force: true }));

test('Absent optional key leaves TLS authentication available and retrieval disabled', () => {
    assert.deepEqual(databaseAuthenticationOptions({}), { allowPublicKeyRetrieval: false });
    assert.deepEqual(databaseAuthenticationOptions({ DB_SERVER_PUBLIC_KEY_PATH: '' }), { allowPublicKeyRetrieval: false });
});

test('Trusted public PEM loads from an absolute path and pins the RSA key', () => {
    assert.deepEqual(databaseAuthenticationOptions(local), { allowPublicKeyRetrieval: false, serverPublicKey: pem });
});

test('Explicit IPv6 loopback is accepted in development', () => {
    assert.equal(databaseAuthenticationOptions({ ...local, DB_HOST: '::1' }).serverPublicKey, pem);
});

test('Remote, ambiguous and lookalike hosts are rejected before reading a key', () => {
    for (const host of ['localhost', '0.0.0.0', '127.0.0.1.example.test', '192.0.2.1', '::ffff:127.0.0.1']) {
        assert.throws(() => databaseAuthenticationOptions({ ...local, DB_HOST: host }, () => assert.fail('Must not read')), /explicit loopback/);
    }
});

test('Production, test and unspecified modes cannot enable the local RSA option', () => {
    for (const mode of ['production', 'test', undefined]) {
        assert.throws(() => databaseAuthenticationOptions({ ...local, NODE_ENV: mode }, () => assert.fail('Must not read')), /development mode/);
    }
});

test('Relative and whitespace-only key paths are rejected', () => {
    for (const path of ['public.pem', ' ']) {
        assert.throws(() => databaseAuthenticationOptions({ ...local, DB_SERVER_PUBLIC_KEY_PATH: path }), /absolute filesystem path/);
    }
});

test('Missing, unreadable and directory key paths fail with sanitized errors', () => {
    for (const path of [join(directory, 'missing-sensitive-file.pem'), directory]) {
        assert.throws(() => databaseAuthenticationOptions({ ...local, DB_SERVER_PUBLIC_KEY_PATH: path }), error => {
            assert.equal(error.message, 'Cannot load DB_SERVER_PUBLIC_KEY_PATH. Configure a readable PEM RSA public key of at least 2048 bits.');
            assert.doesNotMatch(error.message, /sensitive|ENOENT|EISDIR/);
            return true;
        });
    }
    assert.throws(() => databaseAuthenticationOptions(local, () => { throw new Error('EACCES private-path'); }), /Cannot load DB_SERVER_PUBLIC_KEY_PATH/);
});

test('Malformed and oversized public key input fails without exposing its contents', () => {
    for (const value of ['sensitive-invalid-content', '-----BEGIN PUBLIC KEY-----\nsensitive-invalid-content\n-----END PUBLIC KEY-----', 'x'.repeat(65537)]) {
        assert.throws(() => databaseAuthenticationOptions(local, () => value), error => {
            assert.doesNotMatch(error.message, /sensitive-invalid-content|BEGIN/);
            return /Cannot load/.test(error.message);
        });
    }
});

test('Private keys, non-RSA keys and undersized RSA keys cannot be configured', () => {
    const ec = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const weak = generateKeyPairSync('rsa', { modulusLength: 1024 });
    for (const value of [pair.privateKey.export({ type: 'pkcs8', format: 'pem' }), ec.publicKey.export({ type: 'spki', format: 'pem' }), weak.publicKey.export({ type: 'spki', format: 'pem' })]) {
        assert.throws(() => databaseAuthenticationOptions(local, () => value), /Cannot load/);
    }
});

function inspectConfig(overrides, assertions) {
    const env = { ...process.env, NODE_ENV: 'development', DB_HOST: '127.0.0.1', DB_PORT: '3306',
        DB_USER: 'offline_only', DB_PASSWORD: 'offline_only', DB_NAME: 'offline_only',
        DB_SSL: '', DB_SSL_CA: '', DB_SERVER_PUBLIC_KEY_PATH: '', ...overrides };
    const source = 'import assert from "node:assert/strict"; import { dbConfig } from "./src/config/env.js"; ' + assertions;
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', source], { env, encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
}

test('Startup exports the pinned key to the existing pool configuration without enabling TLS implicitly', () => {
    inspectConfig({ DB_SERVER_PUBLIC_KEY_PATH: keyPath }, 'assert.match(dbConfig.serverPublicKey, /BEGIN PUBLIC KEY/); assert.equal(dbConfig.allowPublicKeyRetrieval, false); assert.equal(dbConfig.ssl, undefined);');
});

test('Remote production TLS retains certificate, hostname and custom CA verification', () => {
    inspectConfig({ NODE_ENV: 'production', DB_HOST: 'mysql.example.test', DB_SSL: 'true', DB_SSL_CA: 'offline-ca\\nsecond-line' },
        'assert.deepEqual(dbConfig.ssl, { rejectUnauthorized: true, verifyIdentity: true, ca: "offline-ca\\nsecond-line" }); assert.equal(dbConfig.allowPublicKeyRetrieval, false); assert.equal(dbConfig.serverPublicKey, undefined);');
});

test('TLS stays enabled with local pinning and remote TLS cannot bypass pinning restrictions', () => {
    inspectConfig({ DB_SERVER_PUBLIC_KEY_PATH: keyPath, DB_SSL: 'true' }, 'assert.equal(dbConfig.ssl.rejectUnauthorized, true); assert.equal(dbConfig.ssl.verifyIdentity, true); assert.ok(dbConfig.serverPublicKey);');
    assert.throws(() => databaseAuthenticationOptions({ ...local, DB_HOST: 'mysql.example.test', DB_SSL: 'true' }), /Use verified TLS/);
});
