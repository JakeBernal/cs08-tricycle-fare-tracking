
// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 5, 2026
// Description: User registration and login

import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import pool from '../db/pool.js';
import { recordAccountActivity } from '../utils/eventBus.js';
import { blockedDemoIdentity, runtimeConfig } from '../config/security.js';
import { eligibilityConfig } from '../config/eligibility.js';
import { registerPassenger } from '../services/passengerRegistration.js';
import { requireRegistration } from '../config/stagingRegistration.js';
import { passengerActivation } from '../services/passengerActivation.js';
import { prepareRegistrationEvidence } from '../services/registrationEvidence.js';

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = runtimeConfig().jwtTtl;
// A process-local random dummy hash equalizes bcrypt work for unknown accounts.
const dummyHash = bcrypt.hashSync('unavailable-account-' + randomUUID(), 10);

if (!JWT_SECRET || JWT_SECRET.length < 32 ||
    JWT_SECRET === 'replace_with_a_long_random_secret_string') {
    throw new Error('A secure JWT secret is required.');
}

// Return consistent API errors
function sendError(res, statusCode, message) {
    return res.status(statusCode).json({
        error: 'Request Error',
        message,
        statusCode
    });
}

// Register a new passenger
export async function register(req, res, next) {
    try {
        const { name, email, password, passenger_category = 'regular' } = req.body || {};
        if(req.body?.declaration_accepted!==true)return sendError(res,400,'Read and accept the Declaration and Agreement before registering.');
        if (!['regular', 'student', 'senior', 'pwd'].includes(passenger_category)) return sendError(res, 400, 'Invalid passenger category.');
        const verificationEnabled = eligibilityConfig().enabled;
        if (!verificationEnabled && passenger_category !== 'regular') return sendError(res, 503, 'Category verification is currently unavailable. You can register as Regular.');

        if (
            typeof name !== 'string' ||
            typeof email !== 'string' ||
            typeof password !== 'string'
        ) {
            return sendError(res, 400, 'All fields are required.');
        }

        const cleanName = name.trim();
        const cleanEmail = email.trim().toLowerCase();
        {
            try { requireRegistration({name:cleanName,email:cleanEmail,acknowledged:req.body.synthetic_acknowledgement}); }
            catch(error) { if(error.statusCode===403)return sendError(res,403,error.message);throw error; }
        }

        if (blockedDemoIdentity(cleanEmail)) return sendError(res, 400, 'This email domain is reserved for demonstration accounts.');

        if (!cleanName || cleanName.length > 100 || /[\x00-\x1f\x7f]/.test(cleanName)) {
            return sendError(res, 400, 'Invalid name.');
        }

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (
            !emailPattern.test(cleanEmail) ||
            cleanEmail.length > 150
        ) {
            return sendError(res, 400, 'Invalid email address.');
        }

        if (
            password.length < 8 ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return sendError(
                res, 400,
                'Password must have at least 8 characters and at most 72 bytes.'
            );
        }

        // Check for an existing email
        const [existing] = await pool.execute(
            'SELECT id FROM users WHERE email = ?',
            [cleanEmail]
        );

        if (existing.length > 0) {
            return sendError(res, 409, 'Email already registered.');
        }

        // Hash password before storing it
        const passwordHash = await bcrypt.hash(password, 10);
        const evidence=verificationEnabled?await prepareRegistrationEvidence(eligibilityConfig(),passenger_category,req.body.evidence):null;

        // Public registration always creates a passenger
        const result = verificationEnabled ? { insertId: await registerPassenger(pool, {
            name: cleanName, email: cleanEmail, passwordHash, category: passenger_category, evidence, declaration:true
        }) } : (await pool.execute(
            `INSERT INTO users
             (name, email, password_hash, role)
             VALUES (?, ?, ?, ?)`,
            [cleanName, cleanEmail, passwordHash, 'passenger']
        ))[0];

        if (!verificationEnabled) await recordAccountActivity(
        result.insertId,
        'USER_REGISTERED',
        'New passenger account registered.'
        );
        return res.status(201).json({
            message: 'Registration successful.',
            user: {
                id: result.insertId,
                name: cleanName,
                email: cleanEmail,
                role: 'passenger',
                passenger_category
            },
            eligibility: { status: evidence?'submitted':'unverified', application_required: passenger_category !== 'regular', submitted:Boolean(evidence) },
            activation: {status:passenger_category==='regular'?'active':'pending_verification',verification_required:passenger_category!=='regular'}
        });

    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return sendError(res, 409, 'Email already registered.');
        }

        next(error);
    }
}

// Authenticate an existing account
export async function login(req, res, next) {
    try {
        const { email, password } = req.body || {};

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            !password ||
            email.trim().length > 150 ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return sendError(res, 400, 'Email and password are required.');
        }

        const cleanEmail = email.trim().toLowerCase();

        const [rows] = await pool.execute(
            `SELECT id, name, email, password_hash, role
             FROM users WHERE email = ?`,
            [cleanEmail]
        );

        const user = rows[0];

        const passwordMatches = await bcrypt.compare(
            password,
            user?.password_hash || dummyHash
        );

        if (!user || !passwordMatches || blockedDemoIdentity(user.email)) {
            return sendError(res, 401, 'Invalid email or password.');
        }
        const activation = await passengerActivation(pool,user,{enabled:eligibilityConfig().enabled});

        // Generate signed authentication token
        const token = jwt.sign(
            {
                id: user.id,
                role: user.role
            },
            JWT_SECRET,
            {
                algorithm: 'HS256',
                expiresIn: JWT_EXPIRES_IN
            }
        );

        await recordAccountActivity(
            user.id,
            'USER_LOGIN',
            'User logged in successfully.'
        );
        
        return res.status(200).json({
            message: 'Login successful.',
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                activation
            }
        });

    } catch (error) {
        next(error);
    }
}
