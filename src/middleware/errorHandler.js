// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 5, 2026
// Description: Centralized API error handling

export function notFound(req, res) {
    res.status(404).json({
        error: 'Not Found',
        message: 'The requested endpoint does not exist.',
        statusCode: 404
    });
}

export function errorHandler(error, req, res, next) {
    if (res.headersSent) {
        return next(error);
    }

    const statusCode = error.statusCode || error.status || 500;

    if (statusCode >= 500) {
        console.error(
            `[${req.requestId}]`,
            error.message
        );
    }

    res.status(statusCode).json({
        error: statusCode >= 500
            ? 'Server Error'
            : 'Request Error',

        message: statusCode >= 500
            ? 'An internal server error occurred.'
            : error.message,

        statusCode
    });
}
