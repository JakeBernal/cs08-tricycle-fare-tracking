// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: Protected user API routes

import express from 'express';

import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/authorize.js';

import {
    getUsers,
    getUserById
} from '../controllers/userController.js';

const router = express.Router();

router.get(
    '/',
    authenticate,
    authorize('admin'),
    getUsers
);

router.get(
    '/:id',
    authenticate,
    getUserById
);

export default router;
