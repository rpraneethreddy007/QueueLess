import pool from "../src/config/database.js";

async function checkMigrationStatus() {
  try {
    // Check whether node-pg-migrate created its tracking table.
    const migrationTable = await pool.query(
      "SELECT to_regclass('public.pgmigrations') AS table_name",
    );

    console.log("\n--- MIGRATION TABLE ---");
    console.log(migrationTable.rows[0]);

    if (migrationTable.rows[0].table_name) {
      const migrations = await pool.query(
        "SELECT name, run_on FROM public.pgmigrations ORDER BY run_on",
      );

      console.log("\n--- APPLIED MIGRATIONS ---");
      console.table(migrations.rows);
    } else {
      console.log("No migration tracking table found.");
    }

    // List all public tables.
    const tables = await pool.query(`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `);

    console.log("\n--- PUBLIC DATABASE TABLES ---");
    console.table(tables.rows);
  } catch (error) {
    console.error("\nDatabase inspection failed:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

checkMigrationStatus();
