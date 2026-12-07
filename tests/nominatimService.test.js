// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: Enter your full name
// Section: Enter your section
// Responsibility: Member 2 - Nominatim Testing
// Date: December 7, 2026

import test from 'node:test';
import assert from 'node:assert/strict';

import {
    createNominatimService
} from '../src/services/nominatimService.js';

// Fictional test response, not verified geographic data.
const sampleLocation = {
    display_name: 'Sample Location, Pangasinan, Philippines',
    lat: '15.88',
    lon: '120.63'
};

// Create an isolated service with a mocked HTTP client.
function createTestService(fetchFn) {
    return createNominatimService({
        baseUrl: 'https://example.invalid',
        userAgent: 'CS08-Automated-Test/1.0',
        timeoutMs: 100,
        requestIntervalMs: 0,
        fetchFn
    });
}

function successfulResponse(data) {
    return {
        ok: true,
        status: 200,
        json: async () => data
    };
}

test('Successful location search returns coordinates', async () => {
    const service = createTestService(
        async () => successfulResponse([sampleLocation])
    );

    const results = await service.searchLocations('Sample');

    assert.equal(results.length, 1);
    assert.equal(results[0].lat, 15.88);
    assert.equal(results[0].lon, 120.63);
    assert.equal(results[0].name, sampleLocation.display_name);
});

test('Search is restricted to the Philippines', async () => {
    const service = createTestService(
        async (url, options) => {
            assert.equal(
                url.searchParams.get('countrycodes'),
                'ph'
            );

            assert.equal(
                url.searchParams.get('q'),
                'Sample Location'
            );

            assert.equal(
                options.headers['User-Agent'],
                'CS08-Automated-Test/1.0'
            );

            assert.ok(options.signal instanceof AbortSignal);

            return successfulResponse([sampleLocation]);
        }
    );

    await service.searchLocations('Sample Location');
});

test('Repeated searches use cached results', async () => {
    let requestCount = 0;

    const service = createTestService(async () => {
        requestCount++;
        return successfulResponse([sampleLocation]);
    });

    await service.searchLocations('Sample');
    await service.searchLocations(' sample ');

    assert.equal(requestCount, 1);
});

test('Concurrent identical searches are not duplicated', async () => {
    let requestCount = 0;

    const service = createTestService(async () => {
        requestCount++;
        return successfulResponse([sampleLocation]);
    });

    await Promise.all([
        service.searchLocations('Sample'),
        service.searchLocations('Sample')
    ]);

    assert.equal(requestCount, 1);
});

test('Empty search input is rejected', async () => {
    const service = createTestService(async () => {
        assert.fail('Invalid input must not call the API');
    });

    await assert.rejects(
        service.searchLocations('   '),
        { statusCode: 400 }
    );
});

test('No matching location returns 404', async () => {
    const service = createTestService(
        async () => successfulResponse([])
    );

    await assert.rejects(
        service.searchLocations('Unknown Location'),
        { statusCode: 404 }
    );
});

test('External HTTP failure is handled', async () => {
    const service = createTestService(async () => ({
        ok: false,
        status: 503
    }));

    await assert.rejects(
        service.searchLocations('Sample'),
        { statusCode: 502 }
    );
});

test('External timeout is handled', async () => {
    const service = createTestService(async () => {
        const error = new Error('Request timed out');
        error.name = 'TimeoutError';
        throw error;
    });

    await assert.rejects(
        service.searchLocations('Sample'),
        { statusCode: 504 }
    );
});

test('Invalid coordinates are rejected', async () => {
    const service = createTestService(
        async () => successfulResponse([
            {
                ...sampleLocation,
                lat: '999'
            }
        ])
    );

    await assert.rejects(
        service.searchLocations('Sample'),
        { statusCode: 502 }
    );
});

test('Failed searches do not block later requests', async () => {
    let requestCount = 0;

    const service = createTestService(async () => {
        requestCount++;

        if (requestCount === 1) {
            throw new Error('Network error');
        }

        return successfulResponse([sampleLocation]);
    });

    await assert.rejects(
        service.searchLocations('First Location'),
        { statusCode: 502 }
    );

    const results = await service.searchLocations(
        'Second Location'
    );

    assert.equal(results.length, 1);
    assert.equal(requestCount, 2);
});
