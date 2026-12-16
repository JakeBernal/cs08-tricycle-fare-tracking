// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: John Nicole Adolfo
// Section: IV - BSIT - A
// Responsibility: Member 2 - Route Controller
// Date: December 7, 2026

import pool from '../db/pool.js';
import { eligibilityConfig } from '../config/eligibility.js';
import { fareEligibility } from '../services/fareEligibility.js';
import { timestampRecord } from '../utils/timestamps.js';

import {
    searchLocations
} from '../services/nominatimService.js';

import {
    getRoute
} from '../services/osrmService.js';

import {
    calculateFare
} from '../services/fareService.js';

const discountTypes = [
    'none',
    'student',
    'senior',
    'pwd'
];

// Create an error compatible with the existing middleware.
function requestError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

// Validate a location name.
function validLocationName(value) {
    return (
        typeof value === 'string' &&
        value.trim().length >= 2 &&
        value.trim().length <= 200
    );
}

// POST /api/routes/calculate
// Calculate a route and its estimated fare.
export async function calculateRoute(req, res, next) {
    try {
        const {
            origin,
            destination,
            discount_type = 'none'
        } = req.body || {};

        // Validate input before making external requests.
        if (
            !validLocationName(origin) ||
            !validLocationName(destination)
        ) {
            throw requestError(
                'Valid origin and destination are required.',
                400
            );
        }

        if (!discountTypes.includes(discount_type)) {
            throw requestError(
                'Invalid discount type.',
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

        // Retrieve the currently active fare settings.
        req.runtimeOperation = 'fare.settings';
        const [settingsRows] = await pool.execute(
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

        // Convert location names into coordinates.
        req.runtimeOperation = 'fare.geocode';
        const originResults = await searchLocations(origin);

        const destinationResults = await searchLocations(
            destination
        );

        // Use the highest-ranked geocoding result.
        const originLocation = originResults[0];
        const destinationLocation = destinationResults[0];

        // Retrieve road distance and route geometry.
        req.runtimeOperation = 'fare.route';
        const route = await getRoute(
            originLocation,
            destinationLocation
        );

        // Authenticated discounts come only from current approval. Guest category
        // selection is a hypothetical estimate and never establishes entitlement.
        req.runtimeOperation = 'fare.eligibility';
        const eligibility = await fareEligibility(pool, req.user, { enabled: eligibilityConfig().enabled });
        // Calculate the estimated fare.
        req.runtimeOperation = 'fare.calculate';
        const fare = calculateFare(
            route.distance_km,
            settings,
            req.user ? eligibility.discountType : discount_type
        );

        // Return the result without saving it.
        res.status(200).json({
            message: 'Route calculated successfully.',
            disclaimer:
                'DEMO fares for academic purposes only.',
            fare_setting_id: settings.id,
            discount_source: eligibility.source,
            route,
            fare
        });

    } catch (error) {
        next(error);
    }
}

// GET /api/routes
// Retrieve saved route history.
export async function listRoutes(req, res, next) {
    try {
        let sql = `
            SELECT *, UNIX_TIMESTAMP(created_at) AS created_at_epoch
            FROM route_history
        `;

        const parameters = [];

        // Passengers can only access their own history.
        if (req.user.role !== 'admin') {
            sql += ' WHERE user_id = ?';
            parameters.push(req.user.id);
        }

        // Administrators can view all saved routes.
        sql += ' ORDER BY id DESC LIMIT 100';

        const [rows] = await pool.execute(
            sql,
            parameters
        );

        // Convert database decimal values into numbers.
        const routes = rows.map((route) => ({
            ...timestampRecord(route),
            origin_lat: Number(route.origin_lat),
            origin_lon: Number(route.origin_lon),
            destination_lat: Number(
                route.destination_lat
            ),
            destination_lon: Number(
                route.destination_lon
            ),
            distance_km: Number(route.distance_km)
        }));

        res.status(200).json({
            total: routes.length,
            routes
        });

    } catch (error) {
        next(error);
    }
}
