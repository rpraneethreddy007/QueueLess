const TOKEN_REGEX = /^[a-f0-9]{64}$/i;

/**
 * Validates the invitation acceptance request.
 *
 * Only the raw invitation token is accepted. The token is never logged
 * or included in validation error details.
 */
export function validateStaffInvitationAcceptanceInput(input) {
  const errors = [];

  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return {
      isValid: false,
      errors: ["Request body must be an object."],
    };
  }

  const allowedKeys = new Set(["token"]);

  for (const key of Object.keys(input)) {
    if (!allowedKeys.has(key)) {
      errors.push(`Unsupported field: ${key}.`);
    }
  }

  if (typeof input.token !== "string") {
    errors.push("A valid invitation token is required.");
  } else if (!TOKEN_REGEX.test(input.token)) {
    errors.push("A valid invitation token is required.");
  }

  if (errors.length > 0) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    data: {
      token: input.token.toLowerCase(),
    },
  };
}
