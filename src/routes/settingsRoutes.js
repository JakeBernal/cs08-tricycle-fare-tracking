// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: Fare settings API routes

import express from 'express';

import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/authorize.js';

import {
    validateBody,
    validateFareSettings
} from '../middleware/validate.js';

import {
    getFareSettings,
    updateFareSettings
} from '../controllers/settingsController.js';

const router = express.Router();

router.get('/fares', getFareSettings);

router.put(
    '/fares',
    authenticate,
    authorize('admin'),
    validateBody(validateFareSettings),
    updateFareSettings
);

export default router;
