
// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: John Nicole Adolfo
// Section: IV - BSIT - A
// Responsibility: Member 2 - Fare History API
// Date: December 7, 2026

import pool from '../db/pool.js';
import { searchLocations } from '../services/nominatimService.js';
import { getRoute } from '../services/osrmService.js';
import { calculateFare } from '../services/fareService.js';
import { publishActivity } from '../utils/eventBus.js';
import { eligibilityConfig } from '../config/eligibility.js';
import { fareEligibility } from '../services/fareEligibility.js';
import { timestampRecord } from '../utils/timestamps.js';
import { logRuntimeError } from '../utils/runtimeError.js';

// Create errors compatible with existing middleware.
function requestError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

// Validate record IDs.
function validFareId(value) {
    return (
        /^\d+$/.test(value) &&
        Number.isSafeInteger(Number(value)) &&
        Number(value) > 0
    );
}

// Convert database decimal values into numbers.
function formatFare(record) {
    return {
        ...timestampRecord(record),
        distance_km: Number(record.distance_km),
        total_fare: Number(record.total_fare)
    };
}

// Shared query for fare records and route details.
const fareQuery = `
    SELECT
        f.*, UNIX_TIMESTAMP(f.created_at) AS created_at_epoch,
        r.origin_name,
        r.destination_name,
        r.origin_lat,
        r.origin_lon,
        r.destination_lat,
        r.destination_lon,
        r.distance_km
    FROM fare_calculations f
    JOIN route_history r ON f.route_id = r.id
`;

// GET /api/fares
// Retrieve saved fare calculation history.
export async function listFares(req, res, next) {
    try {
        let sql = fareQuery;

        const parameters = [];

        // Passengers can only view their own records.
        if (req.user.role !== 'admin') {
            sql += ' WHERE f.user_id = ?';
            parameters.push(req.user.id);
        }

        // Administrators can view records from all users.
        sql += ' ORDER BY f.id DESC LIMIT 100';

        const [rows] = await pool.execute(
            sql,
            parameters
        );

        const fares = rows.map(formatFare);

        res.status(200).json({
            disclaimer:
                'DEMO fares for academic purposes only.',
            total: fares.length,
            fares
        });

    } catch (error) {
        next(error);
    }
}

// GET /api/fares/:id
// Retrieve one authorized fare record.
export async function getFare(req, res, next) {
    try {
        const { id } = req.params;

        if (!validFareId(id)) {
            throw requestError(
                'Invalid fare record ID.',
                400
            );
        }

        let sql = fareQuery + ' WHERE f.id = ?';

        const parameters = [Number(id)];

        // Restrict passengers to their own records.
        if (req.user.role !== 'admin') {
            sql += ' AND f.user_id = ?';
            parameters.push(req.user.id);
        }

        const [rows] = await pool.execute(
            sql,
            parameters
        );

        if (rows.length === 0) {
            throw requestError(
                'Fare record not found.',
                404
            );
        }

        res.status(200).json({
            disclaimer:
                'DEMO fares for academic purposes only.',
            fare: formatFare(rows[0])
        });

    } catch (error) {
        next(error);
    }
}

