// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: John Nicole Adolfo
// Section: IV - BSIT - A
// Responsibility: Member 2 - OSRM Routing Service
// Date: December 7, 2026

// Phase 2 provider guard: JesseZero2, December 9, 2026.
import { createProviderQueue } from '../utils/providerQueue.js';
import { retryDelay } from '../utils/providerBackoff.js';

// Create errors compatible with Express middleware.
function serviceError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

// Check whether coordinates are valid.
function validCoordinates(lat, lon) {
    return (
        Number.isFinite(lat) &&
        Number.isFinite(lon) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lon) <= 180
    );
}

// Validate a location object.
function validateLocation(location, label) {
    if (
        !location ||
        !validCoordinates(location.lat, location.lon)
    ) {
        throw serviceError(
            `Invalid ${label} coordinates.`,
            400
        );
    }
}

// Validate GeoJSON geometry for the frontend map.
function validGeometry(geometry) {
    return (
        geometry?.type === 'LineString' &&
        Array.isArray(geometry.coordinates) &&
        geometry.coordinates.length >= 2 &&
        geometry.coordinates.every(
            (point) =>
                Array.isArray(point) &&
                validCoordinates(point[1], point[0])
        )
    );
}

// Create a configurable routing service.
export function createOSRMService({
    baseUrl,
    timeoutMs = 8000,
    fetchFn = globalThis.fetch,
    userAgent = 'CS08-Tricycle-Fare-Tracking/1.0'
} = {}) {

    const schedule = createProviderQueue();

    async function performRoute(origin, destination) {
        // Validate both locations.
        validateLocation(origin, 'origin');
        validateLocation(destination, 'destination');

        if (
            origin.lat === destination.lat &&
            origin.lon === destination.lon
        ) {
            throw serviceError(
                'Origin and destination must be different.',
                400
            );
        }

        if (
            !baseUrl ||
            !Number.isInteger(timeoutMs) ||
            timeoutMs <= 0
        ) {
            throw serviceError(
                'Invalid routing configuration.',
                500
            );
        }

        // OSRM requires longitude before latitude.
        const coordinates =
            `${origin.lon},${origin.lat};` +
            `${destination.lon},${destination.lat}`;

        const url = new URL(
            `${baseUrl.replace(/\/+$/, '')}` +
            `/route/v1/driving/${coordinates}`
        );

        url.searchParams.set('overview', 'full');
        url.searchParams.set('geometries', 'geojson');
        url.searchParams.set('steps', 'false');
        url.searchParams.set('alternatives', 'false');

        try {
            const response = await fetchFn(url, {
                headers: {
                    Accept: 'application/json',
                    'User-Agent': userAgent
                },
                signal: AbortSignal.timeout(timeoutMs)
            });

            if ([429, 503].includes(response.status)) {
                const error = serviceError('Routing provider returned an error.', 502);
                error.cooldownMs = retryDelay(response); throw error;
            }
            const data = await response.json();

            // Handle locations without an available route.
            if (
                data?.code === 'NoRoute' ||
                data?.code === 'NoSegment'
            ) {
                throw serviceError(
                    'No available road route was found.',
                    404
                );
            }

            if (!response.ok || data?.code !== 'Ok') {
                throw serviceError(
                    'Routing provider returned an error.',
                    502
                );
            }

            const route = data.routes?.[0];

            if (
                !route ||
                !Number.isFinite(route.distance) ||
                route.distance < 0 ||
                !Number.isFinite(route.duration) ||
                route.duration < 0 ||
                !validGeometry(route.geometry)
            ) {
                throw serviceError(
                    'Invalid routing provider response.',
                    502
                );
            }

            // Convert meters to kilometers.
            const distanceKm =
                Math.round(route.distance) / 1000;

            const durationSeconds =
                Math.round(route.duration);

            return {
                origin,
                destination,
                distance_km: distanceKm,
                duration_seconds: durationSeconds,
                duration_minutes:
                    Math.round(durationSeconds / 60),
                route_geometry: route.geometry
            };

        } catch (error) {
            if (error.statusCode) {
                throw error;
            }

            if (
                error.name === 'TimeoutError' ||
                error.name === 'AbortError'
            ) {
                throw serviceError(
                    'Route calculation timed out.',
                    504
                );
            }

            throw serviceError(
                'Unable to contact the routing provider.',
                502
            );
        }
    }

    async function getRoute(origin, destination) {
        validateLocation(origin, 'origin');
        validateLocation(destination, 'destination');
        const key = `${origin.lon},${origin.lat};${destination.lon},${destination.lat}`;
        const result = await schedule(key, () => performRoute(origin, destination));
        // Names belong to this caller, even when coordinates hit the route cache.
        return { ...result, origin: { ...origin }, destination: { ...destination } };
    }

    return { getRoute };
}

// Shared routing service for the application.
const osrmService = createOSRMService({
    baseUrl: process.env.OSRM_BASE_URL,
    userAgent: process.env.OSRM_USER_AGENT || process.env.NOMINATIM_USER_AGENT ||
        'CS08-Tricycle-Fare-Tracking/1.0',
    timeoutMs: Number(
        process.env.EXTERNAL_API_TIMEOUT_MS || 8000
    )
});

export const getRoute = osrmService.getRoute;
