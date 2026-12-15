// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
import { Router, raw } from 'express';
import { eligibilityConfig, publicEligibilityConfig } from '../config/eligibility.js';
import { createLocalPrivateStore, DocumentError } from '../services/documentStorage.js';
import { createDatabasePrivateStore } from '../services/databaseDocumentStorage.js';
import { createEligibilityService } from '../services/eligibilityService.js';
import { createEligibilityQueries } from '../services/eligibilityQueries.js';
import { EligibilityError, requireId } from '../services/eligibilityPolicy.js';
import { createReviewerMiddleware } from '../middleware/eligibilityAccess.js';
import { createRateLimit } from '../middleware/rateLimit.js';
import { logRuntimeError } from '../utils/runtimeError.js';

export function privateDocumentHeaders(res, mimeType) {
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', 'inline; filename="eligibility-evidence.' + (mimeType === 'image/png' ? 'png' : 'jpg') + '"');
    res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox"); res.setHeader('Referrer-Policy', 'no-referrer');
}
const revision = req => {
    const value = req.get('If-Match');
    if (!/^"[1-9]\d*"$/.test(value || '')) throw new EligibilityError('A quoted application revision is required in If-Match.', 428);
    return requireId(Number(value.slice(1, -1)));
};
export function createEligibilityRouters({ database, authenticate, getConfig = () => eligibilityConfig(), storageFactory = createLocalPrivateStore } = {}) {
    const passenger = Router(), admin = Router(); let storagePromise, storageRoot, activeUploads = 0;
    const config = () => getConfig();
    const databaseStorage = createDatabasePrivateStore({allowedInputHashes: config().staging ? config().syntheticHashes || [] : null,allowDemoSamples:config().staging===true});
    const service = (storage = null) => createEligibilityService({ database, storage: storage || (config().provider === 'database' ? databaseStorage : null), environment: config().environment, syntheticOnly: config().enabled, staging: config().staging === true, limits: config().limits });
    let nextCleanup = 0, cleanupPromise;
    const cleanup = () => {
        if (!cleanupPromise && Date.now() >= nextCleanup) {
            cleanupPromise = service().cleanupStorage().then(() => { nextCleanup = Date.now() + 60000; }).catch(error => {
                logRuntimeError(error,{operation:'eligibility.retention'}); throw error;
            }).finally(() => { cleanupPromise = null; });
        }
        return cleanupPromise;
    };
    if (config().staging && config().provider === 'database') {
        // No paid cron or persistent disk: catch up on startup, while awake,
        // and before protected requests. Expired reads are denied independently.
        cleanup()?.catch(() => {});
        const timer = setInterval(() => { cleanup()?.catch(() => {}); }, 60000);
        timer.unref();
    }
    const queries = () => createEligibilityQueries(database, service());
    const asyncHandler = handler => async (req, res, next) => { try { await handler(req, res); } catch (error) { next(error); } };
    const gate = async (req, res, next) => {
        try {
            if (!config().enabled) throw new EligibilityError('Discount verification is disabled outside the synthetic test environment.', 503);
            const [[version]] = await database.execute(config().provider === 'database' ? "SELECT version FROM schema_migrations_tidb_v1 WHERE version = 4 AND status = 'applied'" : "SELECT version FROM schema_migrations WHERE version = 4 AND status = 'applied'");
            if (!version) throw new Error('Missing schema');
            if (config().staging) {
                // Ordinary accounts may apply. Uploads still require an approved
                // fixture/catalog fingerprint, acknowledgement and private storage.
                await cleanup();
            }
            next();
        } catch (error) {
            logRuntimeError(error,{requestId:req.requestId,operation:'eligibility.gate'});
            res.status(503).json({ error: 'Service Unavailable', message: 'Verification is temporarily unavailable. Please try again later.', statusCode: 503 });
        }
    };
    const storage = async () => {
        const options = config();
        if (options.enabled && options.provider === 'database') return databaseStorage;
        if (!options.enabled || !options.root) throw new EligibilityError('Private synthetic storage is not configured.', 503);
        if (!storagePromise || storageRoot !== options.root) {
            storageRoot = options.root;
            storagePromise = storageFactory({ root: options.root, environment: options.environment, syntheticOnly: true, limits: options.limits }).catch(error => { storagePromise = null; throw error; });
        }
        return storagePromise;
    };
    const id = req => requireId(Number(req.params.id));
    const reviewer = createReviewerMiddleware(database);
    const writes = createRateLimit({ limit: 30, windowMs: 60000, key: req => req.user?.id });
    passenger.get('/config', (req, res) => res.json(publicEligibilityConfig(config())));
    passenger.use(authenticate, gate);
    passenger.get('/me', asyncHandler(async (req, res) => res.json(await queries().summary(req.user.id))));
    passenger.get('/applications', asyncHandler(async (req, res) => res.json(await queries().list(req.user.id, req.query))));
    passenger.get('/applications/:id', asyncHandler(async (req, res) => res.json(await queries().detail(req.user.id, id(req)))));
    passenger.post('/applications', writes, asyncHandler(async (req, res) => res.status(201).json({ application: await service().createApplication({ actorId: req.user.id, category: req.body?.category, enrollmentEndsAt: req.body?.enrollment_ends_at ?? null }) })));
    for (const [path, to] of [['submit','submitted'],['withdraw','withdrawn']]) passenger.post('/applications/:id/' + path, writes, asyncHandler(async (req, res) =>
        res.json({ application: await service().transition({ actorId: req.user.id, applicationId: id(req), expectedRevision: revision(req), to }) })));
    // A single raw JPEG/PNG body avoids multipart parsing and another dependency.
    passenger.post('/applications/:id/documents', writes, async (req, res, next) => {
        if (activeUploads >= (config().staging ? 1 : 2)) return res.status(503).json({ error: 'Service Unavailable', message: 'Document processing is busy.', statusCode: 503 });
        activeUploads++;
        try {
            const expectedRevision = revision(req), applicationId = id(req);
            const detail = await queries().detail(req.user.id, applicationId);
            if (detail.application.status !== 'draft' || detail.application.revision !== expectedRevision) throw new EligibilityError('Reload the current draft before uploading.', 409);
            if (!['image/jpeg','image/png'].includes(req.get('Content-Type'))) throw new EligibilityError('Upload one JPEG or PNG image.', 415);
            if (req.get('X-Synthetic-Evidence') !== 'true') throw new EligibilityError('Only synthetic development evidence is accepted.');
            const name = req.get('X-Document-Name');
            if (!name || name.length > 400) throw new EligibilityError('A simple document filename is required.');
            let filename; try { filename = decodeURIComponent(name); } catch { throw new EligibilityError('Invalid document filename.'); }
            await new Promise((resolve, reject) => raw({ type: ['image/jpeg','image/png'], limit: config().limits.maxBytes })(req, res, error => error ? reject(error) : resolve()));
            const document = await service(await storage()).addDocument({ actorId: req.user.id, applicationId, expectedRevision, bytes: req.body, filename,
                mimeType: req.get('Content-Type'), synthetic: true, expiresAt: req.get('X-Document-Expires') || null,documentType:req.get('X-Document-Type')||null });
            res.status(201).json({ document });
        } catch (error) { next(error); } finally { activeUploads--; }
    });
    passenger.delete('/applications/:id/documents/:documentId', writes, asyncHandler(async (req, res) => res.json(await service(await storage()).removeDocument({
        actorId: req.user.id, applicationId: id(req), documentId: requireId(Number(req.params.documentId)), expectedRevision: revision(req) }))));
    passenger.get('/documents/:id/content', asyncHandler(async (req, res) => {
        const result = await service(await storage()).readDocument({ actorId: req.user.id, documentId: id(req) });
        privateDocumentHeaders(res, result.mimeType); res.send(result.bytes);
    }));
    admin.use(authenticate, gate, reviewer);
    admin.get('/applications', asyncHandler(async (req, res) => res.json(await queries().list(req.user.id, req.query, true))));
    admin.get('/applications/:id', asyncHandler(async (req, res) => res.json(await queries().detail(req.user.id, id(req), true))));
    for (const action of ['decision','revoke']) admin.post('/applications/:id/' + action, writes, asyncHandler(async (req, res) => {
        const to = action === 'revoke' ? 'revoked' : req.body?.decision;
        if (!['approved','rejected','revoked'].includes(to) || (action === 'decision' && to === 'revoked')) throw new EligibilityError('Choose approval or rejection.');
        res.json({ application: await service().transition({ actorId: req.user.id, applicationId: id(req), expectedRevision: revision(req), to,
            reason: req.body?.reason, validFrom: req.body?.valid_from, validUntil: req.body?.valid_until }) });
    }));
    const errors = (error, req, res, next) => {
        if (res.headersSent) return next(error);
        const statusCode = error.type === 'entity.too.large' ? 413 : Number.isInteger(error.statusCode) && error.statusCode >= 400 && error.statusCode < 500 ? error.statusCode : 503;
        if(statusCode>=500)logRuntimeError(error,{requestId:req.requestId,operation:'eligibility.request'});
        let message=error.message;
        if(error.type==='entity.too.large')message='The image is too large. Choose an unchanged sample from the library.';
        else if(statusCode>=500&&!(error instanceof DocumentError&&error.message==='Another image is being processed. Please wait a moment and try again.'))message='Verification is temporarily unavailable. Refresh verification to check whether your last change was saved before trying again.';
        res.status(statusCode).json({ error: 'Request Error', message, statusCode });
    };
    passenger.use(errors); admin.use(errors);
    return { passenger, admin };
}
