
// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: John Nicole Adolfo
// Section: IV - BSIT - A
// Responsibility: Member 2 - Fare History API
// Date: December 7, 2026

import pool from '../db/pool.js';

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
        ...record,
        distance_km: Number(record.distance_km),
        total_fare: Number(record.total_fare)
    };
}

// Shared query for fare records and route details.
const fareQuery = `
    SELECT
        f.*,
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
