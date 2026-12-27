import pool from "../src/config/database.js";

async function auditDatabase() {
  try {
    console.log("\n========== QUEUELESS DATABASE AUDIT ==========\n");

    // 1. Verify all expected tables.
    const tables = await pool.query(`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename != 'pgmigrations'
      ORDER BY tablename;
    `);

    console.log("1. DATABASE TABLES");
    console.table(tables.rows);

    // 2. Inspect primary keys, foreign keys, unique and check constraints.
    const constraints = await pool.query(`
      SELECT
        table_name,
        constraint_name,
        constraint_type,
        definition
      FROM (
        SELECT
          cls.relname AS table_name,
          con.conname AS constraint_name,
          CASE con.contype
            WHEN 'p' THEN 'PRIMARY KEY'
            WHEN 'f' THEN 'FOREIGN KEY'
            WHEN 'u' THEN 'UNIQUE'
            WHEN 'c' THEN 'CHECK'
            ELSE con.contype::TEXT
          END AS constraint_type,
          pg_get_constraintdef(con.oid) AS definition
        FROM pg_constraint con
        JOIN pg_class cls
          ON cls.oid = con.conrelid
        JOIN pg_namespace ns
          ON ns.oid = cls.relnamespace
        WHERE ns.nspname = 'public'
      ) AS database_constraints
      ORDER BY table_name, constraint_type, constraint_name;
    `);

    console.log("\n2. DATABASE CONSTRAINTS");
    console.table(constraints.rows);

    // 3. Inspect indexes, including partial unique indexes.
    const indexes = await pool.query(`
      SELECT
        tablename,
        indexname,
        indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
      ORDER BY tablename, indexname;
    `);

    console.log("\n3. DATABASE INDEXES");
    console.table(indexes.rows);

    // 4. Verify foreign-key relationships.
    const foreignKeys = await pool.query(`
      SELECT
        source.relname AS source_table,
        con.conname AS foreign_key,
        target.relname AS referenced_table,
        pg_get_constraintdef(con.oid) AS definition
      FROM pg_constraint con
      JOIN pg_class source
        ON source.oid = con.conrelid
      JOIN pg_class target
        ON target.oid = con.confrelid
      JOIN pg_namespace ns
        ON ns.oid = source.relnamespace
      WHERE con.contype = 'f'
        AND ns.nspname = 'public'
      ORDER BY source.relname, con.conname;
    `);

    console.log("\n4. FOREIGN KEY RELATIONSHIPS");
    console.table(foreignKeys.rows);

    // 5. Check that all expected tables exist.
    const expectedTables = [
      "users",
      "email_verification_tokens",
      "organizations",
      "organization_members",
      "organization_invitations",
      "services",
      "service_operating_hours",
      "service_counters",
      "queue_sessions",
      "queue_entries",
      "queue_entry_events",
      "notifications",
    ];

    const actualTables = tables.rows.map((row) => row.tablename);

    const missingTables = expectedTables.filter(
      (table) => !actualTables.includes(table),
    );

    console.log("\n5. TABLE VERIFICATION");

    if (missingTables.length === 0) {
      console.log("All 12 expected tables are present.");
    } else {
      console.log("Missing tables:", missingTables);
    }

    console.log("\n========== AUDIT COLLECTION COMPLETE ==========\n");
  } catch (error) {
    console.error("Database audit failed:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

auditDatabase();
