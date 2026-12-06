// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: System activity EventEmitter

import { EventEmitter } from 'node:events';
import { writeActivityLog } from './fileLogger.js';
import pool from '../db/pool.js';

const eventBus = new EventEmitter();

eventBus.on('activity', writeActivityLog);

export function publishActivity(userId, action, description) {
    eventBus.emit('activity', {
        userId,
        action,
        description
    });
}

// Record account activity in the database and log file
export async function recordAccountActivity(
    userId,
    action,
    description
) {
    try {
        await pool.execute(
            `INSERT INTO activity_logs
             (user_id, action, description)
             VALUES (?, ?, ?)`,
            [userId, action, description]
        );

        publishActivity(userId, action, description);

    } catch (error) {
        console.error('Activity logging failed:', error.code);
    }
}

export default eventBus;
