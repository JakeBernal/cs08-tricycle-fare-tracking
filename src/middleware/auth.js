// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: JWT authentication middleware

import jwt from 'jsonwebtoken';
import pool from '../db/pool.js';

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

        if (!Number.isInteger(decoded.id) || decoded.id < 1) {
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
        const [rows] = await pool.execute(
            `SELECT id, name, email, role
             FROM users WHERE id = ?`,
            [decoded.id]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                error: 'Unauthorized',
                message: 'User account no longer exists.',
                statusCode: 401
            });
        }

        req.user = rows[0];

        next();

    } catch (error) {
        next(error);
    }
}
