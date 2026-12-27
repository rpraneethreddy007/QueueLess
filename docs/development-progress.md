# QueueLess — Development Progress

## Project Overview

QueueLess is a full-stack virtual queue management system that allows customers to join queues digitally and track their queue status while organizations manage their services, counters and queue operations.

### Technology Stack

- Frontend: React 19, Vite 8, Tailwind CSS 4
- Backend: Node.js 24, Express 5
- Database: PostgreSQL 19
- Real-time: Socket.IO (planned)
- ML service: Python 3.13, FastAPI
- Version control: Git and GitHub

## Current Status

**Phase 0 — Environment and Project Setup: COMPLETE**

- React and Vite frontend scaffolded.
- Tailwind CSS installed and configured.
- Frontend build and lint verified.
- Express backend initialized.
- Backend ESLint configured and passing.
- Express health endpoint implemented.
- PostgreSQL local database created.
- Node.js PostgreSQL connection pool configured.
- Backend/database connectivity verified.
- Python virtual environment created.
- FastAPI health endpoint implemented and tested.
- GitHub repository connected.
- `main` and `develop` branches created and pushed.

**Phase 1 — Database Foundation: COMPLETE**

### Database Schema

- Implemented the initial PostgreSQL schema through SQL migrations.
- Created tables for:
  - Users
  - Organizations
  - Organization memberships
  - Organization invitations
  - Services
  - Service operating hours
  - Service counters
  - Queue sessions
  - Queue entries
  - Queue entry events
  - Notifications
  - Email verification tokens
- Added primary keys, foreign keys, unique constraints and check constraints.
- Added indexes for queue-related lookups and active queue operations.
- Added database integrity rules for staff-counter assignments.
- Added automatic `updated_at` handling through database triggers.

### Migrations

- Integrated `node-pg-migrate`.
- Implemented a custom migration runner.
- Added migration commands:
  - `npm run migrate`
  - `npm run migrate:down`
  - `npm run migrate:redo`
  - `npm run migrate:create`
- Added support for migration dry runs.
- Created and applied two migrations:
  1. Initial database schema.
  2. Database integrity triggers and functions.

### Demo Seed Data

- Implemented a local development seed script.
- Added secure password hashing using `bcryptjs` with 12 salt rounds.
- Added environment-based demo account passwords.
- Seed script is restricted to development mode.
- Implemented transaction handling and idempotent seeding.
- Created demo data:
  - 3 users: owner, staff and customer.
  - 1 organization.
  - 2 services.
  - 14 operating-hour records.
  - 3 counters.
  - 2 organization memberships.

### Database Verification

The following checks were completed:

- Migration execution and migration tracking verified.
- Database trigger and function creation verified.
- Valid staff-counter assignment accepted.
- Invalid staff-counter assignment rejected.
- Assigned staff membership deactivation and deletion rejected.
- Invalid service organization change rejected.
- Automatic `updated_at` update verified.
- Duplicate token within a queue session rejected.
- Multiple active queue entries for the same customer in one organization rejected.
- Demo seed script executed successfully twice.
- Database counts remained unchanged after the second seed execution.
- Queue constraint tests were performed inside transactions and rolled back.

**Phase 1 deliverables are complete.**

## Current Project Structure

```text
QueueLess/
├── client/
│   ├── src/
│   └── package.json
│
├── server/
│   ├── migrations/
│   │   ├── 1798369877751_initial-schema.sql
│   │   └── 1798372022096_database-integrity-triggers.sql
│   │
│   ├── scripts/
│   │   ├── audit-database.js
│   │   ├── check-migrations.js
│   │   ├── migrate.js
│   │   └── seed.js
│   │
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.js
│   │   │   └── database.js
│   │   ├── routes/
│   │   │   └── health.routes.js
│   │   ├── middleware/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   │
│   ├── eslint.config.js
│   ├── .env
│   ├── package.json
│   └── package-lock.json
│
├── ml-service/
│   ├── app/
│   │   ├── __init__.py
│   │   └── main.py
│   ├── .venv/
│   └── requirements.txt
│
├── docs/
│   └── development-progress.md
│
├── .gitignore
└── README.md
```

## Local Environment

- OS: Windows 11
- Node.js: 24.18.0
- npm: 11.16.0
- Python: 3.13.5
- PostgreSQL: 19.0
- Git: 2.55.0
- VS Code: 1.102.0

## Database Configuration

Local development database:

- Database: `queueless_dev`
- Host: `localhost`
- Port: `5432`
- User: `postgres`

Database credentials and seed passwords are stored locally in `server/.env`.

Never commit `.env` or expose its contents.

## API Endpoints

### Express Backend

- `GET /api/v1/health` — verifies backend and PostgreSQL connectivity.

### FastAPI ML Service

- `GET /health` — verifies ML service availability.
- `GET /docs` — interactive API documentation.

## Git Status

- Current working branch: `develop`.
- `main` tracks `origin/main`.
- `develop` tracks `origin/develop`.
- GitHub repository: https://github.com/rpraneethreddy007/QueueLess
- Phase 1 changes are currently being prepared for commit.

## Important Development Rules

1. Follow the original QueueLess project specification as the source of truth.
2. Implement one roadmap phase at a time.
3. Provide complete code for every file created or modified.
4. Explain important concepts and their connections.
5. Give exact terminal directories before commands.
6. Use PowerShell commands for Windows.
7. Never commit `.env`, `node_modules` or `.venv`.
8. Use small, logical Git commits.
9. Inspect staged files before committing.
10. Use parameterized SQL and appropriate validation.
11. Implement authorization checks on protected backend operations.
12. Verify commands instead of assuming they succeeded.
13. Avoid unnecessary restructuring.
14. Preserve completed and tested work when moving to the next phase.

## Next Tasks

**Phase 0 — Environment and Project Setup: COMPLETE**

**Phase 1 — Database Foundation: COMPLETE**

**Next: Phase 2 — Authentication and Authorization**

Before implementing authentication endpoints:

- Design the authentication and authorization model.
- Define global platform-admin responsibilities separately from organization OWNER and STAFF roles.
- Decide how customer, owner and staff permissions are represented.
- Implement secure registration and login.
- Implement password verification and token/session handling.
- Implement protected routes and role-based authorization.
- Handle organization membership and invitation workflows.
- Add authentication and authorization tests.

The global platform-admin account must be provisioned securely by the developer. It must not be created through a public admin registration endpoint.

## Original Specification

`QueueLess_Project_Specification.md` is the authoritative source for product requirements, architecture, database design, security rules and the complete implementation roadmap.

Always refer to it before starting a new phase.
