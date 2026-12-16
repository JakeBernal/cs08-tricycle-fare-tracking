// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: JWT authentication middleware

import jwt from 'jsonwebtoken';
import pool from '../db/pool.js';
import { blockedDemoIdentity } from '../config/security.js';
import { eligibilityConfig } from '../config/eligibility.js';
import { passengerActivation, activationAccess } from '../services/passengerActivation.js';

// Invalid supplied credentials must never silently downgrade to a guest request.
export function optionalAuthenticate(req, res, next) {
    if (req.headers.authorization === undefined) return next();
    return authenticate(req, res, next);
}

export async function authenticate(req, res, next) {
    const authorization = req.headers.authorization;

    if (!authorization || !authorization.startsWith('Bearer ')) {
        return res.status(401).json({
            error: 'Unauthorized',
            message: 'Authentication token is required.',
            statusCode: 401
        });
    }

    const token = authorization.slice(7).trim();

    let decoded;

    try {
        decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            { algorithms: ['HS256'] }
        );

        if (!Number.isSafeInteger(decoded.id) || decoded.id < 1 || !Number.isInteger(decoded.exp) ||
            !Number.isInteger(decoded.iat) || decoded.iat > Math.floor(Date.now() / 1000) ||
            decoded.exp <= decoded.iat || decoded.exp - decoded.iat > 86400) {
            throw new Error('Invalid user ID.');
        }

    } catch {
        return res.status(401).json({
            error: 'Unauthorized',
            message: 'Invalid or expired authentication token.',
            statusCode: 401
        });
    }

    try {
        req.runtimeOperation = 'auth.account';
        const [rows] = await pool.execute(
            `SELECT id, name, email, role
             FROM users WHERE id = ?`,
            [decoded.id]
        );

        if (rows.length === 0 || !['passenger', 'admin'].includes(rows[0].role) || blockedDemoIdentity(rows[0].email)) {
            return res.status(401).json({
                error: 'Unauthorized',
                message: 'User account no longer exists.',
                statusCode: 401
            });
        }

        req.user = rows[0];
        req.runtimeOperation = 'auth.activation';
        req.user.activation = await passengerActivation(pool,req.user,{enabled:eligibilityConfig().enabled});
        req.runtimeOperation = undefined;
        activationAccess(req,res,next);

    } catch (error) {
        next(error);
    }
}
