// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: Administrator dashboard statistics

import pool from '../db/pool.js';
import { timestampRecord } from '../utils/timestamps.js';

export async function getDashboard(req, res, next) {
    try {
        const [
            [userCounts],
            [fareTotals],
            [fareRecords],
            [activityLogs]
        ] = await Promise.all([

            pool.execute(`
                SELECT role, COUNT(*) AS total
                FROM users
                GROUP BY role
            `),

            pool.execute(`
                SELECT
                    COUNT(*) AS total_calculations,
                    COALESCE(SUM(total_fare), 0) AS estimated_fares
                FROM fare_calculations
            `),

            pool.execute(`
                SELECT
                    f.id,
                    u.name AS passenger,
                    r.origin_name,
                    r.destination_name,
                    r.distance_km,
                    f.discount_type,
                    f.total_fare,
                    f.created_at, UNIX_TIMESTAMP(f.created_at) AS created_at_epoch
                FROM fare_calculations f
                JOIN users u ON f.user_id = u.id
                JOIN route_history r ON f.route_id = r.id
                ORDER BY f.id DESC
                LIMIT 50
            `),

            pool.execute(`
                SELECT
                    a.id,
                    a.user_id,
                    u.name AS user_name,
                    a.action,
                    a.description,
                    a.created_at, UNIX_TIMESTAMP(a.created_at) AS created_at_epoch
                FROM activity_logs a
                LEFT JOIN users u ON a.user_id = u.id
                ORDER BY a.id DESC
                LIMIT 50
            `)
        ]);

        // Demonstrate array methods and callbacks
        const passengers = userCounts
            .filter((user) => user.role === 'passenger')
            .reduce((total, user) => total + Number(user.total), 0);

        const administrators = userCounts
            .filter((user) => user.role === 'admin')
            .reduce((total, user) => total + Number(user.total), 0);

        res.status(200).json({
            stats: {
                totalUsers: passengers + administrators,
                passengers,
                administrators,
                totalCalculations: Number(
                    fareTotals[0].total_calculations
                ),
                totalEstimatedFare: Number(
                    fareTotals[0].estimated_fares
                )
            },
            fareRecords: fareRecords.map(timestampRecord),
            activityLogs:activityLogs.map(timestampRecord)
        });

    } catch (error) {
        next(error);
    }
}
