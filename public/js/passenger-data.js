// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import { apiRequest } from './api.js';
import { verifySession, landingPage, readSession } from './auth.js';
export const categories = { none: 'Regular', student: 'Student', senior: 'Senior Citizen', pwd: 'PWD' };
export const loadedScope = count => 'Based on ' + count + ' loaded records. The API returns at most 100 recent records; these are not lifetime totals.';
export function numeric(value) {
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
    const number = Number(value); return Number.isFinite(number) && number >= 0 ? number : null;
}
export function ownedRecords(records, userId, type = 'fares') {
    if (!Array.isArray(records) || records.length > 100 || records.some(item => !item ||
        numeric(item.user_id) !== userId || !Number.isSafeInteger(numeric(item.id)) || numeric(item.id) < 1 ||
        typeof item.origin_name !== 'string' || typeof item.destination_name !== 'string' ||
        numeric(item.distance_km) === null || (type === 'fares' && numeric(item.total_fare) === null))) {
        throw new Error('The returned records could not be verified for your account. No records are displayed.');
    }
    return records.map(item => ({ ...item, id: Number(item.id), user_id: Number(item.user_id),
        distance_km: numeric(item.distance_km), ...(type === 'fares' ? { total_fare: numeric(item.total_fare) } : {}) }));
}
export function summarize(records) {
    return { count: records.length, amount: records.reduce((sum, item) => sum + Math.round(item.total_fare * 100), 0) / 100,
        distance: records.reduce((sum, item) => sum + item.distance_km, 0) };
}
export function timestamp(value) {
    // mysql2 JSON dates carry an offset. Do not guess a timezone for ambiguous text.
    if (typeof value !== 'string' || !/T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return null;
    const ms = Date.parse(value); return Number.isFinite(ms) ? ms : null;
}
export function philippineTime(value) {
    const ms = timestamp(value); return ms === null ? 'Time unavailable' : new Intl.DateTimeFormat('en-PH', {
        timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short'
    }).format(ms) + ' PHT';
}
export function selectRecords(records, { search = '', discount = '', sort = 'newest' } = {}) {
    const query = search.trim().toLocaleLowerCase();
    return records.filter(item => (!query || (item.origin_name + ' ' + item.destination_name).toLocaleLowerCase().includes(query)) &&
        (!discount || item.discount_type === discount)).sort((a,b) => {
        const comparison = (timestamp(a.created_at) ?? a.id) - (timestamp(b.created_at) ?? b.id);
        return (sort === 'oldest' ? 1 : -1) * (comparison || a.id - b.id);
    });
}
export function storedGeometry(value) {
    try {
        const geometry = typeof value === 'string' ? JSON.parse(value) : value;
        if (geometry?.type !== 'LineString' || !Array.isArray(geometry.coordinates) || geometry.coordinates.length < 2 ||
            !geometry.coordinates.every(point => Array.isArray(point) && Number.isFinite(point[0]) && Math.abs(point[0]) <= 180 &&
                Number.isFinite(point[1]) && Math.abs(point[1]) <= 90)) return null;
        return geometry;
    } catch { return null; }
}
export function historicalRoute(record) {
    const geometry = storedGeometry(record?.route_geometry); if (!geometry) return null;
    const start = geometry.coordinates[0], end = geometry.coordinates.at(-1);
    return { route_geometry: geometry,
        origin: { name: record.origin_name, lat: start[1], lon: start[0] },
        destination: { name: record.destination_name, lat: end[1], lon: end[0] } };
}
export function historicalAmounts(fare) {
    const amount = key => numeric(fare[key]);
    return [['Base fare',amount('base_fare')],['Additional charge',amount('additional_charge')],
        ['Subtotal',amount('subtotal')],['Discount amount',amount('discount_amount')],['Saved estimated total',amount('total_fare')]];
}
export async function requirePassenger({allowPending=false}={}) {
    const requestedId = readSession()?.user.id;
    const user = await verifySession(); if (!user) return null;
    if (user.role !== 'passenger') { window.location.replace(landingPage(user.role)); return null; }
    if (user.id !== requestedId) throw new Error('The verified account did not match your session. Please log in again.');
    if (!allowPending && user.activation?.status === 'pending_verification') { window.location.replace('/dashboard.html#discount-verification'); return null; }
    window.dispatchEvent(new Event('session-updated'));
    return user;
}
export async function loadFares(user) {
    const data = await apiRequest('/api/fares', { authenticated: true }); return ownedRecords(data?.fares, user.id);
}
export async function loadRoutes(user) {
    const data = await apiRequest('/api/routes', { authenticated: true }); return ownedRecords(data?.routes, user.id, 'routes');
}
export function recordError(error) {
    return ({401:'Your session expired. Please log in again.',403:'Access denied. This record is not available to your account.',404:'This record is no longer available. Refresh your saved records.'})[error.status] || error.message || 'Records could not be loaded. Try again.';
}
