// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
import { documentLimits } from '../services/documentStorage.js';
import { stagingRuntimePolicy, stagingDocumentLimits, syntheticFixtureHashes } from './syntheticStaging.js';
import { syntheticRegistrationEmails } from './stagingRegistration.js';
export const evidenceRequirements = Object.freeze({
    regular: 'No eligibility document is needed for Regular. You may apply for another category from your profile later.',
    student: 'Current school ID or accepted current enrollment evidence. Include the enrollment end date for review.',
    senior: 'OSCA ID or accepted alternative evidence of senior-citizen eligibility.',
    pwd: 'Valid government-issued PWD ID or accepted alternative eligibility evidence. Do not submit diagnoses or medical records.'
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
        registration: {enabled: !staging || syntheticRegistrationEmails(env).length>0,syntheticOnly:staging},
        syntheticHashes: staging ? syntheticFixtureHashes(env.TRIKE_SYNTHETIC_IMAGE_SHA256) : null,
        environment: staging ? 'synthetic-staging' : env.NODE_ENV, root: env.ELIGIBILITY_STORAGE_ROOT || null,
        limits: staging ? stagingDocumentLimits : documentLimits(overrides), requirements: evidenceRequirements };
}
export function publicEligibilityConfig(config) {
    return { enabled: config.enabled, syntheticOnly: true, uploadsAvailable: config.enabled && (config.provider === 'database' || Boolean(config.root)),
        registration: config.registration || {enabled:true,syntheticOnly:false},
        limits: config.limits, requirements: config.requirements, retentionDays: config.provider === 'database' ? 7 : null,
        message: config.enabled ? 'Synthetic evidence only. Cloud staging accepts operator-provided fixture files. TRIKE review is not government certification.' : 'Discount verification is disabled here. Existing account and fare features remain available.' };
}
