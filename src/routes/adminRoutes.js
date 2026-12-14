// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: Administrator-protected routes

import express from 'express';

import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/authorize.js';
import { getDashboard } from '../controllers/adminController.js';
import pool from '../db/pool.js';
import { createAdminPortal } from '../services/adminPortal.js';

const router = express.Router();
const portal=createAdminPortal(pool);
for(const [path,handler]of [['/summary',()=>portal.overview()],['/accounts',req=>portal.users(req.query)],['/accounts/:id',req=>portal.detail(Number(req.params.id))],['/activities',req=>portal.activities(req.query)]])router.get(path,authenticate,authorize('admin'),async(req,res,next)=>{try{res.json(await handler(req));}catch(error){next(error);}});

router.get(
    '/dashboard',
    authenticate,
    authorize('admin'),
    getDashboard
);

export default router;
