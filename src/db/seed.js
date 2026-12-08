
 // CS08 - Tricycle Fare Tracking System
 // Course: ELEC 3 - Node.js
 // Contributor: JesseZero2
 // Responsibility: Member 1 - Database and Backend Core
 // Date: December 5, 2026
 // Description: Generate academic demonstration records

import bcrypt from 'bcrypt';
import mysql from 'mysql2/promise';
import { readFile } from 'node:fs/promises';
import { dbConfig } from '../config/env.js';
import pool from './pool.js';

// Public demonstration password, not a database password.
// These accounts must never be used in production.
const DEMO_PASSWORD = 'CS08DemoOnly!2026';
const SAMPLE_COUNT = 20;

// Presentation accounts:
// Passenger: passenger01@example.invalid
// Admin: admin01@example.invalid
// Password: DEMO_PASSWORD

// Import the trusted local SQL schema.
async function initializeSchema() {
    const schema = await readFile(
        new URL('./schema.sql', import.meta.url),
        'utf8'
    );

    const connection = await mysql.createConnection({
        ...dbConfig,
        multipleStatements: true
    });

    try {
        await connection.query(schema);
        console.log('Database schema verified.');
    } finally {
        await connection.end();
    }
}

// Create sample users without duplicating existing accounts.
async function seedUsers(connection, role) {
    const userIds = [];

    for (let i = 1; i <= SAMPLE_COUNT; i++) {
        const number = String(i).padStart(2, '0');
        const email = `${role}${number}@example.invalid`;
        const name = `Demo ${role} ${number}`;

        const [existing] = await connection.execute(
            'SELECT id, role FROM users WHERE email = ?',
            [email]
        );

        if (existing.length > 0) {
            if (existing[0].role !== role) {
                throw new Error(`Unexpected role for ${email}`);
            }

            userIds.push(existing[0].id);
            continue;
        }

        const passwordHash = await bcrypt.hash(
            DEMO_PASSWORD,
            10
        );

        const [result] = await connection.execute(
            `INSERT INTO users
             (name, email, password_hash, role)
             VALUES (?, ?, ?, ?)`,
            [name, email, passwordHash, role]
        );

        userIds.push(result.insertId);
    }

    console.log(`${SAMPLE_COUNT} ${role} accounts ready.`);

    return userIds;
}

// Create default DEMO fare settings if none are active.
async function seedFareSettings(connection, adminId) {
    const [existing] = await connection.execute(
        `SELECT * FROM fare_settings
         WHERE is_active = TRUE
         ORDER BY id DESC LIMIT 1`
    );

    if (existing.length > 0) {
        console.log('Existing active fare settings retained.');
        return existing[0];
    }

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
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [15, 1, 5, 15, 20, 20, 20, true, adminId]
    );

    const [rows] = await connection.execute(
        'SELECT * FROM fare_settings WHERE id = ?',
        [result.insertId]
    );

    console.log('DEMO fare settings created.');

    return rows[0];
}

// Round sample monetary amounts to two decimal places.
const roundMoney = (amount) =>
    Math.round((amount + Number.EPSILON) * 100) / 100;

