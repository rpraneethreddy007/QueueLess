# QueueLess — Development Progress

## Project Overview
QueueLess is a full-stack virtual queue management system.

**Stack**
- Frontend: React 19, Vite 8, Tailwind CSS 4
- Backend: Node.js 24, Express 5
- Database: PostgreSQL 19
- Real-time: Socket.IO (future phase)
- ML service: Python 3.13, FastAPI
- Version control: Git

## Current Status

**Phase 0 — Environment and Project Setup**

Completed:
- React + Vite frontend scaffolded.
- Tailwind CSS installed and configured.
- Frontend build and lint passed.
- Express backend initialized.
- Backend ESLint configured and passing.
- Express health endpoint implemented.
- PostgreSQL local database created: `queueless_dev`.
- Node.js PostgreSQL connection pool configured.
- Backend/database health endpoint tested successfully.
- Python virtual environment created.
- FastAPI health endpoint implemented and tested.
- Python requirements.txt generated.
- Root .gitignore configured to exclude dependencies, virtual environments and secrets.
- README.md created; content and final review still pending.

## Current Project Structure

```text
QueueLess/
├── client/
│   ├── src/
│   └── package.json
├── server/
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
│   ├── eslint.config.js
│   ├── .env (local only, never commit)
│   └── package.json
├── ml-service/
│   ├── app/
│   │   ├── __init__.py
│   │   └── main.py
│   ├── .venv/ (ignored)
│   └── requirements.txt
├── docs/
├── .gitignore
└── README.md
```

## Environment

- OS: Windows 11
- Node.js: 24.18.0
- npm: 11.16.0
- Python: 3.13.5
- PostgreSQL: 19.0
- Git: 2.55.0
- VS Code: 1.102.0

## Database

Local database:
- Name: `queueless_dev`
- Host: localhost
- Port: 5432
- User: postgres

Credentials are stored locally in `server/.env`. Never expose or commit them.

## API Endpoints

Express:
- GET `/api/v1/health` — verifies Express and PostgreSQL connectivity.

FastAPI:
- GET `/health` — verifies ML service availability.
- GET `/docs` — interactive API documentation.

## Git Status

- Current branch: main
- Working tree: clean at last check.
- Recent commits include frontend setup, backend dependencies, Git ignore configuration, Express health endpoint and PostgreSQL configuration.
- GitHub remote and develop branch still need verification/setup.

## Important Development Rules

1. Follow the original QueueLess project specification as the source of truth.
2. Implement one roadmap phase at a time, in the specified order.
3. Do not implement database schema or queue logic during Phase 0.
4. Provide complete code for each file being created or modified.
5. Explain only important concepts necessary to understand implementation and future maintenance.
6. Give exact terminal directory before every terminal command.
7. Use PowerShell commands for Windows.
8. Never commit `.env`, `node_modules`, or `.venv`.
9. Make small, logical Git commits. Inspect staged files with `git status`.
10. Include validation, error handling, backend authorization, parameterized SQL and tests where applicable.
11. Don't assume a command succeeded; verify its output.
12. Keep the folder structure clean and avoid unnecessary restructuring.

## Next Tasks

Finish Phase 0:
1. Review and complete root README.md.
2. Verify all services can start independently.
3. Verify `.env.example` files and `.gitignore`.
4. Create and configure develop branch.
5. Create an empty GitHub repository and connect the remote.
6. Verify clean Git status and final Phase 0 deliverables.
7. Create the final Phase 0 handoff/update.

Then begin Phase 1: Database Foundation, following the original specification.

## Original Specification

The original `QueueLess_Project_Specification.md` is the authoritative source for product requirements, database design, architecture, security, business rules and the complete implementation roadmap. Reattach it in the next chat if it isn't available there.