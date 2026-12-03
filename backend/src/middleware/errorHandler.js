import { AppError } from "../utils/errors.js";

export function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, "NOT_FOUND"));
}

export function createErrorHandler(config) {
  return function errorHandler(err, _req, res, _next) {
    const statusCode = err instanceof AppError ? err.statusCode : err.status || 500;
    const code = err instanceof AppError ? err.code : "INTERNAL_ERROR";
    const message =
      statusCode >= 500 && config.nodeEnv === "production"
        ? "An unexpected server error occurred."
        : err.message || "An unexpected error occurred.";

    if (statusCode >= 500 && config.nodeEnv !== "test") {
      console.error(`[error] code=${code} status=${statusCode} message=${err.message}`);
    }

    const body = {
      error: {
        code,
        message,
      },
    };
    if (err instanceof AppError && err.details) {
      body.error.details = err.details;
    }

    res.status(statusCode).json(body);
  };
}
