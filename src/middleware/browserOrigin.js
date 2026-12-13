// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 10, 2026
// Description: Explicit, opt-in browser response access for API origins.

import cors from 'cors';
import { corsAllowedOrigins } from '../config/security.js';

export function createBrowserOriginPolicy(env = process.env) {
    const allowedOrigins = new Set(corsAllowedOrigins(env));
    return cors({
        origin(origin, callback) {
            // No Origin (e.g. Postman) and unlisted origins receive no CORS grant.
            // Same-origin requests need no CORS grant and continue normally.
            callback(null, allowedOrigins.has(origin) ? origin : false);
        },
        methods: ['GET', 'HEAD', 'POST', 'PUT', 'DELETE'],
        allowedHeaders: ['Content-Type', 'Authorization', 'If-Match', 'Idempotency-Key', 'X-Document-Name', 'X-Document-Expires', 'X-Synthetic-Evidence'],
        exposedHeaders: ['ETag', 'Retry-After'],
        credentials: false,
        optionsSuccessStatus: 204
    });
}
