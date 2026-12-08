
// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: John Nicole Adolfo
// Section: IV - BSIT - A
// Responsibility: Member 2 - Error Handling Tests
// Date: December 8, 2026

import test from 'node:test';
import assert from 'node:assert/strict';

import {
    errorHandler
} from '../src/middleware/errorHandler.js';

// Simulate an Express response.
function handleError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;

    let result;

    const req = {
        requestId: 'test-request'
    };

    const res = {
        headersSent: false,

        status(code) {
            this.statusCode = code;
            return this;
        },

        json(data) {
            result = {
                status: this.statusCode,
                body: data
            };
            return this;
        }
    };

    errorHandler(error, req, res, () => {
        assert.fail('Unexpected next() call.');
    });

    return result;
}

const cases = [
    {
        name: 'Nominatim timeout message is preserved',
        status: 504,
        input: 'Location search timed out.',
        label: 'Gateway Timeout',
        expected: 'Location search timed out.'
    },
    {
        name: 'OSRM timeout message is preserved',
        status: 504,
        input: 'Route calculation timed out.',
        label: 'Gateway Timeout',
        expected: 'Route calculation timed out.'
    },
    {
        name: 'Nominatim HTTP failure is handled',
        status: 502,
        input: 'Location provider returned HTTP 429.',
        label: 'Bad Gateway',
        expected: 'Location provider returned an error.'
    },
    {
        name: 'Routing provider failure is handled',
        status: 502,
        input: 'Routing provider returned an error.',
        label: 'Bad Gateway',
        expected: 'Routing provider returned an error.'
    },
    {
        name: 'Service busy message is preserved',
        status: 503,
        input: 'Location service is currently busy.',
        label: 'Service Unavailable',
        expected: 'Location service is currently busy.'
    },
    {
        name: 'Internal database error is hidden',
        status: 500,
        input: 'Internal database connection details',
        label: 'Server Error',
        expected: 'An internal server error occurred.'
    },
    {
        name: 'Unknown timeout details are hidden',
        status: 504,
        input: 'Private internal timeout details',
        label: 'Gateway Timeout',
        expected: 'An internal server error occurred.'
    },
    {
        name: 'Client validation message is preserved',
        status: 400,
        input: 'Invalid discount type.',
        label: 'Request Error',
        expected: 'Invalid discount type.'
    }
];

for (const item of cases) {
    test(item.name, () => {
        const result = handleError(
            item.status,
            item.input
        );

        assert.equal(result.status, item.status);

        assert.deepEqual(result.body, {
            error: item.label,
            message: item.expected,
            statusCode: item.status
        });
    });
}
