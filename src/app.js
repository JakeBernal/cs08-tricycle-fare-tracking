
// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: Express application configuration

import express from 'express';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { publicMapConfig } from './config/mapConfig.js';

// Database health check
import { checkDatabaseConnection } from './db/healthCheck.js';

// API routes
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import routeRoutes from './routes/routeRoutes.js';
import fareRoutes from './routes/fareRoutes.js';

// Error handling middleware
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

// =========================================
// DATABASE AND SERVER HEALTH CHECK
// =========================================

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

// =========================================
// API ROUTES
// =========================================

// Public, explicitly allowlisted tile configuration (never server secrets).
app.get('/api/map/config', (req, res) => res.json(publicMapConfig()));

// Authentication: registration and login
app.use('/api/auth', authRoutes);

// User accounts and protected profiles
app.use('/api/users', userRoutes);

// Public fare settings and administrator updates
app.use('/api/settings', settingsRoutes);

// Administrator dashboard
app.use('/api/admin', adminRoutes);

app.use('/api/routes', routeRoutes);
app.use('/api/fares', fareRoutes);

// Serve only browser-facing files; resolve independently of the launch directory.
const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));
app.use(express.static(publicDirectory, { dotfiles: 'deny' }));

// =========================================
// ERROR HANDLING
// =========================================

// Handle unknown endpoints
app.use(notFound);

// Handle application errors
app.use(errorHandler);

export default app;
