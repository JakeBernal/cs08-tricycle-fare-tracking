
// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: Express application configuration

import express from 'express';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { publicMapConfig } from './config/mapConfig.js';
import { runtimeConfig } from './config/security.js';
import { createBrowserOriginPolicy } from './middleware/browserOrigin.js';

// Database health check
import { checkDatabaseConnection } from './db/healthCheck.js';

// API routes
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import routeRoutes from './routes/routeRoutes.js';
import fareRoutes from './routes/fareRoutes.js';
import { createEligibilityRouters } from './routes/eligibilityRoutes.js';
import { createFareReportRouters } from './routes/fareReportRoutes.js';
import pool from './db/pool.js';
import { authenticate } from './middleware/auth.js';

// Error handling middleware
import {
    notFound,
    errorHandler
} from './middleware/errorHandler.js';

const app = express();
app.set('trust proxy', runtimeConfig().trustProxy);

// Disable unnecessary framework information
app.disable('x-powered-by');
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' https://unpkg.com; style-src 'self' 'unsafe-inline' https://unpkg.com; img-src 'self' data: blob: https:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    if (process.env.NODE_ENV === 'production' && req.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
    next();
});

// Assign a unique ID to every HTTP request
app.use((req, res, next) => {
    req.requestId = randomUUID();

    res.setHeader('X-Request-ID', req.requestId);

    console.log(
        `[${req.requestId}] ${req.method} ${req.path}`
    );

    next();
});

// API-only CORS grants are explicit and empty by default. Security headers and
// request IDs also apply to preflight; actual requests retain all route controls.
app.use('/api', createBrowserOriginPolicy());

// Authenticate before parsing the larger, optional report image.
const reports = createFareReportRouters({database:pool,authenticate});
app.use('/api/reports',reports.passenger);
app.use('/api/admin/reports',reports.admin);
// One bounded synthetic image in registration JSON (base64 overhead included).
// All other JSON endpoints retain the original 100 KiB ceiling.
app.use('/api/auth/register',express.json({limit:'800kb'}));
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
const eligibilityRoutes = createEligibilityRouters({ database: pool, authenticate });
app.use('/api/eligibility', eligibilityRoutes.passenger);
app.use('/api/admin/eligibility', eligibilityRoutes.admin);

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
