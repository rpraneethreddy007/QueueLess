import dotenv from "dotenv";

dotenv.config();

const sessionSecret = process.env.SESSION_SECRET;
const sessionMaxAge = Number(process.env.SESSION_MAX_AGE_MS ?? 86400000);

if (
  !sessionSecret ||
  !sessionSecret.trim() ||
  Buffer.byteLength(sessionSecret, "utf8") < 32
) {
  throw new Error("SESSION_SECRET must be at least 32 bytes long.");
}

if (!Number.isSafeInteger(sessionMaxAge) || sessionMaxAge <= 0) {
  throw new Error("SESSION_MAX_AGE_MS must be a positive integer.");
}

// Centralized application environment configuration.
const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || "development",

  // PostgreSQL database configuration.
  DB_HOST: process.env.DB_HOST,
  DB_PORT: Number(process.env.DB_PORT) || 5432,
  DB_NAME: process.env.DB_NAME,
  DB_USER: process.env.DB_USER,
  DB_PASSWORD: process.env.DB_PASSWORD,

  // Authentication session configuration.
  SESSION_SECRET: sessionSecret,
  SESSION_MAX_AGE_MS: sessionMaxAge,
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || "http://localhost:5173",

  // Local development seed account passwords.
  SEED_OWNER_PASSWORD: process.env.SEED_OWNER_PASSWORD,
  SEED_STAFF_PASSWORD: process.env.SEED_STAFF_PASSWORD,
  SEED_CUSTOMER_PASSWORD: process.env.SEED_CUSTOMER_PASSWORD,
};

export default env;
