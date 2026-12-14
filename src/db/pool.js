// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 5, 2026
// Description: MySQL connection pool

import mysql from 'mysql2/promise';
import { dbConfig } from '../config/env.js';
import { stagingRuntimePolicy, verifiedRuntimePool } from '../config/syntheticStaging.js';

// Create reusable database connections
const stagingPolicy = stagingRuntimePolicy();
const rawPool = mysql.createPool({
    ...(stagingPolicy?.connection || dbConfig),
    waitForConnections: true,
    connectionLimit: stagingPolicy ? 2 : 10,
    queueLimit: 50,
    connectTimeout: 10000
});

export default stagingPolicy ? verifiedRuntimePool(rawPool, stagingPolicy) : rawPool;
