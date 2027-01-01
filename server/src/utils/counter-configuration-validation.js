/**
 * Validation for counter creation, updates and status changes.
 */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CREATE_FIELDS = new Set(["name", "assignedStaffUserId"]);
const UPDATE_FIELDS = new Set(["name", "assignedStaffUserId"]);
const STATUS_FIELDS = new Set(["isActive"]);

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function validateAllowedFields(input, allowedFields) {
  const errors = [];

  for (const key of Object.keys(input)) {
    if (!allowedFields.has(key)) {
      errors.push(`The field '${key}' is not supported.`);
    }
  }

  return errors;
}

function validateName(name, errors) {
  if (typeof name !== "string") {
    errors.push("name must be a string.");
    return null;
  }

  const normalizedName = name.trim();

  if (normalizedName.length === 0) {
    errors.push("name cannot be empty.");
  } else if (normalizedName.length > 80) {
    errors.push("name cannot exceed 80 characters.");
  }

  return normalizedName;
}

function validateAssignedStaffUserId(value, errors) {
  if (value === null) {
    return null;
  }

  if (typeof value !== "string" || !UUID_REGEX.test(value)) {
    errors.push("assignedStaffUserId must be a valid user ID or null.");
    return null;
  }

  return value;
}

export function validateCounterCreate(input) {
  if (!isPlainObject(input)) {
    return {
      isValid: false,
      errors: ["Request body must be a valid object."],
    };
  }

  const errors = validateAllowedFields(input, CREATE_FIELDS);

  if (!Object.hasOwn(input, "name")) {
    errors.push("name is required.");
  }

  const name = Object.hasOwn(input, "name")
    ? validateName(input.name, errors)
    : null;

  const assignedStaffUserId = Object.hasOwn(input, "assignedStaffUserId")
    ? validateAssignedStaffUserId(input.assignedStaffUserId, errors)
    : null;

  if (errors.length > 0) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    data: {
      name,
      assignedStaffUserId,
    },
  };
}

export function validateCounterUpdate(input) {
  if (!isPlainObject(input)) {
    return {
      isValid: false,
      errors: ["Request body must be a valid object."],
    };
  }

  const errors = validateAllowedFields(input, UPDATE_FIELDS);

  if (Object.keys(input).length === 0) {
    errors.push("At least one supported field must be provided.");
  }

  const data = {};

  if (Object.hasOwn(input, "name")) {
    data.name = validateName(input.name, errors);
  }

  if (Object.hasOwn(input, "assignedStaffUserId")) {
    data.assignedStaffUserId = validateAssignedStaffUserId(
      input.assignedStaffUserId,
      errors,
    );
  }

  if (errors.length > 0) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    data,
  };
}

export function validateCounterStatusUpdate(input) {
  if (!isPlainObject(input)) {
    return {
      isValid: false,
      errors: ["Request body must be a valid object."],
    };
  }

  const errors = validateAllowedFields(input, STATUS_FIELDS);

  if (typeof input.isActive !== "boolean") {
    errors.push("isActive must be true or false.");
  }

  if (errors.length > 0) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    data: {
      isActive: input.isActive,
    },
  };
}
