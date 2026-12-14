// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: John Nicole Adolfo
// Section: IV - BSIT - A
// Responsibility: Member 2 - Route Controller
// Date: December 7, 2026

import { Router } from 'express';
import { calculationLimit } from '../middleware/rateLimit.js';

import {
    calculateRoute,
    listRoutes
} from '../controllers/routeController.js';

import {
    authenticate, optionalAuthenticate
} from '../middleware/auth.js';

const router = Router();

// Public route and fare calculation.
router.post('/calculate', calculationLimit, optionalAuthenticate, calculateRoute);

// Protected route history.
router.get('/', authenticate, listRoutes);

export default router;
