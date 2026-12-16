// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: Configurable DEMO fare settings

import pool from '../db/pool.js';
import { fareFields } from '../middleware/validate.js';
import { publishActivity } from '../utils/eventBus.js';
import { epochIso, timestampRecord } from '../utils/timestamps.js';

const selectSettings = `SELECT *, UNIX_TIMESTAMP(created_at) AS created_at_epoch,
    UNIX_TIMESTAMP(updated_at) AS updated_at_epoch FROM fare_settings`;

function formatSettings({ updated_at_epoch, ...settings }) {
    const formatted = timestampRecord(settings);
    formatted.updated_at = epochIso(updated_at_epoch);

    for (const field of fareFields) {
        formatted[field] = Number(settings[field]);
    }

    return formatted;
}

// Public endpoint: retrieve active fare rules
export async function getFareSettings(req, res, next) {
    try {
        const [rows] = await pool.execute(`
            ${selectSettings}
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

        res.setHeader('ETag', '"' + rows[0].id + '"');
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
    let committed = false;

    try {
        const expected = req.get('If-Match');
        if (expected && !/^"[1-9]\d*"$/.test(expected)) {
            const error = new Error('If-Match must contain a quoted settings version.');
            error.statusCode = 400; throw error;
        }
        connection = await pool.getConnection();

        await connection.beginTransaction();

        // Every updater locks the same immutable historical row before reading active state.
        // This serializes version changes even when the previous active row is replaced.
        await connection.query('SELECT id FROM fare_settings ORDER BY id ASC LIMIT 1 FOR UPDATE');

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

        if (activeSettings.length !== 1 || (expected && expected !== '"' + activeSettings[0].id + '"')) {
            const error = new Error('Active fare settings changed. Reload and review your changes again.');
            error.statusCode = 409; throw error;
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
            `${selectSettings} WHERE id = ?`,
            [result.insertId]
        );

        await connection.commit();
        committed = true;

        try { publishActivity(
            req.user.id,
            'FARE_SETTINGS_UPDATED',
            description
        ); } catch { console.error('Settings activity notification failed.'); }

        res.setHeader('ETag', '"' + rows[0].id + '"');
        res.status(200).json({
            message: 'DEMO fare settings updated successfully.',
            settings: formatSettings(rows[0])
        });

    } catch (error) {
        if (connection && !committed) {
            try { await connection.rollback(); }
            catch { console.error('Settings rollback failed. Discarding connection.'); connection.destroy(); connection = null; }
        }

        next(error);

    } finally {
        if (connection) {
            connection.release();
        }
    }
}
