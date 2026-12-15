// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
import { documentLimits } from '../services/documentStorage.js';
import { stagingRuntimePolicy, stagingDocumentLimits, syntheticFixtureHashes } from './syntheticStaging.js';
import { registrationPolicy } from './stagingRegistration.js';
import { documentTypes } from '../services/registrationEvidence.js';
import { publicDemoDocuments } from '../services/demoDocuments.js';
export const evidenceRequirements = Object.freeze({
    regular: 'No eligibility document is needed for Regular. You may apply for another category from your profile later.',
    student: 'Upload one: valid School ID or current School Registration Form. Include the enrollment end date.',
    senior: 'Upload one: PSA Birth Certificate, Senior Citizen ID, or valid government-issued ID showing date of birth.',
    pwd: 'Upload a valid PWD ID. Do not submit diagnoses or medical records.'
});
export function eligibilityConfig(env = process.env) {
    const staging = Boolean(stagingRuntimePolicy(env));
    const enabled = env.ELIGIBILITY_ENABLED === 'true' && env.ELIGIBILITY_SYNTHETIC_ONLY === 'true' &&
        ['development', 'test'].includes(env.NODE_ENV) && ['127.0.0.1', '::1'].includes(env.DB_HOST) &&
        (/^trike_(disposable|development)_[a-z0-9_]{1,32}$/.test(env.DB_NAME || '') || env.DB_NAME === 'trike_v2_test');
    const overrides = {};
    for (const [variable, field] of [['ELIGIBILITY_MAX_BYTES','maxBytes'],['ELIGIBILITY_MAX_WIDTH','maxWidth'],['ELIGIBILITY_MAX_HEIGHT','maxHeight'],['ELIGIBILITY_MAX_PIXELS','maxPixels'],['ELIGIBILITY_MAX_FILES','maxFiles']]) {
        if (env[variable] !== undefined && env[variable] !== '') overrides[field] = Number(env[variable]);
    }
    return { enabled: enabled || staging, staging, provider: staging ? 'database' : 'local', syntheticOnly: true,
        registration: registrationPolicy(env),
        syntheticHashes: staging ? syntheticFixtureHashes(env.TRIKE_SYNTHETIC_IMAGE_SHA256) : null,
        environment: staging ? 'synthetic-staging' : env.NODE_ENV, root: env.ELIGIBILITY_STORAGE_ROOT || null,
        limits: staging ? stagingDocumentLimits : documentLimits(overrides), requirements: evidenceRequirements };
}
export function publicEligibilityConfig(config) {
    return { enabled: config.enabled, syntheticOnly: true, uploadsAvailable: config.enabled && (config.provider === 'database' || Boolean(config.root)),
        registration: config.registration || {enabled:true,syntheticOnly:false},
        limits: config.limits, requirements: config.requirements, documentTypes, sampleDocuments: config.enabled&&config.staging ? publicDemoDocuments : [], retentionDays: config.provider === 'database' ? 7 : null,
        message: config.enabled ? 'Use fictional samples from the document library or original approved images. Never upload real identification. A designated administrator reviews each application; TRIKE does not authenticate documents.' : 'Discount verification is unavailable here. Regular registration and existing fare features remain available.' };
}
