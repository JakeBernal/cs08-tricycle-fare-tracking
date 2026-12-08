
// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: John Nicole Adolfo
// Section: IV - BSIT - A
// Responsibility: Member 2 - REST API Integration Tests
// Date: December 8, 2026

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';

test('Fare REST API integration', {
    skip: process.env.RUN_FARE_API_INTEGRATION !== '1'
}, async (t) => {

    // Protect other development databases.
    assert.equal(
        process.env.DB_NAME,
        'cs08_fare_tracking_member2'
    );

    assert.equal(
        process.env.DB_USER,
        'cs08_member2'
    );

    const originalFetch = globalThis.fetch;

    // Unique labels identify temporary test records.
    const origin = `Integration origin ${randomUUID()}`;
    const destination = 'Integration destination';

    // Mock external API providers.
    globalThis.fetch = async (input) => {
        const url = new URL(input);

        if (url.pathname.endsWith('/search')) {
            const query = url.searchParams.get('q');

            if (query !== origin && query !== destination) {
                return Response.json([]);
            }

            const isOrigin = query === origin;

            return Response.json([{
                display_name: query,
                lat: isOrigin ? '15.8790471' : '15.8922602',
                lon: isOrigin ? '120.6024718' : '120.6329713'
            }]);
        }

        if (url.pathname.includes('/route/v1/driving/')) {
            return Response.json({
                code: 'Ok',
                routes: [{
                    distance: 5354,
                    duration: 528,
                    geometry: {
                        type: 'LineString',
                        coordinates: [
                            [120.6024718, 15.8790471],
                            [120.6329713, 15.8922602]
                        ]
                    }
                }]
            });
        }

        throw new Error('Unexpected external request.');
    };

    const { default: pool } = await import('../src/db/pool.js');

    let server;
    let ownerId;
    let databaseVerified = false;

    try {
        const [database] = await pool.query(
            'SELECT DATABASE() AS db'
        );

        assert.equal(
            database[0].db,
            'cs08_fare_tracking_member2'
        );

        databaseVerified = true;

        const { default: app } = await import('../src/app.js');

        const { calculateFare } = await import(
            '../src/services/fareService.js'
        );

        // Use an available temporary port.
        server = app.listen(0, '127.0.0.1');

        await once(server, 'listening');

        const baseUrl =
            `http://127.0.0.1:${server.address().port}/api/fares`;

        const [passengers] = await pool.execute(`
            SELECT id FROM users
            WHERE role = 'passenger'
            ORDER BY id LIMIT 2
        `);

        const [admins] = await pool.execute(`
            SELECT id FROM users
            WHERE role = 'admin'
            LIMIT 1
        `);

        assert.ok(passengers.length >= 2);
        assert.ok(admins.length > 0);

        ownerId = passengers[0].id;

        const createToken = id => jwt.sign(
            { id },
            process.env.JWT_SECRET,
            {
                algorithm: 'HS256',
                expiresIn: '5m'
            }
        );

        const ownerToken = createToken(ownerId);
        const otherToken = createToken(passengers[1].id);
        const adminToken = createToken(admins[0].id);

        // Send real HTTP requests to the test server.
        async function request(
            method, path, token, expected, body
        ) {
            const headers = {};

            if (token) {
                headers.Authorization = `Bearer ${token}`;
            }

            if (body !== undefined) {
                headers['Content-Type'] = 'application/json';
            }

            const response = await originalFetch(
                baseUrl + path,
                {
                    method,
                    headers,
                    body: body === undefined
                        ? undefined
                        : JSON.stringify(body),
                    signal: AbortSignal.timeout(15000)
                }
            );

            const data = await response.json();

            assert.equal(
                response.status,
                expected,
                JSON.stringify(data)
            );

            return data;
        }

        await t.test('Authentication protection', async () => {
            await request('GET', '', null, 401);
            await request('GET', '', 'invalid-token', 401);
            await request('POST', '', null, 401, {});
            await request('DELETE', '/0', null, 401);
        });

        await t.test('Input validation', async () => {
            await request(
                'POST', '', ownerToken, 400,
                { destination }
            );

            await request(
                'POST', '', ownerToken, 400,
                { origin, destination: origin }
            );

            await request(
                'POST', '', ownerToken, 400,
                {
                    origin,
                    destination,
                    discount_type: 'invalid'
                }
            );

            await request(
                'GET', '/abc', ownerToken, 400
            );

            await request(
                'DELETE', '/0', ownerToken, 400
            );
        });

        const body = {
            origin,
            destination,
            discount_type: 'student',
            total_fare: -999,
            distance_km: -999,
            user_id: passengers[1].id
        };

        let saved;

        await t.test('Secure fare creation', async () => {
            saved = await request(
                'POST', '', ownerToken, 201, body
            );

            assert.ok(saved.fare_id);
            assert.ok(saved.route_id);
            assert.equal(saved.fare.user_id, ownerId);
            assert.equal(saved.route.distance_km, 5.354);

            const [fares] = await pool.execute(
                'SELECT * FROM fare_calculations WHERE id = ?',
                [saved.fare_id]
            );

            assert.equal(fares.length, 1);
            assert.equal(fares[0].user_id, ownerId);

            const [settings] = await pool.execute(
                'SELECT * FROM fare_settings WHERE id = ?',
                [saved.fare_setting_id]
            );

            const expected = calculateFare(
                5.354,
                settings[0],
                'student'
            );

            assert.equal(
                Number(fares[0].total_fare),
                expected.total_fare
            );

            const [logs] = await pool.execute(`
                SELECT id FROM activity_logs
                WHERE user_id = ?
                AND action = 'FARE_CREATED'
                AND description = ?
            `, [
                ownerId,
                `Saved fare calculation #${saved.fare_id}.`
            ]);

            assert.ok(logs.length > 0);
        });

        assert.ok(saved, 'Fare creation must succeed.');

        const path = '/' + saved.fare_id;

        await t.test('Passenger ownership filtering', async () => {
            const history = await request(
                'GET', '', ownerToken, 200
            );

            assert.ok(history.fares.some(
                fare => fare.id === saved.fare_id
            ));

            assert.ok(history.fares.every(
                fare => fare.user_id === ownerId
            ));

            await request('GET', path, ownerToken, 200);
            await request('GET', path, otherToken, 404);
            await request('DELETE', path, otherToken, 404);
        });

        await t.test('Administrator access', async () => {
            await request(
                'GET', path, adminToken, 200
            );

            const adminHistory = await request(
                'GET', '', adminToken, 200
            );

            assert.ok(adminHistory.fares.some(
                fare => fare.id === saved.fare_id
            ));
        });

        await t.test('Authorized passenger deletion', async () => {
            await request(
                'DELETE', path, ownerToken, 200
            );

            await request(
                'GET', path, ownerToken, 404
            );

            await request(
                'DELETE', path, ownerToken, 404
            );

            const [routes] = await pool.execute(
                'SELECT id FROM route_history WHERE id = ?',
                [saved.route_id]
            );

            assert.equal(routes.length, 1);

            const [logs] = await pool.execute(`
                SELECT id FROM activity_logs
                WHERE user_id = ?
                AND action = 'FARE_DELETED'
                AND description = ?
            `, [
                ownerId,
                `Deleted fare calculation #${saved.fare_id}.`
            ]);

            assert.ok(logs.length > 0);
        });

        await t.test('Authorized administrator deletion', async () => {
            const record = await request(
                'POST', '', ownerToken, 201, body
            );

            const adminPath = '/' + record.fare_id;

            await request(
                'DELETE', adminPath, adminToken, 200
            );

            await request(
                'GET', adminPath, adminToken, 404
            );
        });

    } finally {
        globalThis.fetch = originalFetch;

        try {
            if (server) {
                await new Promise((resolve, reject) => {
                    server.close(error =>
                        error ? reject(error) : resolve()
                    );
                });
            }

            // Remove only routes created by this test.
            // Related fare records use ON DELETE CASCADE.
            if (databaseVerified && ownerId) {
                await pool.execute(`
                    DELETE FROM route_history
                    WHERE user_id = ?
                    AND origin_name = ?
                `, [ownerId, origin]);
            }

        } finally {
            await pool.end();
        }
    }
});
