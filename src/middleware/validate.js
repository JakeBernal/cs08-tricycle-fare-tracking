// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: Reusable input validation middleware

export function validateBody(validator) {
    return (req, res, next) => {
        const message = validator(req.body || {});

        if (message) {
            return res.status(400).json({
                error: 'Bad Request',
                message,
                statusCode: 400
            });
        }

        next();
    };
}

export const fareFields = [
    'base_fare',
    'included_km',
    'rate_per_km',
    'minimum_fare',
    'student_discount',
    'senior_discount',
    'pwd_discount'
];

export function validateFareSettings(body) {
    for (const field of fareFields) {
        const value = body[field];

        if (
            typeof value !== 'number' ||
            !Number.isFinite(value) ||
            value < 0
        ) {
            return `Invalid value for ${field}.`;
        }

        if (field.endsWith('_discount') && value > 100) {
            return `${field} cannot exceed 100 percent.`;
        }

        const maximum = field === 'included_km'
            ? 99999.999
            : 99999999.99;

        if (value > maximum) {
            return `${field} exceeds the allowed maximum.`;
        }

        const decimals = field === 'included_km' ? 3 : 2;

        if (Number(value.toFixed(decimals)) !== value) {
            return `${field} allows only ${decimals} decimal places.`;
        }
    }

    return null;
}
