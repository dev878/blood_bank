const AppError = require('../errors/AppError');
const { parsePositiveInt } = require('../utils/validators');

/**
 * Middleware factory validating that a route parameter is a strictly positive integer.
 * Stores the parsed integer on req.params[paramName] or req.validatedParams[paramName].
 * @param {string} [paramName='id']
 */
function validateIntParam(paramName = 'id') {
  return (req, _res, next) => {
    const raw = req.params?.[paramName];
    const parsed = parsePositiveInt(raw);
    if (!parsed) {
      return next(AppError.badRequest(`Invalid ${paramName}.`));
    }
    req.validatedParams = req.validatedParams || {};
    req.validatedParams[paramName] = parsed;
    return next();
  };
}

/**
 * Middleware factory validating that req.body is a non-null plain object and contains required fields.
 * @param {string[]} [requiredFields=[]]
 */
function validateBody(requiredFields = []) {
  return (req, _res, next) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return next(AppError.badRequest('Request body must be a JSON object.'));
    }
    for (const field of requiredFields) {
      const value = req.body[field];
      if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
        return next(AppError.badRequest(`${field} is required.`));
      }
    }
    return next();
  };
}

module.exports = {
  validateIntParam,
  validateBody,
};
