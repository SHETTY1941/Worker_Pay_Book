class ApiError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} message   shown to the user
   * @param {object} [errors]  field -> message
   * @param {string} [code]    machine-readable reason, e.g. PERIOD_LOCKED
   */
  constructor(statusCode, message, errors, code) {
    super(message);
    this.statusCode = statusCode;
    if (errors) this.errors = errors;
    if (code) this.code = code;
  }

  static badRequest(message, errors) {
    return new ApiError(400, message, errors);
  }

  static notFound(message = 'Not found') {
    return new ApiError(404, message);
  }
}

module.exports = ApiError;
