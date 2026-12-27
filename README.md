# QueueLess

A full-stack virtual queue management platform that helps organizations manage customer queues digitally.

Customers can join queues remotely and track their position, while organization owners and staff manage services, counters and queue operations.

## Problem

Traditional queues often require customers to wait physically without knowing their position or estimated waiting time.

QueueLess aims to make queue management more organized, transparent and efficient.

## Planned Features

- Browse organizations and their services.
- Customer registration and authentication.
- Join queues and receive digital tokens.
- Track queue position and estimated waiting time.
- Organization owner and staff dashboards.
- Multiple services and counters.
- First-Come, First-Served (FCFS) queue processing.
- Real-time queue updates.
- ML-based waiting-time prediction.

## Technology Stack

- **Frontend:** React, Vite, Tailwind CSS
- **Backend:** Node.js, Express
- **Database:** PostgreSQL
- **ML Service:** Python, FastAPI
- **Version Control:** Git and GitHub

## Project Structure

```text
QueueLess/
├── client/       # React frontend
├── server/       # Express backend and database migrations
├── ml-service/   # Python FastAPI service
├── docs/         # Project documentation
├── README.md
└── .gitignore
```

## Local Setup

### Prerequisites

- Node.js and npm
- Python
- PostgreSQL
- Git

### 1. Clone the Repository

```powershell
git clone https://github.com/rpraneethreddy007/QueueLess.git
cd QueueLess
```

### 2. Frontend Setup

```powershell
cd client
npm install
npm run dev
```

### 3. Backend Setup

Open a separate terminal from the project root:

```powershell
cd server
npm install
```

Create `server/.env` using `server/.env.example` as a reference.

Configure the following database variables:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=queueless_dev
DB_USER=postgres
DB_PASSWORD=your_local_database_password
```

For local demo seeding, also configure three distinct passwords of at least 12 characters:

```env
SEED_OWNER_PASSWORD=your_local_owner_password
SEED_STAFF_PASSWORD=your_local_staff_password
SEED_CUSTOMER_PASSWORD=your_local_customer_password
```

Do not commit `.env` or share these credentials.

Create the local PostgreSQL database `queueless_dev` if it does not already exist.

Run the database migrations:

```powershell
npm run migrate
```

To preview pending migrations without applying them:

```powershell
npm run migrate -- --dry-run
```

Insert the local demo data:

```powershell
npm run seed
```

Start the backend:

```powershell
npm run dev
```

The backend health endpoint is:

```text
http://localhost:5000/api/v1/health
```

### 4. ML Service Setup

Open another terminal from the project root:

```powershell
cd ml-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

FastAPI health endpoint:

```text
http://localhost:8000/health
```

Interactive API documentation:

```text
http://localhost:8000/docs
```

## Database Development

Database migrations are maintained in:

```text
server/migrations/
```

Migration and seed scripts are maintained in:

```text
server/scripts/
```

Available backend commands:

| Command                        | Purpose                               |
| ------------------------------ | ------------------------------------- |
| `npm run dev`                  | Start the backend in development mode |
| `npm run start`                | Start the backend                     |
| `npm run lint`                 | Run ESLint                            |
| `npm run migrate`              | Apply pending migrations              |
| `npm run migrate -- --dry-run` | Preview migrations                    |
| `npm run migrate:down`         | Roll back the latest migration        |
| `npm run migrate:redo`         | Re-run the latest migration           |
| `npm run migrate:create`       | Create a new SQL migration            |
| `npm run seed`                 | Insert or update local demo data      |

The seed script is intended for local development only.

## Current Development Status

**Phase 0 — Environment and Project Setup: COMPLETE**

- Frontend, backend and ML service scaffolding completed.
- Local PostgreSQL connection configured.
- Health endpoints implemented and verified.

**Phase 1 — Database Foundation: COMPLETE**

- Initial relational database schema implemented.
- SQL migrations configured and applied.
- Database constraints, indexes and integrity triggers implemented.
- Development seed script implemented with password hashing.
- Database constraints and seed idempotency verified.

**Phase 2 — Authentication and Authorization: NEXT**

Authentication, user permissions, protected routes and organization membership workflows are the next development focus.

## Roadmap

Development follows the phases defined in `QueueLess_Project_Specification.md`.

The project will progress through authentication, queue management, frontend integration, real-time updates, ML integration, testing and deployment.
