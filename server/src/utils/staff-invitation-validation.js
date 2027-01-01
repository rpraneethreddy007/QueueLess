/**
 * Validation for staff invitation requests.
 *
 * Invitation emails are normalized before reaching the service because the
 * database requires lowercase, trimmed email addresses.
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateStaffInvitationCreate(body) {
  const errors = {};

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return {
      isValid: false,
      errors: { body: "A valid request body is required." },
    };
  }

  // The invitation endpoint accepts only an email address.
  const unsupportedFields = Object.keys(body).filter(
    (field) => field !== "email",
  );

  if (unsupportedFields.length > 0) {
    errors.body = "Unsupported invitation fields were provided.";
  }

  let email = "";

  if (typeof body.email !== "string") {
    errors.email = "A valid email address is required.";
  } else {
    email = body.email.trim().toLowerCase();

    if (email.length === 0 || email.length > 254 || !EMAIL_REGEX.test(email)) {
      errors.email = "A valid email address is required.";
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data: Object.keys(errors).length === 0 ? { email } : undefined,
  };
}