// POST /api/fares
// Calculate and save a fare using a database transaction.
export async function createFare(req, res, next) {
    let connection;
    let committed = false;

    try {
        const {
            origin,
            destination,
            discount_type = 'none'
        } = req.body || {};

        const validLocation = value =>
            typeof value === 'string' &&
            value.trim().length >= 2 &&
            value.trim().length <= 200;

        const discountTypes = [
            'none', 'student', 'senior', 'pwd'
        ];

        // Validate user input.
        if (
            !validLocation(origin) ||
            !validLocation(destination)
        ) {
            throw requestError(
                'Valid origin and destination are required.',
                400
            );
        }

        if (
            origin.trim().toLowerCase() ===
            destination.trim().toLowerCase()
        ) {
            throw requestError(
                'Origin and destination must be different.',
                400
            );
        }

        if (!discountTypes.includes(discount_type)) {
            throw requestError(
                'Invalid discount type.',
                400
            );
        }

        // Identify the user from authentication,
        // not from the submitted request body.
        const userId = req.user.id;

        // Resolve locations through Nominatim.
        req.runtimeOperation = 'fare.geocode';
        const originResults = await searchLocations(origin);
        const destinationResults =
            await searchLocations(destination);

        // Calculate road distance through OSRM.
        req.runtimeOperation = 'fare.route';
        const route = await getRoute(
            originResults[0],
            destinationResults[0]
        );

        // Start transaction after external API requests.
        req.runtimeOperation = 'fare.transaction';
        connection = await pool.getConnection();

        await connection.beginTransaction();

        req.runtimeOperation = 'fare.eligibility';
        const eligibility = await fareEligibility(connection, req.user, { enabled: eligibilityConfig().enabled, lock: true });

        // Retrieve active fare settings.
        req.runtimeOperation = 'fare.settings';
        const [settingsRows] = await connection.execute(
            `SELECT * FROM fare_settings
             WHERE is_active = TRUE
             ORDER BY id DESC
             LIMIT 1`
        );

        if (settingsRows.length === 0) {
            throw requestError(
                'Active fare settings are unavailable.',
                503
            );
        }

        const settings = settingsRows[0];

        // Calculate fare securely on the server.
        req.runtimeOperation = 'fare.calculate';
        const fare = calculateFare(
            route.distance_km,
            settings,
            eligibility.discountType
        );

        // Save route history.
        req.runtimeOperation = 'fare.save';
        const [routeResult] = await connection.execute(
            `INSERT INTO route_history (
                user_id,
                origin_name,
                destination_name,
                origin_lat,
                origin_lon,
                destination_lat,
                destination_lon,
                distance_km,
                duration_seconds,
                route_geometry
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                userId,
                origin.trim(),
                destination.trim(),
                route.origin.lat,
                route.origin.lon,
                route.destination.lat,
                route.destination.lon,
                route.distance_km,
                route.duration_seconds,
                JSON.stringify(route.route_geometry)
            ]
        );

        const routeId = routeResult.insertId;

        // Save calculated fare breakdown.
        const [fareResult] = await connection.execute(
            `INSERT INTO fare_calculations (
                user_id,
                route_id,
                fare_setting_id,
                discount_type,
                base_fare,
                additional_charge,
                subtotal,
                discount_amount,
                minimum_fare_applied,
                total_fare
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                userId,
                routeId,
                settings.id,
                fare.discount_type,
                fare.base_fare,
                fare.additional_charge,
                fare.subtotal,
                fare.discount_amount,
                fare.minimum_fare_applied,
                fare.total_fare
            ]
        );

        const fareId = fareResult.insertId;

        // Save activity log within the transaction.
        const action = 'FARE_CREATED';

        const description =
            `Saved fare calculation #${fareId}.`;

        await connection.execute(
            `INSERT INTO activity_logs (
                user_id,
                action,
                description
            ) VALUES (?, ?, ?)`,
            [userId, action, description]
        );

        // Commit all database operations together.
        await connection.commit();
        committed = true;

        // Publish file logging event after successful commit.
        try {
            publishActivity(
                userId,
                action,
                description
            );
        } catch (loggingError) {
            logRuntimeError(loggingError, { requestId: req.requestId, operation: 'fare.activity' });
        }

        res.status(201).json({
            message: 'Fare saved successfully.',
            disclaimer:
                'DEMO fares for academic purposes only.',
            fare_id: fareId,
            route_id: routeId,
            fare_setting_id: settings.id,
            discount_source: eligibility.source,
            route,
            fare: {
                ...fare,
                id: fareId,
                user_id: userId,
                route_id: routeId,
                fare_setting_id: settings.id
            }
        });

    } catch (error) {
        // Undo incomplete database operations.
        if (connection && !committed) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                logRuntimeError(rollbackError, { requestId: req.requestId, operation: 'fare.rollback' });
                connection.destroy(); connection = null;
            }
        }

        next(error);

    } finally {
        // Always release the database connection.
        if (connection) {
            connection.release();
        }
    }
}

// DELETE /api/fares/:id
// Delete an authorized fare record.
export async function deleteFare(req, res, next) {
    let connection;
    let committed = false;

    try {
        const { id } = req.params;

        // Validate the fare ID.
        if (!validFareId(id)) {
            throw requestError(
                'Invalid fare record ID.',
                400
            );
        }

        const fareId = Number(id);
        const userId = req.user.id;

        connection = await pool.getConnection();

        await connection.beginTransaction();

        let sql = `
            SELECT id, user_id, route_id
            FROM fare_calculations
            WHERE id = ?
        `;

        const parameters = [fareId];

        // Passengers can only delete their own fares.
        if (req.user.role !== 'admin') {
            sql += ' AND user_id = ?';
            parameters.push(userId);
        }

        // Lock the record during the transaction.
        sql += ' FOR UPDATE';

        const [rows] = await connection.execute(
            sql,
            parameters
        );

        if (rows.length === 0) {
            throw requestError(
                'Fare record not found.',
                404
            );
        }

        // Delete only the fare calculation.
        await connection.execute(
            'DELETE FROM fare_calculations WHERE id = ?',
            [fareId]
        );

        const action = 'FARE_DELETED';

        const description =
            `Deleted fare calculation #${fareId}.`;

        // Record deletion activity.
        await connection.execute(
            `INSERT INTO activity_logs (
                user_id,
                action,
                description
            ) VALUES (?, ?, ?)`,
            [userId, action, description]
        );

        // Save database changes together.
        await connection.commit();

        committed = true;

        // Publish activity after successful commit.
        try {
            publishActivity(
                userId,
                action,
                description
            );
        } catch (loggingError) {
            console.error(
                'Activity event failed:',
                loggingError.message
            );
        }

        res.status(200).json({
            message: 'Fare deleted successfully.',
            fare_id: fareId
        });

    } catch (error) {
        if (connection && !committed) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error(
                    'Transaction rollback failed:',
                    rollbackError.message
                );
                connection.destroy(); connection = null;
            }
        }

        next(error);

    } finally {
        if (connection) {
            connection.release();
        }
    }
}
