import { runner } from "node-pg-migrate";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import env from "../src/config/env.js";

// Resolve the migrations folder relative to this script.
// This avoids problems if the command is run from another directory.
const currentDirectory = dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = resolve(currentDirectory, "../migrations");

// Read command-line arguments.
const argumentsList = process.argv.slice(2);

// Supported migration directions.
const supportedDirections = ["up", "down", "redo"];

const directionArgument = argumentsList.find((argument) =>
  supportedDirections.includes(argument),
);

// Default to applying pending migrations.
const direction = directionArgument || "up";

// A dry run must preview SQL without changing the database.
const dryRun = argumentsList.includes("--dry-run");

// Reject arguments that this script does not support.
// This prevents commands from appearing to work when their options are ignored.
const unknownArguments = argumentsList.filter(
  (argument) => argument !== directionArgument && argument !== "--dry-run",
);

if (unknownArguments.length > 0) {
  console.error("Unsupported migration arguments:", unknownArguments);
  process.exitCode = 1;
} else {
  try {
    // node-pg-migrate accepts a PostgreSQL ClientConfig object here.
    await runner({
      databaseUrl: {
        host: env.DB_HOST,
        port: env.DB_PORT,
        database: env.DB_NAME,
        user: env.DB_USER,
        password: env.DB_PASSWORD || undefined,
      },

      dir: migrationsDirectory,
      migrationsTable: "pgmigrations",
      direction,

      // Keep all migrations in this run atomic.
      singleTransaction: true,

      // Pass the dry-run flag to the actual migration engine.
      dryRun,

      verbose: true,
      pretty: true,
    });

    console.log(
      dryRun
        ? "Migration dry run completed. No database changes were applied."
        : "Migration command completed.",
    );
  } catch (error) {
    console.error("Migration command failed:", error.message);
    process.exitCode = 1;
  }
}
