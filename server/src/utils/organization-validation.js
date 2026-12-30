/**
 * Organization application input validation.
 *
 * Validates and normalizes organization details before
 * passing them to the organization service.
 */

export function validateOrganizationApplication(input) {
  // Reject missing, null, or non-object request bodies.
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      isValid: false,
      errors: ["Request body must be a valid object."],
    };
  }

  const errors = [];

  // Organization name.
  const name = typeof input.name === "string" ? input.name.trim() : "";

  if (typeof input.name !== "string" || !name) {
    errors.push("Organization name is required.");
  } else if (name.length > 150) {
    errors.push("Organization name must not exceed 150 characters.");
  }

  // Organization category.
  const category =
    typeof input.category === "string" ? input.category.trim() : "";

  if (typeof input.category !== "string" || !category) {
    errors.push("Organization category is required.");
  } else if (category.length > 80) {
    errors.push("Organization category must not exceed 80 characters.");
  }

  // Organization description.
  let description = null;

  if (input.description !== undefined && input.description !== null) {
    if (typeof input.description !== "string") {
      errors.push("Organization description must be text.");
    } else {
      description = input.description.trim() || null;
    }
  }

  // Organization address/location.
  let addressText = null;

  if (input.addressText !== undefined && input.addressText !== null) {
    if (typeof input.addressText !== "string") {
      errors.push("Organization address must be text.");
    } else {
      addressText = input.addressText.trim() || null;
    }
  }

  // Organization contact email.
  let contactEmail = null;

  if (input.contactEmail !== undefined && input.contactEmail !== null) {
    if (typeof input.contactEmail !== "string") {
      errors.push("Contact email must be text.");
    } else {
      contactEmail = input.contactEmail.trim().toLowerCase();

      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (
        contactEmail &&
        (contactEmail.length > 255 || !emailPattern.test(contactEmail))
      ) {
        errors.push("Enter a valid contact email address.");
      }

      if (!contactEmail) {
        contactEmail = null;
      }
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
    data: {
      name,
      category,
      description,
      addressText,
      contactEmail,
    },
  };
}
