// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
export const money = value => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(value);
const numeric = ['distance_km','base_fare','additional_charge','subtotal','discount_amount','discounted_fare','minimum_fare','total_fare','discount_rate'];
const coordinate = point => point && Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 && Number.isFinite(point.lon) && Math.abs(point.lon) <= 180 && typeof point.name === 'string';
export function validateCalculation(data, saved = false) {
    const { route, fare } = data || {};
    if (!fare || !route || !numeric.every(key => Number.isFinite(fare[key]) && fare[key] >= 0) ||
        typeof fare.minimum_fare_applied !== 'boolean' || !['none','student','senior','pwd'].includes(fare.discount_type) ||
        !coordinate(route.origin) || !coordinate(route.destination) ||
        !Number.isFinite(route.distance_km) || route.distance_km < 0 ||
        !Number.isFinite(route.duration_minutes) || route.duration_minutes < 0 ||
        route.route_geometry?.type !== 'LineString' || !Array.isArray(route.route_geometry.coordinates) ||
        route.route_geometry.coordinates.length < 2 || !route.route_geometry.coordinates.every(point =>
            Array.isArray(point) && Number.isFinite(point[0]) && Math.abs(point[0]) <= 180 && Number.isFinite(point[1]) && Math.abs(point[1]) <= 90) ||
        (saved && (!Number.isSafeInteger(data.fare_id) || data.fare_id < 1))) {
        throw new Error('The server returned incomplete route or fare details. No estimate can be displayed.');
    }
    return data;
}
export function displayValues(data) {
    const { fare, route } = data;
    return {
        distance: route.distance_km.toLocaleString('en-PH', { maximumFractionDigits: 3 }) + ' km',
        duration: route.duration_minutes + ' min',
        base_fare: money(fare.base_fare), additional_charge: money(fare.additional_charge), subtotal: money(fare.subtotal),
        discount_amount: money(fare.discount_amount) + ' (' + fare.discount_rate + '%)',
        // A display-only difference between server amounts, never a fare calculation.
        minimum_adjustment: fare.minimum_fare_applied ? money(fare.total_fare - fare.discounted_fare) + ' (minimum ' + money(fare.minimum_fare) + ')' : money(0) + ' (not applied)',
        total_fare: money(fare.total_fare)
    };
}
export function changedValues(before, after) {
    const a = displayValues(before), b = displayValues(after);
    return Object.keys(a).filter(key => a[key] !== b[key]).map(key => ({ key, before: a[key], after: b[key] }));
}
export function inputSnapshot(form) {
    return { origin: form.elements.origin.value.trim(), destination: form.elements.destination.value.trim(), discount_type: form.elements.discount_type.value };
}
export function validateInput(input) {
    if (![input.origin, input.destination].every(value => value.length >= 2 && value.length <= 200)) return 'Enter an origin and destination of 2 to 200 characters each.';
    if (input.origin.toLowerCase() === input.destination.toLowerCase()) return 'Origin and destination must be different.';
    if (!['none','student','senior','pwd'].includes(input.discount_type)) return 'Choose a valid discount type.';
    return null;
}
export function calculationError(error) {
    const advice = { 400: 'Check your locations and discount selection.', 404: 'Try a more specific place name, town, or province. A road route may not be available.', 429: 'Too many requests. Wait before submitting again.', 502: 'The location or routing provider is unavailable. Try again later.', 503: 'The service is busy or fare settings are unavailable. Try again later.', 504: 'The provider timed out. Try again later.' };
    return [error.message, advice[error.status]].filter(Boolean).join(' ');
}
