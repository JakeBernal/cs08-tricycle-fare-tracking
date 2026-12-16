// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 16, 2026
// Shared validation, exact money arithmetic and safe public projections for fare reports.
import { requireId } from './eligibilityPolicy.js';
import { utcIso } from '../utils/timestamps.js';

export class FareReportError extends Error {
    constructor(message, statusCode = 400) {
        super(message);
        this.statusCode = statusCode;
    }
}

export const reportTypes = Object.freeze(['overcharging', 'discount_not_honored', 'incorrect_fare', 'other']);
export const reportStatuses = Object.freeze(['pending_review', 'under_review', 'resolved', 'dismissed', 'withdrawn']);
export const passengerCategories = Object.freeze(['regular', 'student', 'senior', 'pwd']);
export const discountTypes = Object.freeze(['none', 'student', 'senior', 'pwd']);
export const reportStatusLabels = Object.freeze({
    pending_review: 'Pending review',
    under_review: 'Under review',
    resolved: 'Resolved',
    dismissed: 'Dismissed',
    withdrawn: 'Withdrawn'
});
const typeAliases = new Map([
    ['overcharging', 'overcharging'], ['suspected overcharging', 'overcharging'],
    ['discount_not_honored', 'discount_not_honored'], ['applicable discount not honored', 'discount_not_honored'],
    ['incorrect_fare', 'incorrect_fare'], ['incorrect fare charged', 'incorrect_fare'],
    ['other', 'other'], ['other fare-related concern', 'other']
]);

export function requireReportId(value) {
    if (!['string','number'].includes(typeof value) || !/^[1-9]\d{0,9}$/.test(String(value))) throw new FareReportError('Invalid identifier.');
    try { return requireId(Number(value)); }
    catch { throw new FareReportError('Invalid fare report identifier.', 400); }
}

export function parseReportType(value) {
    if (typeof value !== 'string') throw new FareReportError('Choose a valid report type.');
    const type = typeAliases.get(value.trim().toLowerCase());
    if (!type) throw new FareReportError('Choose a valid report type.');
    return type;
}

// Both report DECIMAL types have ten digits in total. Operate exclusively
// on bounded integers, including when the actual charge is below the estimate.
function parseFixed(value, decimals, label) {
    if (typeof value !== 'string' && typeof value !== 'number') throw new FareReportError(label + ' must be a valid amount.');
    if (typeof value === 'number' && !Number.isFinite(value)) throw new FareReportError(label + ' must be a valid amount.');
    const text = String(value).trim();
    if (text === '') throw new FareReportError(label + ' is required.');
    const match = /^(\d+)(?:\.(\d+))?$/.exec(text);
    if (!match) throw new FareReportError(label + ' must be a valid amount.');
    let fraction = match[2] || '';
    if (fraction.length > decimals) throw new FareReportError(label + ' supports at most ' + decimals + ' decimal places.');
    fraction = fraction.padEnd(decimals, '0');
    const whole = Number(match[1]);
    if (!Number.isSafeInteger(whole)) throw new FareReportError(label + ' is too large.');
    const scale = 10 ** decimals;
    const scaled = whole * scale + Number(fraction || 0);
    if (!Number.isSafeInteger(scaled) || scaled > 9999999999) throw new FareReportError(label + ' is too large.');
    return scaled;
}

function formatFixed(scaled, decimals) {
    const negative = scaled < 0;
    const absolute = Math.abs(scaled);
    const scale = 10 ** decimals;
    const whole = Math.floor(absolute / scale);
    const fraction = String(absolute % scale).padStart(decimals, '0');
    return (negative ? '-' : '') + whole + (decimals ? '.' + fraction : '');
}

const parseMoney = (value, label) => parseFixed(value, 2, label);
export const formatMoney = cents => formatFixed(cents, 2);
export const formatDistance = thousandths => formatFixed(thousandths, 3);

export function validateActualFare(value) {
    const cents = parseMoney(value, 'Actual fare charged');
    if (cents <= 0) throw new FareReportError('Actual fare charged must be greater than zero.');
    return cents;
}

