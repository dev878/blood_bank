/**
 * Operational application error with HTTP status code and optional details.
 */
class AppError extends Error {
  constructor(statusCode, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message, details) {
    return new AppError(400, message, details);
  }

  static unauthorized(message = 'Authentication required.') {
    return new AppError(401, message);
  }

  static forbidden(message = 'Forbidden. Insufficient permissions.') {
    return new AppError(403, message);
  }

  static notFound(message = 'Resource not found.') {
    return new AppError(404, message);
  }

  static conflict(message = 'Resource already exists.') {
    return new AppError(409, message);
  }
}

module.exports = AppError;
