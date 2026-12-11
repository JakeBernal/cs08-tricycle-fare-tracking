// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 11, 2026
// Shared legacy/OSRM sample contracts. No database, environment or provider calls.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { calculateFare } from '../services/fareService.js';

export const SAMPLE_TAG = 'CS08-CLOUD-SAMPLE-v1';
export const coordinate = value => Number(value.toFixed(7));
const categories = ['none', 'student', 'senior', 'pwd'];
const number = i => String(i + 1).padStart(2, '0');

export function legacySamples() {
    return Array.from({ length: 20 }, (_, i) => {
        const distance = i < 4 ? 0 : 1 + i * 0.25;
        return { number: number(i), category: categories[i % 4],
            route: { origin_name: `${SAMPLE_TAG} SIMULATED origin ${number(i)}`,
                destination_name: `${SAMPLE_TAG} SIMULATED destination ${number(i)}`,
                origin_lat: coordinate(16.02), origin_lon: coordinate(120.23),
                destination_lat: coordinate(distance === 0 ? 16.02 : 16.03 + i * 0.001),
                destination_lon: coordinate(distance === 0 ? 120.23 : 120.24),
                distance_km: distance, duration_seconds: Math.round(distance * 180), route_geometry: null } };
    });
}

const fixtureBytes = readFileSync(new URL('./fixtures/lingayen-osrm-v1.json', import.meta.url));
export const FIXTURE_HASH = '2ad5b4867a8c29fcedab9630036014eea5e18b3b9747027a2d97e60555891e4a';
if (createHash('sha256').update(fixtureBytes).digest('hex') !== FIXTURE_HASH) throw new Error('Reviewed OSRM fixture integrity check failed.');
export const routeEvidence = JSON.parse(fixtureBytes);

export function verifiedSamples() {
    if (routeEvidence.routes.length !== 5) throw new Error('Five reviewed OSRM routes are required.');
    return Array.from({ length: 20 }, (_, i) => {
        const evidence = routeEvidence.routes[Math.floor(i / 4)];
        const origin = routeEvidence.geocodes.find(row => row.id === evidence.originId);
        const destination = routeEvidence.geocodes.find(row => row.id === evidence.destinationId);
        const raw = evidence.response.routes?.[0];
        const geometry = raw?.geometry;
        if (evidence.response.code !== 'Ok' || !Number.isFinite(raw?.distance) || raw.distance <= 0 ||
            !Number.isFinite(raw.duration) || raw.duration <= 0 || geometry?.type !== 'LineString' ||
            !Array.isArray(geometry.coordinates) || geometry.coordinates.length < 2 ||
            !geometry.coordinates.every(point => point.length === 2 && point.every(Number.isFinite) && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90)) throw new Error('Invalid reviewed OSRM fixture.');
        return { number: number(i), category: categories[i % 4],
            route: { origin_name: `${SAMPLE_TAG} DEMO ${number(i)}: ${origin.name}`,
                destination_name: `${SAMPLE_TAG} DEMO ${number(i)}: ${destination.name}`,
                origin_lat: coordinate(origin.location.lat), origin_lon: coordinate(origin.location.lon),
                destination_lat: coordinate(destination.location.lat), destination_lon: coordinate(destination.location.lon),
                distance_km: Math.round(raw.distance) / 1000, duration_seconds: Math.round(raw.duration),
                route_geometry: geometry } };
    });
}

export function sampleFare(userId, routeId, settings, sample) {
    const result = calculateFare(sample.route.distance_km, settings, sample.category);
    return { user_id: userId, route_id: routeId, fare_setting_id: settings.id,
        discount_type: sample.category, base_fare: result.base_fare, additional_charge: result.additional_charge,
        subtotal: result.subtotal, discount_amount: result.discount_amount,
        minimum_fare_applied: result.minimum_fare_applied, total_fare: result.total_fare };
}

export function creationLog(userId, sample, legacy = false) {
    return { user_id: userId, action: legacy ? 'CLOUD_SAMPLE_SIMULATED' : 'CLOUD_SAMPLE_OSRM',
        description: legacy ? `${SAMPLE_TAG} DEMO simulated route/fare ${sample.number}; synthetic distance, not OSRM measured.`
            : `${SAMPLE_TAG} DEMO OSRM route/fare ${sample.number}; driving estimate, not an actual trip.` };
}

export function sameGeometry(stored, expected) {
    try { return isDeepStrictEqual(typeof stored === 'string' ? JSON.parse(stored) : stored, expected); }
    catch { return false; }
}
