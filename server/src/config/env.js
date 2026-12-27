import dotenv from "dotenv";

dotenv.config();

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

  // Local development seed account passwords.
  SEED_OWNER_PASSWORD: process.env.SEED_OWNER_PASSWORD,
  SEED_STAFF_PASSWORD: process.env.SEED_STAFF_PASSWORD,
  SEED_CUSTOMER_PASSWORD: process.env.SEED_CUSTOMER_PASSWORD,
};

export default env;
