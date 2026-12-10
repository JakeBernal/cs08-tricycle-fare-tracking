// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 10, 2026
// Description: Fail-closed, locally pinned MySQL RSA authentication options.

import { readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { createPublicKey } from 'node:crypto';

export function databaseAuthenticationOptions(env, readKey = readFileSync) {
    const options = { allowPublicKeyRetrieval: false };
    const keyPath = env.DB_SERVER_PUBLIC_KEY_PATH;
    if (keyPath === undefined || keyPath === '') return options;

    // A pinned RSA key is a local-development alternative, never a remote TLS bypass.
    if (env.NODE_ENV !== 'development' || !['127.0.0.1', '::1'].includes(env.DB_HOST)) {
        throw new Error('DB_SERVER_PUBLIC_KEY_PATH requires development mode and an explicit loopback database host. Use verified TLS for remote or production databases.');
    }
    if (typeof keyPath !== 'string' || !isAbsolute(keyPath)) {
        throw new Error('DB_SERVER_PUBLIC_KEY_PATH must be an absolute filesystem path.');
    }

    try {
        const pem = readKey(resolve(keyPath), 'utf8');
        // createPublicKey also accepts private keys; explicitly reject those inputs.
        if (typeof pem !== 'string' || pem.length > 65536 ||
            !/^\s*-----BEGIN (RSA )?PUBLIC KEY-----[\s\S]+-----END (RSA )?PUBLIC KEY-----\s*$/.test(pem)) {
            throw new Error('Invalid public key format.');
        }
        const key = createPublicKey(pem);
        if (key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails.modulusLength < 2048) {
            throw new Error('Invalid RSA public key.');
        }
        return { ...options, serverPublicKey: key.export({ type: 'spki', format: 'pem' }) };
    } catch {
        // Never include paths, PEM data, filesystem errors or crypto internals.
        throw new Error('Cannot load DB_SERVER_PUBLIC_KEY_PATH. Configure a readable PEM RSA public key of at least 2048 bits.');
    }
}
