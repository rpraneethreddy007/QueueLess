/**
 * Authentication input validation.
 *
 * Validates and normalizes incoming authentication data.
 * This utility does not access the database.
 */

export function validateRegistrationInput(input) {
  // Reject missing, null, or non-object request bodies.
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      isValid: false,
      errors: ["Request body must be a valid object."],
    };
  }

  const errors = [];

  // Read and normalize the full name.
  const fullName =
    typeof input.fullName === "string" ? input.fullName.trim() : "";

  if (!fullName) {
    errors.push("Full name is required.");
  } else if (fullName.length > 120) {
    errors.push("Full name must not exceed 120 characters.");
  }

  // Normalize email to prevent case and whitespace duplicates.
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!email) {
    errors.push("Email is required.");
  } else if (email.length > 255 || !emailPattern.test(email)) {
    errors.push("Enter a valid email address.");
  }

  // Validate password without trimming or modifying it.
  const password = typeof input.password === "string" ? input.password : "";

  if (!password) {
    errors.push("Password is required.");
  } else if (password.length < 12) {
    errors.push("Password must contain at least 12 characters.");
  } else if (Buffer.byteLength(password, "utf8") > 72) {
    errors.push("Password must not exceed 72 bytes.");
  }

  // Return normalized data only when every field is valid.
  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
    };
  }

  return {
    isValid: true,
    data: {
      fullName,
      email,
      password,
    },
  };
}

/**
 * Validates login credentials.
 *
 * Login does not enforce the registration password-length rule.
 * Existing valid accounts must be able to log in with their
 * original password.
 */
export function validateLoginInput(input) {
  // Reject missing, null, or non-object request bodies.
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      isValid: false,
      errors: ["Request body must be a valid object."],
    };
  }

  const errors = [];

  // Normalize email consistently with registration.
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!email) {
    errors.push("Email is required.");
  } else if (email.length > 255 || !emailPattern.test(email)) {
    errors.push("Enter a valid email address.");
  }

  // Do not trim or modify the password.
  const password = typeof input.password === "string" ? input.password : "";

  if (!password) {
    errors.push("Password is required.");
  } else if (Buffer.byteLength(password, "utf8") > 72) {
    errors.push("Password is invalid.");
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
    };
  }

  return {
    isValid: true,
    data: {
      email,
      password,
    },
  };
}
