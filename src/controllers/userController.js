// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: User account API controller

import pool from '../db/pool.js';
import { passengerActivation } from '../services/passengerActivation.js';
import { eligibilityConfig } from '../config/eligibility.js';
import { timestampRecord } from '../utils/timestamps.js';

// Retrieve all users - administrator only
export async function getUsers(req, res, next) {
    try {
        const [users] = await pool.execute(`
            SELECT id, name, email, role, created_at, UNIX_TIMESTAMP(created_at) AS created_at_epoch
            FROM users
            ORDER BY id ASC
        `);

        res.status(200).json({
            total: users.length,
            users:users.map(timestampRecord)
        });

    } catch (error) {
        next(error);
    }
}

// Retrieve a specific user - administrator or owner
export async function getUserById(req, res, next) {
    try {
        const id = Number(req.params.id);

        if (
            !Number.isSafeInteger(id) ||
            id < 1 ||
            id > 4294967295
        ) {
            return res.status(400).json({
                error: 'Bad Request',
                message: 'Invalid user ID.',
                statusCode: 400
            });
        }

        if (
            req.user.role !== 'admin' &&
            req.user.id !== id
        ) {
            return res.status(403).json({
                error: 'Forbidden',
                message: 'You can only access your own profile.',
                statusCode: 403
            });
        }

        const [rows] = await pool.execute(
            `SELECT id, name, email, role, created_at, UNIX_TIMESTAMP(created_at) AS created_at_epoch
             FROM users WHERE id = ?`,
            [id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                error: 'Not Found',
                message: 'User not found.',
                statusCode: 404
            });
        }

        res.status(200).json({
            user: {...timestampRecord(rows[0]),activation:req.user.id===id ? req.user.activation : await passengerActivation(pool,rows[0],{enabled:eligibilityConfig().enabled})}
        });

    } catch (error) {
        next(error);
    }
}
