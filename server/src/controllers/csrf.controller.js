import { generateCsrfToken } from "../middleware/csrf.middleware.js";

// Return a CSRF token associated with the current session.
export function getCsrfToken(req, res) {
  const csrfToken = generateCsrfToken(req);

  res.status(200).json({
    success: true,
    data: {
      csrfToken,
    },
  });
}
