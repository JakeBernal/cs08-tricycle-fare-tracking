// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 5, 2026
// Description: Database connection health check

import pool from './pool.js';
import { pathToFileURL } from 'node:url';

export function checkDatabaseConnection() {
    let connection;

    return pool.getConnection()
        .then((dbConnection) => {
            connection = dbConnection;

            return connection.query(`
                SELECT
                    DATABASE() AS database_name,
                    VERSION() AS server_version
            `);
        })
        .then(([rows]) => {
            return {
                status: 'connected',
                database: rows[0].database_name,
                version: rows[0].server_version
            };
        })
        .catch((error) => {
            console.error(
                'Database connection failed:',
                error.code || error.message
            );

            throw error;
        })
        .finally(() => {
            if (connection) {
                connection.release();
            }
        });
}

// Run directly when executed from the terminal
if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    checkDatabaseConnection()
        .then((result) => {
            console.log('==============================');
            console.log('CS08 DATABASE HEALTH CHECK');
            console.log('==============================');
            console.log('Status:', result.status);
            console.log('Database:', result.database);
            console.log('MySQL Version:', result.version);
            console.log('==============================');
        })
        .catch(() => {
            process.exitCode = 1;
        })
        .finally(() => pool.end());
}
