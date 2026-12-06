// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: Configurable DEMO fare settings

import pool from '../db/pool.js';
import { fareFields } from '../middleware/validate.js';
import { publishActivity } from '../utils/eventBus.js';

function formatSettings(settings) {
    const formatted = { ...settings };

    for (const field of fareFields) {
        formatted[field] = Number(settings[field]);
    }

    return formatted;
}

// Public endpoint: retrieve active fare rules
export async function getFareSettings(req, res, next) {
    try {
        const [rows] = await pool.query(`
            SELECT * FROM fare_settings
            WHERE is_active = TRUE
            ORDER BY id DESC
            LIMIT 1
        `);

        if (rows.length === 0) {
            return res.status(404).json({
                error: 'Not Found',
                message: 'No active fare settings found.',
                statusCode: 404
            });
        }

        res.status(200).json({
            disclaimer: 'DEMO fares for academic purposes only.',
            settings: formatSettings(rows[0])
        });

    } catch (error) {
        next(error);
    }
}

// Administrator endpoint: update fare rules
export async function updateFareSettings(req, res, next) {
    let connection;

    try {
        connection = await pool.getConnection();

        await connection.beginTransaction();

        const [activeSettings] = await connection.query(`
            SELECT id FROM fare_settings
            WHERE is_active = TRUE
            FOR UPDATE
        `);

        if (activeSettings.length === 0) {
            const error = new Error(
                'No active fare settings found. Initialize the database first.'
            );

            error.statusCode = 409;
            throw error;
        }

        // Preserve previous settings for historical records
        await connection.query(`
            UPDATE fare_settings
            SET is_active = FALSE
            WHERE is_active = TRUE
        `);

        const values = fareFields.map(
            (field) => req.body[field]
        );

        const [result] = await connection.execute(
            `INSERT INTO fare_settings (
                base_fare,
                included_km,
                rate_per_km,
                minimum_fare,
                student_discount,
                senior_discount,
                pwd_discount,
                is_active,
                updated_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, ?)`,
            [...values, req.user.id]
        );

        const description =
            `Administrator created fare settings version ${result.insertId}.`;

        await connection.execute(
            `INSERT INTO activity_logs
             (user_id, action, description)
             VALUES (?, ?, ?)`,
            [req.user.id, 'FARE_SETTINGS_UPDATED', description]
        );

        const [rows] = await connection.execute(
            'SELECT * FROM fare_settings WHERE id = ?',
            [result.insertId]
        );

        await connection.commit();

        publishActivity(
            req.user.id,
            'FARE_SETTINGS_UPDATED',
            description
        );

        res.status(200).json({
            message: 'DEMO fare settings updated successfully.',
            settings: formatSettings(rows[0])
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        next(error);

    } finally {
        if (connection) {
            connection.release();
        }
    }
}
