/**
 * Centralized API error handling.
 *
 * Converts unexpected application and request-parsing errors
 * into consistent JSON responses without exposing internal details.
 */

/**
 * Handles requests that do not match any registered route.
 */
export function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    error: {
      code: "ROUTE_NOT_FOUND",
      message: "The requested API endpoint was not found.",
    },
  });
}

/**
 * Handles errors forwarded through next(error).
 *
 * Express requires four parameters for error-handling middleware.
 * This middleware must be registered after all routes.
 */
export function errorHandler(error, req, res, next) {
  // If the response has already started, let Express handle the error.
  if (res.headersSent) {
    return next(error);
  }

  // Handle malformed JSON submitted by the client.
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_JSON",
        message: "The request body contains invalid JSON.",
      },
    });
  }

  // Handle request bodies exceeding the configured size limit.
  if (error.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "The request body exceeds the allowed size.",
      },
    });
  }

  // Log unexpected errors on the server for debugging.
  // Never send database errors, stack traces, or internal details
  // to the client.
  console.error(
    `[QueueLess API Error] ${req.method} ${req.originalUrl}`,
    error,
  );

  return res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected server error occurred.",
    },
  });
}
