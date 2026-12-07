class ErrorHandler extends Error {
    constructor(message, statusCode = 500) {
        super(message);
        this.statusCode = statusCode;
        Error.captureStackTrace(this, this.constructor);
    }
}

const handleError = (err, res) => {
    const statusCode = err && err.statusCode ? err.statusCode : 500;
    const isUnexpectedServerError = statusCode >= 500 && !(err && err.statusCode);
    if (isUnexpectedServerError) {
        console.error('Unhandled server error:', err);
    }
    const message =
        process.env.NODE_ENV === 'production' && isUnexpectedServerError
            ? 'Internal server error'
            : (err && err.message) || 'Internal server error';
    res.status(statusCode).json({
        success: false,
        statusCode,
        message,
    });
};

module.exports = { ErrorHandler, handleError };
