// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: Administrator-protected routes

import express from 'express';

import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/authorize.js';
import { getDashboard } from '../controllers/adminController.js';

const router = express.Router();

router.get(
    '/dashboard',
    authenticate,
    authorize('admin'),
    getDashboard
);

export default router;
