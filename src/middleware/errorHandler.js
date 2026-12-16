
// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 5, 2026
// Description: Centralized API error handling
// Updated by: John Nicole Adolfo (adolfojohn29-blip)
// Section: IV - BSIT - A
// Updated: December 8, 2026
// Improvement: Safe external API error responses

import { logRuntimeError } from '../utils/runtimeError.js';

const errorLabels = {
    502: 'Bad Gateway',
    503: 'Service Unavailable',
    504: 'Gateway Timeout'
};

// Only approved messages may be exposed for server errors.
const safeMessages = {
    502: [
        'Invalid location provider response.',
        'Unable to contact the location provider.',
        'Routing provider returned an error.',
        'Invalid routing provider response.',
        'Unable to contact the routing provider.'
    ],
    503: [
        'Another image is being processed. Please wait a moment and try again.',
        'Location service is currently busy.',
        'Routing service is currently busy.',
        'Active fare settings are unavailable.'
    ],
    504: [
        'Location search timed out.',
        'Route calculation timed out.'
    ]
};

export function notFound(req, res) {
    res.status(404).json({
        error: 'Not Found',
        message: 'The requested endpoint does not exist.',
        statusCode: 404
    });
}

export function errorHandler(error, req, res, next) {
    if (res.headersSent) {
        return next(error);
    }

    const requestedStatus =
        error.statusCode || error.status || 500;

    const statusCode =
        Number.isInteger(requestedStatus) &&
        requestedStatus >= 400 &&
        requestedStatus <= 599
            ? requestedStatus
            : 500;

    let message = error.message;
    if (error.type === 'entity.parse.failed') message = 'Invalid JSON request body.';
    if (error.type === 'entity.too.large') message = 'Request body is too large.';

    if (statusCode >= 500) {
        logRuntimeError(error, { requestId: req.requestId, operation: error.runtimeOperation || req.runtimeOperation });

        // Hide unexpected internal error details.
        message = 'An internal server error occurred.';

        // Allow known and safe service messages.
        if (safeMessages[statusCode]?.includes(error.message)) {
            message = error.message;
        }

        // Handle known Nominatim HTTP failures.
        if (
            statusCode === 502 &&
            /^Location provider returned HTTP [1-5]\d{2}\.$/
                .test(error.message)
        ) {
            message = 'Location provider returned an error.';
        }
    }

    res.status(statusCode).json({
        error: errorLabels[statusCode] ||
            (statusCode >= 500
                ? 'Server Error'
                : 'Request Error'),

        message,

        statusCode,
        ...(error.code === 'ACCOUNT_VERIFICATION_REQUIRED' ? {code:error.code} : {})
    });
}
