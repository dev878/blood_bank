const AppError = require('../errors/AppError');

function notFoundHandler(_req, res) {
  return res.status(404).json({ error: 'Route not found.' });
}

function mapPgError(err) {
  if (!err || typeof err.code !== 'string') return null;

  switch (err.code) {
    case '23505':
      return { statusCode: 409, message: 'Resource already exists.' };
    case '23503':
      return { statusCode: 400, message: 'Referenced resource does not exist.' };
    case '22P02':
      return { statusCode: 400, message: 'Invalid input syntax.' };
    case '23514':
      return { statusCode: 400, message: 'Input violates data constraints.' };
    default:
      return null;
  }
}

function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError || err?.isOperational) {
    return res.status(err.statusCode || 500).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON payload.' });
  }

  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Payload too large.' });
  }

  const pgMapped = mapPgError(err);
  if (pgMapped) {
    return res.status(pgMapped.statusCode).json({ error: pgMapped.message });
  }

  console.error('[errorHandler] Unhandled error:', err);
  return res.status(500).json({ error: 'Internal server error.' });
}

module.exports = {
  notFoundHandler,
  errorHandler,
  mapPgError,
};
