
// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: John Nicole Adolfo
// Section: IV - BSIT - A
// Responsibility: Member 2 - Fare History Routes
// Date: December 7, 2026

import { Router } from 'express';

import {
    listFares,
    getFare
} from '../controllers/fareController.js';

import {
    authenticate
} from '../middleware/auth.js';

const router = Router();

// All fare history endpoints require authentication.
router.use(authenticate);

// Retrieve fare history.
router.get('/', listFares);

// Retrieve a specific fare record.
router.get('/:id', getFare);

export default router;