function textValue(value, label, { required = false, min = 0, max = 255, multiline = false } = {}) {
    if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
        if (required) throw new FareReportError(label + ' is required.');
        return null;
    }
    if (typeof value !== 'string') throw new FareReportError(label + ' must be text.');
    const trimmed = value.trim();
    const control = multiline ? /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/ : /[\x00-\x1f\x7f]/;
    if (control.test(trimmed)) throw new FareReportError(label + ' contains unsupported characters.');
    if (trimmed.length < min || trimmed.length > max) {
        throw new FareReportError(label + (min > 0 ? ` must be ${min} to ${max} characters.` : ` must be at most ${max} characters.`));
    }
    return trimmed;
}

export function validateIncidentAt(value, now = Date.now()) {
    if (typeof value !== 'string') throw new FareReportError('Incident date and time is required.');
    const input = value.trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/.exec(input);
    if (!match) throw new FareReportError('Enter a valid incident date and time.');
    const [, year, month, day, hour, minute, second = '00', millis = '0', zone] = match;
    const y = Number(year), mo = Number(month), d = Number(day), h = Number(hour), mi = Number(minute), s = Number(second);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) throw new FareReportError('Enter a valid incident date and time.');
    const calendar = new Date(Date.UTC(y, mo - 1, d));
    if (calendar.getUTCFullYear() !== y || calendar.getUTCMonth() !== mo - 1 || calendar.getUTCDate() !== d) throw new FareReportError('Enter a valid incident date and time.');
    const offset = zone || '+08:00';
    const normalized = `${year}-${month}-${day}T${hour}:${minute}:${second}.${millis.padEnd(3, '0')}${offset}`;
    const ms = Date.parse(normalized);
    if (!Number.isFinite(ms) || !Number.isFinite(new Date(ms).getTime())) throw new FareReportError('Enter a valid incident date and time.');
    if (ms > now || new Date(ms).getUTCFullYear() < 1000) throw new FareReportError('Enter a valid incident date and time that is not in the future.');
    return ms;
}

export function validateDescription(value) {
    return textValue(value, 'Detailed description', { required: true, min: 10, max: 4000, multiline: true });
}

export function optionalText(value, label, max) {
    return textValue(value, label, { max });
}

export function normalizedSnapshot(fare, user) {
    if (Number(fare.user_id) !== user.id || Number(fare.route_owner) !== user.id) throw new FareReportError('Saved fare not found.', 404);
    if (!discountTypes.includes(fare.discount_type)) throw new FareReportError('Saved fare discount is invalid.', 503);
    const discount_type = fare.discount_type;
    const passenger_category = discount_type === 'none' ? 'regular' : discount_type;
    const base_fare = parseMoney(fare.base_fare, 'Saved base fare');
    const additional_charge = parseMoney(fare.additional_charge, 'Saved additional charge');
    const subtotal = parseMoney(fare.subtotal, 'Saved subtotal');
    const discount_amount = parseMoney(fare.discount_amount, 'Saved discount');
    const estimated_fare = parseMoney(fare.total_fare, 'Saved estimate');
    const distance_km = parseFixed(fare.distance_km, 3, 'Distance');
    const fareSettingId = requireId(Number(fare.fare_setting_id));
    return {
        fare_id: requireId(Number(fare.id)),
        fare_setting_id: fareSettingId,
        passenger_name: textValue(user.name, 'Passenger name', { required: true, max: 100 }),
        passenger_email: textValue(user.email, 'Passenger email', { required: true, max: 150 }),
        passenger_category,
        origin_name: textValue(fare.origin_name, 'Origin', { required: true, max: 255 }),
        destination_name: textValue(fare.destination_name, 'Destination', { required: true, max: 255 }),
        distance_km,
        discount_type,
        base_fare, additional_charge, subtotal, discount_amount,
        minimum_fare_applied: [true, 1, '1'].includes(fare.minimum_fare_applied) ? 1 : 0,
        estimated_fare
    };
}

// Only incident details cross the trust boundary. No client copies of the
// account, original fare, status or computed difference are accepted.
const inputFields = new Set(['fare_id','report_type','actual_fare','incident_at','description',
    'incident_location','plate_number','body_number','declaration_accepted','evidence']);

