// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: Enter your full name
// Section: Enter your section
// Responsibility: Member 2 - OSRM Automated Testing
// Date: December 7, 2026

import test from 'node:test';
import assert from 'node:assert/strict';

import {
    createOSRMService
} from '../src/services/osrmService.js';

import {
    calculateFare
} from '../src/services/fareService.js';

// Fictional coordinates for offline tests.
const origin = {
    name: 'Sample Origin',
    lat: 15.88,
    lon: 120.63
};

const destination = {
    name: 'Sample Destination',
    lat: 15.90,
    lon: 120.65
};

// Simulated OSRM route response.
const sampleRoute = {
    distance: 3500,
    duration: 600,
    geometry: {
        type: 'LineString',
        coordinates: [
            [120.63, 15.88],
            [120.65, 15.90]
        ]
    }
};

function createTestService(fetchFn) {
    return createOSRMService({
        baseUrl: 'https://example.invalid',
        timeoutMs: 100,
        fetchFn
    });
}

function successfulResponse(route = sampleRoute) {
    return {
        ok: true,
        status: 200,
        json: async () => ({
            code: 'Ok',
            routes: [route]
        })
    };
}

test('Successful route returns distance and duration', async () => {
    const service = createTestService(
        async () => successfulResponse()
    );

    const result = await service.getRoute(
        origin,
        destination
    );

    assert.equal(result.distance_km, 3.5);
    assert.equal(result.duration_seconds, 600);
    assert.equal(result.duration_minutes, 10);
});

test('OSRM URL uses longitude before latitude', async () => {
    const service = createTestService(
        async (url, options) => {
            assert.equal(
                url.pathname,
                '/route/v1/driving/120.63,15.88;120.65,15.9'
            );

            assert.equal(
                url.searchParams.get('geometries'),
                'geojson'
            );

            assert.equal(
                url.searchParams.get('overview'),
                'full'
            );

            assert.ok(
                options.signal instanceof AbortSignal
            );

            return successfulResponse();
        }
    );

    await service.getRoute(origin, destination);
});

test('GeoJSON route geometry is preserved', async () => {
    const service = createTestService(
        async () => successfulResponse()
    );

    const result = await service.getRoute(
        origin,
        destination
    );

    assert.deepEqual(
        result.route_geometry,
        sampleRoute.geometry
    );
});

test('Invalid origin coordinates are rejected', async () => {
    const service = createTestService(async () => {
        assert.fail('Invalid input must not call OSRM');
    });

    await assert.rejects(
        service.getRoute(
            { lat: 999, lon: 120 },
            destination
        ),
        { statusCode: 400 }
    );
});

test('Invalid destination is rejected', async () => {
    const service = createTestService(async () => {
        assert.fail('Invalid input must not call OSRM');
    });

    await assert.rejects(
        service.getRoute(origin, null),
        { statusCode: 400 }
    );
});

test('Identical locations are rejected', async () => {
    const service = createTestService(async () => {
        assert.fail('Identical points must not call OSRM');
    });

    await assert.rejects(
        service.getRoute(origin, origin),
        { statusCode: 400 }
    );
});

test('Unavailable route returns 404', async () => {
    const service = createTestService(async () => ({
        ok: false,
        status: 400,
        json: async () => ({
            code: 'NoRoute'
        })
    }));

    await assert.rejects(
        service.getRoute(origin, destination),
        { statusCode: 404 }
    );
});

test('External HTTP failure is handled', async () => {
    const service = createTestService(async () => ({
        ok: false,
        status: 503,
        json: async () => ({
            code: 'Error'
        })
    }));

    await assert.rejects(
        service.getRoute(origin, destination),
        { statusCode: 502 }
    );
});

test('External timeout is handled', async () => {
    const service = createTestService(async () => {
        const error = new Error('Timeout');
        error.name = 'TimeoutError';
        throw error;
    });

    await assert.rejects(
        service.getRoute(origin, destination),
        { statusCode: 504 }
    );
});

test('Invalid route distance is rejected', async () => {
    const service = createTestService(
        async () => successfulResponse({
            ...sampleRoute,
            distance: -100
        })
    );

    await assert.rejects(
        service.getRoute(origin, destination),
        { statusCode: 502 }
    );
});

test('Invalid route geometry is rejected', async () => {
    const service = createTestService(
        async () => successfulResponse({
            ...sampleRoute,
            geometry: null
        })
    );

    await assert.rejects(
        service.getRoute(origin, destination),
        { statusCode: 502 }
    );
});

test('OSRM distance integrates with fare calculation', async () => {
    const service = createTestService(
        async () => successfulResponse()
    );

    const route = await service.getRoute(
        origin,
        destination
    );

    const settings = {
        base_fare: 15,
        included_km: 1,
        rate_per_km: 5,
        minimum_fare: 15,
        student_discount: 20,
        senior_discount: 20,
        pwd_discount: 20
    };

    const fare = calculateFare(
        route.distance_km,
        settings,
        'student'
    );

    assert.equal(route.distance_km, 3.5);
    assert.equal(fare.subtotal, 27.5);
    assert.equal(fare.discount_amount, 5.5);
    assert.equal(fare.total_fare, 22);
});
