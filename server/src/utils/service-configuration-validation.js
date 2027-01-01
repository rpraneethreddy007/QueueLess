/**
 * Validation for owner-managed service configuration.
 *
 * Only the common supported service fields are accepted.
 * Activation status and arbitrary extraSettings are not editable here.
 */

const SERVICE_FIELDS = new Set([
  "name",
  "description",
  "tokenPrefix",
  "baseDurationMinutes",
  "maxQueueCapacity",
  "allowCustomerCancel",
  "publicDisplayEnabled",
  "estimateEnabled",
  "customerInstructions",
]);

const STATUS_FIELDS = new Set(["isActive"]);
const TOKEN_PREFIX_REGEX = /^[A-Z0-9]{1,8}$/;
const MAX_POSTGRES_INTEGER = 2_147_483_647;

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function validateAllowedKeys(input, allowedFields, errors) {
  for (const key of Object.keys(input)) {
    if (!allowedFields.has(key)) {
      errors.push(
        `The field '${key}' is not supported for service configuration.`,
      );
    }
  }
}

function validateTextField(input, field, errors, options = {}) {
  const {
    required = false,
    nonEmpty = false,
    nullable = false,
    maxLength,
    label = field,
  } = options;

  if (!Object.hasOwn(input, field)) {
    if (required) errors.push(`${label} is required.`);
    return { present: false, value: undefined };
  }

  const value = input[field];

  if (value === null && nullable) {
    return { present: true, value: null };
  }

  if (typeof value !== "string") {
    errors.push(`${label} must be text${nullable ? " or null" : ""}.`);
    return { present: true, value: undefined };
  }

  const trimmed = value.trim();

  if ((required || nonEmpty) && !trimmed) {
    errors.push(`${label} is required.`);
    return { present: true, value: undefined };
  }

  if (maxLength && trimmed.length > maxLength) {
    errors.push(`${label} must not exceed ${maxLength} characters.`);
    return { present: true, value: undefined };
  }

  return {
    present: true,
    value: trimmed || (nullable ? null : trimmed),
  };
}

function validateIntegerField(input, field, errors, options = {}) {
  const { required = false, label = field } = options;

  if (!Object.hasOwn(input, field)) {
    if (required) errors.push(`${label} is required.`);
    return { present: false, value: undefined };
  }

  const value = input[field];

  if (
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > MAX_POSTGRES_INTEGER
  ) {
    errors.push(`${label} must be a positive whole number.`);
    return { present: true, value: undefined };
  }

  return { present: true, value };
}

function validateBooleanField(input, field, errors, options = {}) {
  const { defaultValue, label = field } = options;

  if (!Object.hasOwn(input, field)) {
    return { present: false, value: defaultValue };
  }

  if (typeof input[field] !== "boolean") {
    errors.push(`${label} must be true or false.`);
    return { present: true, value: undefined };
  }

  return { present: true, value: input[field] };
}

function validateServiceFields(input, isCreate) {
  if (!isPlainObject(input)) {
    return {
      isValid: false,
      errors: ["Request body must be a valid object."],
    };
  }

  const errors = [];
  validateAllowedKeys(input, SERVICE_FIELDS, errors);

  if (!isCreate && Object.keys(input).length === 0) {
    errors.push("Provide at least one service field to update.");
  }

  const data = {};

  const name = validateTextField(input, "name", errors, {
    required: isCreate,
    nonEmpty: true,
    maxLength: 150,
    label: "Service name",
  });
  if (name.present && name.value !== undefined) data.name = name.value;

  const description = validateTextField(input, "description", errors, {
    nullable: true,
    maxLength: 10_000,
    label: "Service description",
  });
  if (description.present && description.value !== undefined) {
    data.description = description.value;
  }

  if (Object.hasOwn(input, "tokenPrefix") || isCreate) {
    if (!Object.hasOwn(input, "tokenPrefix")) {
      errors.push("Token prefix is required.");
    } else if (
      typeof input.tokenPrefix !== "string" ||
      !TOKEN_PREFIX_REGEX.test(input.tokenPrefix)
    ) {
      errors.push(
        "Token prefix must contain 1 to 8 uppercase letters or numbers.",
      );
    } else {
      data.tokenPrefix = input.tokenPrefix;
    }
  }

  const duration = validateIntegerField(input, "baseDurationMinutes", errors, {
    required: isCreate,
    label: "Base duration",
  });
  if (duration.present && duration.value !== undefined) {
    data.baseDurationMinutes = duration.value;
  }

  const capacity = validateIntegerField(input, "maxQueueCapacity", errors, {
    required: isCreate,
    label: "Maximum queue capacity",
  });
  if (capacity.present && capacity.value !== undefined) {
    data.maxQueueCapacity = capacity.value;
  }

  const booleanFields = [
    ["allowCustomerCancel", "Customer cancellation setting"],
    ["publicDisplayEnabled", "Public display setting"],
    ["estimateEnabled", "Waiting-time estimate setting"],
  ];

  for (const [field, label] of booleanFields) {
    const result = validateBooleanField(input, field, errors, {
      defaultValue: true,
      label,
    });

    if ((result.present || isCreate) && result.value !== undefined) {
      data[field] = result.value;
    }
  }

  const instructions = validateTextField(
    input,
    "customerInstructions",
    errors,
    {
      nullable: true,
      maxLength: 5_000,
      label: "Customer instructions",
    },
  );

  if (instructions.present && instructions.value !== undefined) {
    data.customerInstructions = instructions.value;
  }

  if (errors.length > 0) {
    return { isValid: false, errors };
  }

  return { isValid: true, data };
}

export function validateServiceCreate(input) {
  return validateServiceFields(input, true);
}

export function validateServiceUpdate(input) {
  return validateServiceFields(input, false);
}

export function validateServiceStatusUpdate(input) {
  if (!isPlainObject(input)) {
    return {
      isValid: false,
      errors: ["Request body must be a valid object."],
    };
  }

  const errors = [];
  validateAllowedKeys(input, STATUS_FIELDS, errors);

  if (!Object.hasOwn(input, "isActive")) {
    errors.push("Service status is required.");
  } else if (typeof input.isActive !== "boolean") {
    errors.push("isActive must be true or false.");
  }

  if (errors.length > 0) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    data: { isActive: input.isActive },
  };
}
