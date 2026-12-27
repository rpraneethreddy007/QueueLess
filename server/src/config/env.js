import dotenv from "dotenv";

// Load environment variables from the .env file.
dotenv.config();

// Export application configuration.
const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || "development",
};

export default env;
