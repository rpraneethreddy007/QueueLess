import bcrypt from "bcryptjs";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";

// Fixed demo identities make the seed script repeatable.
const DEMO_USERS = [
  {
    fullName: "QueueLess Demo Owner",
    email: "owner@demo.queueless.local",
    password: env.SEED_OWNER_PASSWORD,
    role: "OWNER",
  },
  {
    fullName: "QueueLess Demo Staff",
    email: "staff@demo.queueless.local",
    password: env.SEED_STAFF_PASSWORD,
    role: "STAFF",
  },
  {
    fullName: "QueueLess Demo Customer",
    email: "customer@demo.queueless.local",
    password: env.SEED_CUSTOMER_PASSWORD,
    role: null,
  },
];

const DEMO_ORGANIZATION = {
  name: "QueueLess Demo Clinic",
  slug: "queueless-demo-clinic",
  category: "Healthcare",
  description: "A sample clinic used for local QueueLess development.",
  contactEmail: "owner@demo.queueless.local",
  timezone: "Asia/Kolkata",
};

// Monday to Saturday: 09:00–17:00.
// PostgreSQL uses 0 for Sunday and 6 for Saturday.
const OPERATING_HOURS = [
  { day: 0, closed: true, opensAt: null, closesAt: null },
  { day: 1, closed: false, opensAt: "09:00", closesAt: "17:00" },
  { day: 2, closed: false, opensAt: "09:00", closesAt: "17:00" },
  { day: 3, closed: false, opensAt: "09:00", closesAt: "17:00" },
  { day: 4, closed: false, opensAt: "09:00", closesAt: "17:00" },
  { day: 5, closed: false, opensAt: "09:00", closesAt: "17:00" },
  { day: 6, closed: false, opensAt: "09:00", closesAt: "17:00" },
];

const DEMO_SERVICES = [
  {
    name: "General Consultation",
    slug: "general-consultation",
    description: "General medical consultation.",
    tokenPrefix: "GEN",
    duration: 15,
    capacity: 30,
    counters: [
      { name: "General Counter 1", assignedToStaff: true },
      { name: "General Counter 2", assignedToStaff: false },
    ],
  },
  {
    name: "Specialist Consultation",
    slug: "specialist-consultation",
    description: "Specialist medical consultation.",
    tokenPrefix: "SPEC",
    duration: 20,
    capacity: 20,
    counters: [{ name: "Specialist Counter 1", assignedToStaff: true }],
  },
];

const SALT_ROUNDS = 12;

// Validate configuration before connecting to the database.
function validateConfiguration() {
  if (env.NODE_ENV !== "development") {
    throw new Error("Seed script can only run in development mode.");
  }

  const requiredDatabaseSettings = [env.DB_HOST, env.DB_NAME, env.DB_USER];

  if (requiredDatabaseSettings.some((value) => !value)) {
    throw new Error("Required database configuration is missing.");
  }

  const passwords = DEMO_USERS.map((user) => user.password);

  if (
    passwords.some(
      (password) => typeof password !== "string" || password.length < 12,
    )
  ) {
    throw new Error("Each seed password must contain at least 12 characters.");
  }

  if (new Set(passwords).size !== passwords.length) {
    throw new Error("Use a different password for each demo account.");
  }
}

// Create a demo user or update the existing demo account.
// Existing password hashes are preserved when the password is unchanged.
async function seedUser(client, user) {
  const existingResult = await client.query(
    `SELECT id, password_hash
     FROM users
     WHERE LOWER(email) = LOWER($1)
     FOR UPDATE`,
    [user.email],
  );

  if (existingResult.rows.length > 0) {
    const existingUser = existingResult.rows[0];

    const passwordMatches = await bcrypt.compare(
      user.password,
      existingUser.password_hash,
    );

    const passwordHash = passwordMatches
      ? existingUser.password_hash
      : await bcrypt.hash(user.password, SALT_ROUNDS);

    const updatedResult = await client.query(
      `UPDATE users
       SET full_name = $2,
           password_hash = $3,
           email_verified_at = COALESCE(email_verified_at, NOW()),
           account_status = 'ACTIVE'
       WHERE id = $1
       RETURNING id`,
      [existingUser.id, user.fullName, passwordHash],
    );

    return updatedResult.rows[0].id;
  }

  const passwordHash = await bcrypt.hash(user.password, SALT_ROUNDS);

  const insertedResult = await client.query(
    `INSERT INTO users (
       full_name,
       email,
       password_hash,
       email_verified_at,
       account_status
     )
     VALUES ($1, $2, $3, NOW(), 'ACTIVE')
     RETURNING id`,
    [user.fullName, user.email, passwordHash],
  );

  return insertedResult.rows[0].id;
}

