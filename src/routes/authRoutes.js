// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 5, 2026
// Description: Authentication API routes

import express from 'express';
import { loginLimit, registrationLimit, accountLoginLimit, authGlobalLimit, createConcurrencyLimit } from '../middleware/rateLimit.js';
import {
    register,
    login
} from '../controllers/authController.js';

const router = express.Router();
const authSlot = createConcurrencyLimit();
router.use(authGlobalLimit);

router.post('/register', registrationLimit, authSlot(register));
router.post('/login', loginLimit, accountLoginLimit, authSlot(login));

export default router;
