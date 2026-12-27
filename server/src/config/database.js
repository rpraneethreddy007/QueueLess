import pg from "pg";
import env from "./env.js";

const { Pool } = pg;

// Create a reusable PostgreSQL connection pool.
const pool = new Pool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
});

// Log unexpected errors from idle pool connections.
pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error.message);
});

export default pool;