export function validateReportPayload(body, trusted, now = Date.now()) {
    if (!body || typeof body !== 'object') throw new FareReportError('Report details are required.');
    if (Object.keys(body).some(key=>!inputFields.has(key))) throw new FareReportError('Only incident details and a saved fare ID may be submitted.');
    if (body.declaration_accepted !== true) throw new FareReportError('You must confirm the fare report declaration before submitting.');
    const report_type = parseReportType(body.report_type);
    const actual_fare = validateActualFare(body.actual_fare);
    const incident_at = validateIncidentAt(body.incident_at, now);
    const description = validateDescription(body.description);
    const incident_location = optionalText(body.incident_location, 'Incident location', 255);
    const plate_number = optionalText(body.plate_number, 'Plate number', 30);
    const body_number = optionalText(body.body_number, 'Body number', 30);
    const difference_amount = actual_fare - trusted.estimated_fare;
    return {
        report_type, actual_fare, difference_amount,
        incident_at: new Date(incident_at).toISOString().replace('T', ' ').slice(0, 23),
        description, incident_location, plate_number, body_number,
        declaration_accepted: 1
    };
}

export function adminFeedback(value, required) {
    return textValue(value,'Feedback or reason',{required,min:5,max:1000,multiline:true});
}

const booleanValue = value => [true, 1, '1'].includes(value);
const amountOrNull = value => value == null ? null : Number(value);
const stamp = value => utcIso(value);

export function publicReport(row) {
    if (!row) return null;
    return {
        id: Number(row.id),
        reference: row.reference,
        fare_id: row.fare_id == null ? null : Number(row.fare_id),
        source_fare_id: Number(row.source_fare_id),
        fare_setting_id: row.fare_setting_id == null ? null : Number(row.fare_setting_id),
        saved_fare_linked: row.fare_id != null,
        report_type: row.report_type,
        passenger_name: row.passenger_name,
        passenger_email: row.passenger_email,
        passenger_category: row.passenger_category,
        origin_name: row.origin_name,
        destination_name: row.destination_name,
        distance_km: amountOrNull(row.distance_km),
        discount_type: row.discount_type,
        base_fare: amountOrNull(row.base_fare),
        additional_charge: amountOrNull(row.additional_charge),
        subtotal: amountOrNull(row.subtotal),
        discount_amount: amountOrNull(row.discount_amount),
        minimum_fare_applied: booleanValue(row.minimum_fare_applied),
        estimated_fare: amountOrNull(row.estimated_fare),
        actual_fare: amountOrNull(row.actual_fare),
        difference_amount: amountOrNull(row.difference_amount),
        incident_at: stamp(row.incident_at),
        incident_location: row.incident_location ?? null,
        plate_number: row.plate_number ?? null,
        body_number: row.body_number ?? null,
        description: row.description,
        declaration_accepted: booleanValue(row.declaration_accepted),
        status: row.status,
        status_label: reportStatusLabels[row.status] || row.status,
        revision: Number(row.revision),
        admin_feedback: row.admin_feedback ?? null,
        created_at: stamp(row.created_at),
        updated_at: stamp(row.updated_at),
        closed_at: stamp(row.closed_at)
    };
}

export function publicEvidence(row) {
    if (!row) return null;
    return {
        id: Number(row.id), mime_type: row.mime_type, byte_size: Number(row.byte_size),
        width: Number(row.width), height: Number(row.height), validation_status: row.validation_status,
        created_at: stamp(row.created_at), purged_at: stamp(row.purged_at)
    };
}

export function publicEvent(row, { admin = false } = {}) {
    return {
        id: Number(row.id), event_type: row.event_type, from_status: row.from_status ?? null,
        to_status: row.to_status ?? null, note: row.note ?? null,
        evidence_id: row.evidence_id == null ? null : Number(row.evidence_id),
        created_at: stamp(row.created_at),
        ...(admin ? { actor: { id: Number(row.actor_id), name: row.actor_name || 'Account unavailable', role: row.actor_role } } : {})
    };
}

export function validTransition(from, to) {
    if (to === 'under_review') return from === 'pending_review';
    if (to === 'clarification') return from === 'pending_review' || from === 'under_review';
    if (to === 'resolved') return from === 'under_review';
    if (to === 'dismissed') return from === 'pending_review' || from === 'under_review';
    if (to === 'withdrawn') return from === 'pending_review';
    return false;
}
