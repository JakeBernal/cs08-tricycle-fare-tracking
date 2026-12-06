// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 5, 2026
// Description: Express application configuration

import express from 'express';
import { randomUUID } from 'node:crypto';

import { checkDatabaseConnection } from './db/healthCheck.js';

import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';

import {
    notFound,
    errorHandler
} from './middleware/errorHandler.js';

const app = express();

// Disable unnecessary framework information
app.disable('x-powered-by');

// Assign a unique ID to every HTTP request
app.use((req, res, next) => {
    req.requestId = randomUUID();

    res.setHeader('X-Request-ID', req.requestId);

    console.log(
        `[${req.requestId}] ${req.method} ${req.path}`
    );

    next();
});

// Parse incoming JSON request bodies
app.use(express.json({ limit: '100kb' }));

app.use(express.urlencoded({
    extended: false
}));

// API health check
app.get('/api/health', async (req, res) => {
    try {
        await checkDatabaseConnection();

        res.status(200).json({
            status: 'success',
            application: 'CS08 Tricycle Fare Tracking',
            server: 'running',
            database: 'connected'
        });

    } catch {
        res.status(503).json({
            error: 'Service Unavailable',
            message: 'Database connection unavailable.',
            statusCode: 503
        });
    }
});

// Additional API routes will be mounted here.
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);

// Handle unknown endpoints and application errors
app.use(notFound);
app.use(errorHandler);

export default app;
