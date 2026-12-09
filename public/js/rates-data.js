// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import { money } from './fare-view.js';
const fields = [
    ['base_fare', 'Base fare', money], ['included_km', 'Included distance', n => n.toLocaleString('en-PH', { maximumFractionDigits: 3 }) + ' km'],
    ['rate_per_km', 'Additional rate per kilometer', money], ['minimum_fare', 'Minimum fare', money],
    ['student_discount', 'Student discount', n => n + '%'], ['senior_discount', 'Senior Citizen discount', n => n + '%'],
    ['pwd_discount', 'PWD discount', n => n + '%']
];
export function rateRows(data) {
    const settings = data?.settings;
    if (!settings || !Number.isSafeInteger(settings.id) || settings.id < 1 ||
        !fields.every(([key]) => typeof settings[key] === 'number' && Number.isFinite(settings[key]) && settings[key] >= 0 && (!key.endsWith('_discount') || settings[key] <= 100))) {
        throw new Error('Active fare settings are unavailable.');
    }
    return [['Settings version', String(settings.id)], ...fields.map(([key, label, format]) => [label, format(settings[key])]), ['Regular category', 'No discount']];
}
export function ratesError(error) {
    if (error.status === 404) return 'No active fare settings are available. Please try again later.';
    if (error.status === 429) return 'Too many requests. Wait before refreshing rates.';
    return 'Unable to load active fare settings. Check your connection or try again later.';
}
