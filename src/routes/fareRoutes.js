
// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: John Nicole Adolfo
// Section: IV - BSIT - A
// Responsibility: Member 2 - Fare History Routes
// Date: December 7, 2026

import { Router } from 'express';
import { protectFareSave } from '../middleware/saveProtection.js';
import { calculationLimit } from '../middleware/rateLimit.js';

import {
    listFares,
    getFare,
    createFare,
    deleteFare
} from '../controllers/fareController.js';

import {
    authenticate
} from '../middleware/auth.js';

const router = Router();

// All fare endpoints require authentication.
router.use(authenticate);

// Retrieve fare history.
router.get('/', listFares);

// Retrieve a specific fare record.
router.get('/:id', getFare);

// Calculate and save a fare.
router.post('/', calculationLimit, protectFareSave(createFare));

// Delete an authorized fare record.
router.delete('/:id', deleteFare);

export default router;
