/**
 * Validation for owner-managed organization profile updates.
 *
 * Owners may update exactly six profile fields. Slug, approval status,
 * rejection reason, and all other database fields are intentionally excluded.
 */

const ALLOWED_FIELDS = new Set([
  "name",
  "description",
  "category",
  "addressText",
  "contactEmail",
  "timezone",
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidTimeZone(value) {
  if (typeof value !== "string" || value.length === 0 || value.length > 80) {
    return false;
  }

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates a partial organization profile update.
 *
 * @param {unknown} input Request body.
 * @returns {{isValid: boolean, data?: Object, errors?: string[]}}
 */
export function validateOrganizationConfigurationUpdate(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      isValid: false,
      errors: ["Request body must be a valid object."],
    };
  }

  const errors = [];
  const inputKeys = Object.keys(input);

  for (const key of inputKeys) {
    if (!ALLOWED_FIELDS.has(key)) {
      errors.push(`The field '${key}' cannot be updated.`);
    }
  }

  if (inputKeys.length === 0) {
    errors.push("Provide at least one organization field to update.");
  }

  const data = {};

  if (Object.hasOwn(input, "name")) {
    if (typeof input.name !== "string") {
      errors.push("Organization name must be text.");
    } else {
      const name = input.name.trim();

      if (!name) {
        errors.push("Organization name is required.");
      } else if (name.length > 150) {
        errors.push("Organization name must not exceed 150 characters.");
      } else {
        data.name = name;
      }
    }
  }

  if (Object.hasOwn(input, "description")) {
    if (input.description === null) {
      data.description = null;
    } else if (typeof input.description !== "string") {
      errors.push("Organization description must be text or null.");
    } else {
      data.description = input.description.trim() || null;
    }
  }

  if (Object.hasOwn(input, "category")) {
    if (typeof input.category !== "string") {
      errors.push("Organization category must be text.");
    } else {
      const category = input.category.trim();

      if (!category) {
        errors.push("Organization category is required.");
      } else if (category.length > 80) {
        errors.push("Organization category must not exceed 80 characters.");
      } else {
        data.category = category;
      }
    }
  }

  if (Object.hasOwn(input, "addressText")) {
    if (input.addressText === null) {
      data.addressText = null;
    } else if (typeof input.addressText !== "string") {
      errors.push("Organization address must be text or null.");
    } else {
      data.addressText = input.addressText.trim() || null;
    }
  }

  if (Object.hasOwn(input, "contactEmail")) {
    if (input.contactEmail === null) {
      data.contactEmail = null;
    } else if (typeof input.contactEmail !== "string") {
      errors.push("Contact email must be text or null.");
    } else {
      const contactEmail = input.contactEmail.trim().toLowerCase();

      if (!contactEmail) {
        data.contactEmail = null;
      } else if (
        contactEmail.length > 255 ||
        !EMAIL_REGEX.test(contactEmail)
      ) {
        errors.push("Enter a valid contact email address.");
      } else {
        data.contactEmail = contactEmail;
      }
    }
  }

  if (Object.hasOwn(input, "timezone")) {
    if (!isValidTimeZone(input.timezone)) {
      errors.push("Enter a valid IANA time zone.");
    } else {
      data.timezone = input.timezone;
    }
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
    };
  }

  return {
    isValid: true,
    data,
  };
}
