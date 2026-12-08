
// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: John Nicole Adolfo
// Section: IV - BSIT - A
// Responsibility: Member 2 - Transaction Rollback Test
// Date: December 8, 2026

import test from 'node:test';
import assert from 'node:assert/strict';

test('Fare transaction rollback', {
    skip: process.env.RUN_FARE_API_INTEGRATION !== '1'
}, async () => {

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

    // Mock external API responses.
    globalThis.fetch = async (input) => {
        const url = new URL(input);

        if (url.pathname.endsWith('/search')) {
            const origin =
                url.searchParams.get('q') === 'SM City Rosales';

            return Response.json([{
                display_name: origin
                    ? 'SM City Rosales'
                    : 'Rosales Municipal Hall',
                lat: origin ? '15.8790471' : '15.8922602',
                lon: origin ? '120.6024718' : '120.6329713'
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

    let pool;
    let originalGetConnection;
    let testConnection;

    const inserted = {};

    let rollbackCalled = false;
    let commitCalled = false;
    let released = false;
    let receivedError;

    const forcedError = new Error(
        'Simulated failure before transaction commit.'
    );

    try {
        ({ default: pool } = await import('../src/db/pool.js'));

        originalGetConnection = pool.getConnection;

        const { createFare } = await import(
            '../src/controllers/fareController.js'
        );

        const [database] = await pool.query(
            'SELECT DATABASE() AS db'
        );

        assert.equal(
            database[0].db,
            'cs08_fare_tracking_member2'
        );

        const [users] = await pool.execute(`
            SELECT id, role FROM users
            WHERE role = 'passenger'
            ORDER BY id LIMIT 1
        `);

        assert.ok(users.length);

        // Wrap a real MySQL connection.
        pool.getConnection = async function () {
            testConnection =
                await originalGetConnection.call(pool);

            return {
                beginTransaction: () =>
                    testConnection.beginTransaction(),

                execute: async (sql, parameters) => {
                    const result =
                        await testConnection.execute(
                            sql, parameters
                        );

                    const match = sql.match(
                        /INSERT INTO\s+(\w+)/i
                    );

                    if (match) {
                        const table = match[1];

                        inserted[table] =
                            result[0].insertId;

                        if (table === 'activity_logs') {
                            throw forcedError;
                        }
                    }

                    return result;
                },

                commit: async () => {
                    commitCalled = true;

                    throw new Error(
                        'Unexpected commit attempt.'
                    );
                },

                rollback: async () => {
                    await testConnection.rollback();
                    rollbackCalled = true;
                },

                release: () => {
                    if (rollbackCalled) {
                        testConnection.release();
                    } else {
                        // Discard an unsafe connection.
                        testConnection.destroy();
                    }

                    released = true;
                }
            };
        };

        const req = {
            user: users[0],
            body: {
                origin: 'SM City Rosales',
                destination: 'Rosales Municipal Hall',
                discount_type: 'student'
            }
        };

        const res = {
            status() {
                throw new Error(
                    'Unexpected success response.'
                );
            }
        };

        await createFare(req, res, error => {
            receivedError = error;
        });

        pool.getConnection = originalGetConnection;

        assert.equal(receivedError, forcedError);
        assert.equal(commitCalled, false);
        assert.equal(rollbackCalled, true);
        assert.equal(released, true);

        console.log('PASS: Simulated failure handled');
        console.log('PASS: Transaction not committed');
        console.log('PASS: Database rollback executed');
        console.log('PASS: Database connection released');

        // Verify that no incomplete records remain.
        for (const table of [
            'route_history',
            'fare_calculations',
            'activity_logs'
        ]) {
            assert.ok(inserted[table]);

            const [rows] = await pool.execute(
                `SELECT id FROM ${table} WHERE id = ?`,
                [inserted[table]]
            );

            assert.equal(rows.length, 0);

            console.log(
                `PASS: No incomplete record in ${table}`
            );
        }

    } finally {
        globalThis.fetch = originalFetch;

        if (pool && originalGetConnection) {
            pool.getConnection = originalGetConnection;
        }

        if (testConnection && !released) {
            testConnection.destroy();
        }

        if (pool) {
            await pool.end();
        }
    }
});
