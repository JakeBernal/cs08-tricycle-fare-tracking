// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 5, 2026
// Description: Application server entry point

import app from './app.js';
import pool from './db/pool.js';
import { runtimeConfig } from './config/security.js';

import {
    checkDatabaseConnection
} from './db/healthCheck.js';

const { port: PORT, host: HOST } = runtimeConfig();

// Start server after verifying database connection
async function startServer() {
    try {
        if (
            !Number.isInteger(PORT) ||
            PORT < 1 ||
            PORT > 65535
        ) {
            throw new Error('Invalid server port.');
        }

        const database = await checkDatabaseConnection();

        const server = app.listen(PORT, HOST, () => {
            console.log('====================================');
            console.log('CS08 TRICYCLE FARE TRACKING');
            console.log('====================================');
            console.log('Server: Running');
            console.log(`URL: http://${HOST}:${PORT}`);
            console.log(`Database: ${database.database}`);
            console.log('Database Status: Connected');
            console.log(`Environment: ${process.env.NODE_ENV}`);
            console.log('====================================');
        });

        server.on('error', async (error) => {
            console.error('Server error:', error.message);
            await pool.end();
            process.exitCode = 1;
        });

        let stopping = false;
        const stop = () => {
            if (stopping) return;
            stopping = true;
            const deadline = setTimeout(() => process.exit(1), 15000);
            deadline.unref();
            server.close(async () => { await pool.end(); clearTimeout(deadline); });
        };
        process.once('SIGTERM', stop);
        process.once('SIGINT', stop);

    } catch (error) {
        console.error('Startup failed:', error.message);

        await pool.end();

        process.exitCode = 1;
    }
}

startServer();
