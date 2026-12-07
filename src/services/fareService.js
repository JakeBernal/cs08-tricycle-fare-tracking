// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: Enter your full name
// Section: Enter your section
// Responsibility: Member 2 - Fare Calculation Service
// Date: December 7, 2026

const discountTypes = ['none', 'student', 'senior', 'pwd'];

// Round monetary amounts to two decimal places.
const roundMoney = (amount) =>
    Math.round((amount + Number.EPSILON) * 100) / 100;

// Validate numeric settings, including MySQL decimal strings.
function readSetting(settings, field) {
    const raw = settings[field];

    if (
        typeof raw !== 'number' &&
        (typeof raw !== 'string' || raw.trim() === '')
    ) {
        throw new Error(`Invalid fare setting: ${field}`);
    }

    const value = Number(raw);

    if (!Number.isFinite(value) || value < 0) {
        throw new Error(`Invalid fare setting: ${field}`);
    }

    return value;
}

// Calculate an estimated fare using configurable settings.
export function calculateFare(
    distanceKm,
    settings,
    discountType = 'none'
) {
    // Validate the travel distance.
    if (
        !Number.isFinite(distanceKm) ||
        distanceKm < 0
    ) {
        throw new Error(
            'Distance must be a valid non-negative number.'
        );
    }

    // Validate the selected discount.
    if (!discountTypes.includes(discountType)) {
        throw new Error('Invalid discount type.');
    }

    if (!settings || typeof settings !== 'object') {
        throw new Error('Fare settings are required.');
    }

    // Read configurable fare rules.
    const baseFare = readSetting(settings, 'base_fare');
    const includedKm = readSetting(settings, 'included_km');
    const ratePerKm = readSetting(settings, 'rate_per_km');
    const minimumFare = readSetting(settings, 'minimum_fare');

    const discountRates = {
        none: 0,
        student: readSetting(settings, 'student_discount'),
        senior: readSetting(settings, 'senior_discount'),
        pwd: readSetting(settings, 'pwd_discount')
    };

    // Discount percentages cannot exceed 100%.
    for (const rate of Object.values(discountRates)) {
        if (rate > 100) {
            throw new Error('Discount cannot exceed 100%.');
        }
    }

    // Calculate charges beyond the included distance.
    const additionalKm = Math.max(
        0,
        distanceKm - includedKm
    );

    const additionalCharge = roundMoney(
        additionalKm * ratePerKm
    );

    const subtotal = roundMoney(
        baseFare + additionalCharge
    );

    // Apply the selected passenger discount.
    const discountRate = discountRates[discountType];

    const discountAmount = roundMoney(
        subtotal * discountRate / 100
    );

    const discountedFare = roundMoney(
        subtotal - discountAmount
    );

    // Prevent the fare from falling below the minimum.
    const minimumFareApplied =
        discountedFare < minimumFare;

    const totalFare = roundMoney(
        Math.max(minimumFare, discountedFare)
    );

    if (!Number.isFinite(totalFare)) {
        throw new Error('Calculated fare is too large.');
    }

    // Return an itemized breakdown.
    return {
        distance_km: distanceKm,
        included_km: includedKm,
        additional_km: Math.round(additionalKm * 1000) / 1000,
        rate_per_km: ratePerKm,
        discount_type: discountType,
        discount_rate: discountRate,
        base_fare: baseFare,
        additional_charge: additionalCharge,
        subtotal: subtotal,
        discount_amount: discountAmount,
        discounted_fare: discountedFare,
        minimum_fare: minimumFare,
        minimum_fare_applied: minimumFareApplied,
        total_fare: totalFare
    };
}
