/**
 * Validation for the seven-day operating-hours configuration.
 *
 * dayOfWeek: 0 = Sunday ... 6 = Saturday.
 * Closed days must have null opening and closing times.
 * Open days require strict 24-hour HH:MM values and cannot cross midnight.
 */

const ALLOWED_DAY_FIELDS = new Set([
  "dayOfWeek",
  "isClosed",
  "opensAt",
  "closesAt",
]);

const TIME_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function validateOperatingHours(input) {
  const errors = [];

  if (!isPlainObject(input)) {
    return {
      isValid: false,
      errors: ["Request body must be a valid object."],
    };
  }

  for (const key of Object.keys(input)) {
    if (key !== "days") {
      errors.push(`The field '${key}' is not supported.`);
    }
  }

  if (!Array.isArray(input.days)) {
    errors.push("days must be an array.");
    return { isValid: false, errors };
  }

  if (input.days.length !== 7) {
    errors.push("Exactly seven operating-day entries are required.");
  }

  const seenDays = new Set();
  const normalizedDays = [];

  for (let index = 0; index < input.days.length; index += 1) {
    const day = input.days[index];
    const label = `days[${index}]`;

    if (!isPlainObject(day)) {
      errors.push(`${label} must be an object.`);
      continue;
    }

    for (const key of Object.keys(day)) {
      if (!ALLOWED_DAY_FIELDS.has(key)) {
        errors.push(`${label}.${key} is not supported.`);
      }
    }

    for (const field of ALLOWED_DAY_FIELDS) {
      if (!Object.hasOwn(day, field)) {
        errors.push(`${label}.${field} is required.`);
      }
    }

    const { dayOfWeek, isClosed, opensAt, closesAt } = day;

    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
      errors.push(`${label}.dayOfWeek must be an integer from 0 to 6.`);
      continue;
    }

    if (seenDays.has(dayOfWeek)) {
      errors.push(`Day ${dayOfWeek} is duplicated.`);
      continue;
    }

    seenDays.add(dayOfWeek);

    if (typeof isClosed !== "boolean") {
      errors.push(`${label}.isClosed must be true or false.`);
      continue;
    }

    if (isClosed) {
      if (opensAt !== null || closesAt !== null) {
        errors.push(
          `${label}: closed days must have null opensAt and closesAt.`,
        );
        continue;
      }

      normalizedDays.push({
        dayOfWeek,
        isClosed: true,
        opensAt: null,
        closesAt: null,
      });

      continue;
    }

    if (typeof opensAt !== "string" || !TIME_REGEX.test(opensAt)) {
      errors.push(`${label}.opensAt must use valid 24-hour HH:MM format.`);
      continue;
    }

    if (typeof closesAt !== "string" || !TIME_REGEX.test(closesAt)) {
      errors.push(`${label}.closesAt must use valid 24-hour HH:MM format.`);
      continue;
    }

    // HH:MM strings in this strict format can be compared lexicographically.
    if (opensAt >= closesAt) {
      errors.push(`${label}: opensAt must be earlier than closesAt.`);
      continue;
    }

    normalizedDays.push({
      dayOfWeek,
      isClosed: false,
      opensAt,
      closesAt,
    });
  }

  if (seenDays.size !== 7) {
    errors.push("Each weekday from 0 through 6 must appear exactly once.");
  }

  if (errors.length > 0) {
    return { isValid: false, errors };
  }

  normalizedDays.sort((a, b) => a.dayOfWeek - b.dayOfWeek);

  return {
    isValid: true,
    data: { days: normalizedDays },
  };
}