// Create synthetic route and fare history records.
async function seedHistory(connection, passengerIds, settings) {
    const discountTypes = [
        'none',
        'student',
        'senior',
        'pwd'
    ];

    for (let i = 0; i < SAMPLE_COUNT; i++) {
        const userId = passengerIds[i];
        const number = String(i + 1).padStart(2, '0');

        const origin = `DEMO Origin ${number}`;
        const destination = `DEMO Destination ${number}`;

        const distance = 1 + i * 0.25;
        const duration = Math.round(distance * 180);

        const [existingRoutes] = await connection.execute(
            `SELECT id FROM route_history
             WHERE user_id = ?
             AND origin_name = ?
             AND destination_name = ?
             LIMIT 1`,
            [userId, origin, destination]
        );

        let routeId;

        if (existingRoutes.length > 0) {
            routeId = existingRoutes[0].id;
        } else {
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
                    duration_seconds
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    userId,
                    origin,
                    destination,
                    16.0,
                    120.2,
                    16.01 + i * 0.001,
                    120.21,
                    distance,
                    duration
                ]
            );

            routeId = routeResult.insertId;
        }

        const [existingFares] = await connection.execute(
            `SELECT id FROM fare_calculations
             WHERE user_id = ? AND route_id = ?
             LIMIT 1`,
            [userId, routeId]
        );

        if (existingFares.length === 0) {
            const discountType =
                discountTypes[i % discountTypes.length];

            const baseFare = Number(settings.base_fare);
            const includedKm = Number(settings.included_km);
            const rate = Number(settings.rate_per_km);
            const minimumFare = Number(settings.minimum_fare);

            const additionalCharge = roundMoney(
                Math.max(0, distance - includedKm) * rate
            );

            const subtotal = roundMoney(
                baseFare + additionalCharge
            );

            const discountRate = discountType === 'none'
                ? 0
                : Number(settings[`${discountType}_discount`]);

            const discountAmount = roundMoney(
                subtotal * discountRate / 100
            );

            const discountedFare = roundMoney(
                subtotal - discountAmount
            );

            const minimumApplied = discountedFare < minimumFare;

            const totalFare = roundMoney(
                Math.max(minimumFare, discountedFare)
            );

            await connection.execute(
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
                    discountType,
                    baseFare,
                    additionalCharge,
                    subtotal,
                    discountAmount,
                    minimumApplied,
                    totalFare
                ]
            );
        }

        // Create a clearly labeled demonstration activity log.
        const description = `CS08 demo fare record ${number}`;

        const [existingLogs] = await connection.execute(
            `SELECT id FROM activity_logs
             WHERE user_id = ?
             AND action = ?
             AND description = ?
             LIMIT 1`,
            [userId, 'DEMO_FARE_CREATED', description]
        );

        if (existingLogs.length === 0) {
            await connection.execute(
                `INSERT INTO activity_logs
                 (user_id, action, description)
                 VALUES (?, ?, ?)`,
                [userId, 'DEMO_FARE_CREATED', description]
            );
        }
    }

    console.log('20 DEMO route records ready.');
    console.log('20 DEMO fare calculations ready.');
    console.log('20 DEMO activity logs ready.');
}

// Display actual database record counts.
async function showRecordCounts(connection) {
    const [rows] = await connection.query(`
        SELECT 'Passengers' AS category, COUNT(*) AS total
        FROM users WHERE role = 'passenger'

        UNION ALL

        SELECT 'Administrators', COUNT(*)
        FROM users WHERE role = 'admin'

        UNION ALL

        SELECT 'Fare Settings', COUNT(*)
        FROM fare_settings

        UNION ALL

        SELECT 'Route History', COUNT(*)
        FROM route_history

        UNION ALL

        SELECT 'Fare Calculations', COUNT(*)
        FROM fare_calculations

        UNION ALL

        SELECT 'Activity Logs', COUNT(*)
        FROM activity_logs
    `);

    console.table(rows);
}

// Main seeding process.
async function seedDatabase() {
    if (
        process.env.NODE_ENV !== 'development' ||
        ![
            'cs08_fare_tracking',
            'cs08_fare_tracking_member2'
        ].includes(dbConfig.database)
    ) {
        throw new Error(
            'Demo seeding is allowed only in the CS08 development database.'
        );
    }

    console.log('====================================');
    console.log('CS08 DATABASE SEEDING');
    console.log('====================================');

    await initializeSchema();

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const passengerIds = await seedUsers(
            connection, 'passenger'
        );

        const adminIds = await seedUsers(
            connection, 'admin'
        );

        const settings = await seedFareSettings(
            connection, adminIds[0]
        );

        await seedHistory(
            connection, passengerIds, settings
        );

        await connection.commit();

        console.log('Database seeding successful.');

        await showRecordCounts(connection);

    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

seedDatabase()
    .catch((error) => {
        console.error('Seeding failed:', error.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