// Create or update the demo organization.
async function seedOrganization(client) {
  const result = await client.query(
    `INSERT INTO organizations (
       name,
       slug,
       category,
       description,
       contact_email,
       timezone,
       approval_status
     )
     VALUES ($1, $2, $3, $4, $5, $6, 'APPROVED')
     ON CONFLICT (slug)
     DO UPDATE SET
       name = EXCLUDED.name,
       category = EXCLUDED.category,
       description = EXCLUDED.description,
       contact_email = EXCLUDED.contact_email,
       timezone = EXCLUDED.timezone,
       approval_status = 'APPROVED'
     RETURNING id`,
    [
      DEMO_ORGANIZATION.name,
      DEMO_ORGANIZATION.slug,
      DEMO_ORGANIZATION.category,
      DEMO_ORGANIZATION.description,
      DEMO_ORGANIZATION.contactEmail,
      DEMO_ORGANIZATION.timezone,
    ],
  );

  return result.rows[0].id;
}

// Connect the owner and staff accounts to the organization.
async function seedMembership(client, organizationId, userId, role) {
  await client.query(
    `INSERT INTO organization_members (
       organization_id,
       user_id,
       role,
       membership_status
     )
     VALUES ($1, $2, $3, 'ACTIVE')
     ON CONFLICT (organization_id, user_id)
     DO UPDATE SET
       role = EXCLUDED.role,
       membership_status = 'ACTIVE'`,
    [organizationId, userId, role],
  );
}

// Create or update one service.
async function seedService(client, organizationId, service) {
  const result = await client.query(
    `INSERT INTO services (
       organization_id,
       name,
       slug,
       description,
       token_prefix,
       base_duration_minutes,
       max_queue_capacity,
       is_active
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
     ON CONFLICT (organization_id, slug)
     DO UPDATE SET
       name = EXCLUDED.name,
       description = EXCLUDED.description,
       token_prefix = EXCLUDED.token_prefix,
       base_duration_minutes = EXCLUDED.base_duration_minutes,
       max_queue_capacity = EXCLUDED.max_queue_capacity,
       is_active = TRUE
     RETURNING id`,
    [
      organizationId,
      service.name,
      service.slug,
      service.description,
      service.tokenPrefix,
      service.duration,
      service.capacity,
    ],
  );

  return result.rows[0].id;
}

// Add all seven operating-day records for a service.
async function seedOperatingHours(client, serviceId) {
  for (const hours of OPERATING_HOURS) {
    await client.query(
      `INSERT INTO service_operating_hours (
         service_id,
         day_of_week,
         opens_at,
         closes_at,
         is_closed
       )
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (service_id, day_of_week)
       DO UPDATE SET
         opens_at = EXCLUDED.opens_at,
         closes_at = EXCLUDED.closes_at,
         is_closed = EXCLUDED.is_closed`,
      [serviceId, hours.day, hours.opensAt, hours.closesAt, hours.closed],
    );
  }
}

// Create or update a counter.
// Assigned staff must already have an active STAFF membership.
async function seedCounter(client, serviceId, counter, staffUserId) {
  const existingResult = await client.query(
    `SELECT id
     FROM service_counters
     WHERE service_id = $1
       AND name = $2
     FOR UPDATE`,
    [serviceId, counter.name],
  );

  const assignedStaffId = counter.assignedToStaff ? staffUserId : null;

  if (existingResult.rows.length > 0) {
    await client.query(
      `UPDATE service_counters
       SET assigned_staff_user_id = $2,
           is_active = TRUE
       WHERE id = $1`,
      [existingResult.rows[0].id, assignedStaffId],
    );

    return;
  }

  await client.query(
    `INSERT INTO service_counters (
       service_id,
       name,
       assigned_staff_user_id,
       is_active
     )
     VALUES ($1, $2, $3, TRUE)`,
    [serviceId, counter.name, assignedStaffId],
  );
}

async function seedDatabase() {
  validateConfiguration();

  let client;
  let transactionStarted = false;

  try {
    client = await pool.connect();

    await client.query("BEGIN");
    transactionStarted = true;

    // Prevent two seed processes from changing demo data simultaneously.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "queueless-demo-seed-v1",
    ]);

    // 1. Create demo accounts.
    const userIds = {};

    for (const user of DEMO_USERS) {
      userIds[user.role || "CUSTOMER"] = await seedUser(client, user);
    }

    // 2. Create the organization.
    const organizationId = await seedOrganization(client);

    // 3. Add owner and staff memberships.
    await seedMembership(client, organizationId, userIds.OWNER, "OWNER");

    await seedMembership(client, organizationId, userIds.STAFF, "STAFF");

    // 4. Create services, hours, and counters.
    for (const service of DEMO_SERVICES) {
      const serviceId = await seedService(client, organizationId, service);

      await seedOperatingHours(client, serviceId);

      for (const counter of service.counters) {
        await seedCounter(client, serviceId, counter, userIds.STAFF);
      }
    }

    await client.query("COMMIT");
    transactionStarted = false;

    console.log("Demo seed completed successfully.");
    console.log("Demo users: 3");
    console.log("Demo organization: 1");
    console.log("Demo services: 2");
    console.log("Demo counters: 3");
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Transaction rollback failed:", rollbackError.message);
      }
    }

    throw error;
  } finally {
    if (client) {
      client.release();
    }
  }
}

// Always close the connection pool when the script finishes.
try {
  await seedDatabase();
} catch (error) {
  console.error("Database seeding failed:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
