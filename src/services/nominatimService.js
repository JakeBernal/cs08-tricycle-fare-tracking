// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: John Nicole Adolfo
// Section: IV - BSIT - A
// Responsibility: Member 2 - Nominatim Integration
// Date: December 7, 2026

import { setTimeout as delay } from 'node:timers/promises';
import { retryDelay } from '../utils/providerBackoff.js';

// Create errors compatible with the Express error handler.
function serviceError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

// Create a configurable geocoding service.
// The fetch function can be replaced during automated tests.
export function createNominatimService({
    baseUrl,
    userAgent,
    timeoutMs = 8000,
    fetchFn = globalThis.fetch,
    requestIntervalMs = 1100
} = {}) {
    const cache = new Map();

    const cacheLifetime = 24 * 60 * 60 * 1000;
    const maximumCacheSize = 500;

    let requestQueue = Promise.resolve();
    let lastRequestTime = 0;
    let pendingRequests = 0;
    let blockedUntil = 0;

    // Format and validate returned location coordinates.
    function formatLocation(place) {
        const latitude = Number(place.lat);
        const longitude = Number(place.lon);

        if (
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            Math.abs(latitude) > 90 ||
            Math.abs(longitude) > 180 ||
            place.lat == null ||
            place.lon == null ||
            String(place.lat).trim() === '' ||
            String(place.lon).trim() === '' ||
            typeof place.display_name !== 'string'
        ) {
            throw serviceError(
                'Invalid coordinates from location provider.',
                502
            );
        }

        return {
            name: place.display_name,
            lat: latitude,
            lon: longitude
        };
    }

    async function performSearch(query) {
        const cacheKey = query.toLowerCase();
        const cached = cache.get(cacheKey);

        // Reuse recently retrieved search results.
        if (
            cached &&
            Date.now() - cached.createdAt < cacheLifetime
        ) {
            return structuredClone(cached.results);
        }

        cache.delete(cacheKey);
        if (Date.now() < blockedUntil) throw serviceError('Location service is currently busy.', 503);

        if (
            !baseUrl ||
            !userAgent ||
            !Number.isInteger(timeoutMs) ||
            timeoutMs <= 0
        ) {
            throw serviceError(
                'Invalid geocoding configuration.',
                500
            );
        }

        // Enforce a delay between external requests.
        const elapsed = Date.now() - lastRequestTime;

        if (elapsed < requestIntervalMs) {
            await delay(requestIntervalMs - elapsed);
        }

        // Build a Philippines-only search URL.
        const url = new URL(
            `${baseUrl.replace(/\/+$/, '')}/search`
        );

        url.searchParams.set('q', query);
        url.searchParams.set('format', 'json');
        url.searchParams.set('countrycodes', 'ph');
        url.searchParams.set('limit', '5');

        lastRequestTime = Date.now();

        try {
            const response = await fetchFn(url, {
                headers: {
                    'User-Agent': userAgent,
                    Accept: 'application/json'
                },
                signal: AbortSignal.timeout(timeoutMs)
            });

            if (!response.ok) {
                if ([429, 503].includes(response.status)) blockedUntil = Date.now() + retryDelay(response);
                throw serviceError(
                    `Location provider returned HTTP ${response.status}.`,
                    502
                );
            }

            const data = await response.json();

            if (!Array.isArray(data)) {
                throw serviceError(
                    'Invalid location provider response.',
                    502
                );
            }

            // Convert API results into simpler objects.
            const results = data.map(formatLocation);

            // Limit cache memory usage.
            if (cache.size >= maximumCacheSize) {
                const oldestKey = cache.keys().next().value;
                cache.delete(oldestKey);
            }

            cache.set(cacheKey, {
                results,
                createdAt: Date.now()
            });

            return structuredClone(results);

        } catch (error) {
            if (error.statusCode) {
                throw error;
            }

            if (
                error.name === 'TimeoutError' ||
                error.name === 'AbortError'
            ) {
                throw serviceError(
                    'Location search timed out.',
                    504
                );
            }

            throw serviceError(
                'Unable to contact the location provider.',
                502
            );
        }
    }

    async function searchLocations(query) {
        if (
            typeof query !== 'string' ||
            query.trim().length < 2 ||
            query.trim().length > 200
        ) {
            throw serviceError(
                'Location must contain 2 to 200 characters.',
                400
            );
        }

        const cleanQuery = query.trim().replace(/\s+/g, ' ');

        // Prevent excessive queued requests.
        if (pendingRequests >= 10) {
            throw serviceError(
                'Location service is currently busy.',
                503
            );
        }

        pendingRequests++;

        // Process requests sequentially.
        const task = requestQueue.then(
            () => performSearch(cleanQuery)
        );

        // A failed request must not stop later requests.
        requestQueue = task.catch(() => {});

        try {
            const results = await task;

            if (results.length === 0) {
                throw serviceError(
                    'No matching Philippine location found.',
                    404
                );
            }

            return results;

        } finally {
            pendingRequests--;
        }
    }

    return { searchLocations };
}

// Shared service instance for the running application.
const nominatimService = createNominatimService({
    baseUrl: process.env.NOMINATIM_BASE_URL,
    userAgent: process.env.NOMINATIM_USER_AGENT,
    timeoutMs: Number(
        process.env.EXTERNAL_API_TIMEOUT_MS || 8000
    )
});

export const searchLocations =
    nominatimService.searchLocations;
