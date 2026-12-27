
# QueueLess

A full-stack virtual queue management platform that helps organizations manage customer queues digitally. Customers can join queues remotely and track their position, while staff manage queue operations.

## Problem

Traditional queues often require customers to wait physically without knowing their position or estimated waiting time. QueueLess aims to make this process more organized and transparent.

## Planned Features

- Browse organizations and their services.
- Customer registration and authentication.
- Join queues and receive digital tokens.
- Track queue position and estimated waiting time.
- Owner and staff dashboards.
- Multiple services and counters.
- FCFS queue processing.
- Real-time queue updates.
- ML-based waiting-time prediction.

## Technology Stack

- **Frontend:** React, Vite, Tailwind CSS
- **Backend:** Node.js, Express
- **Database:** PostgreSQL
- **ML Service:** Python, FastAPI
- **Version Control:** Git, GitHub

## Project Structure

```text
QueueLess/
├── client/       # React frontend
├── server/       # Express backend
├── ml-service/   # Python ML service
├── docs/         # Project documentation
├── README.md
└── .gitignore
```

## Local Setup

**Prerequisites:** Node.js, npm, Python, PostgreSQL and Git.

### Frontend

```powershell
cd client
npm install
npm run dev
```

### Backend

Create `server/.env` using `server/.env.example` as a reference. Add your local PostgreSQL credentials.

```powershell
cd server
npm install
npm run dev
```

### ML Service

```powershell
cd ml-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

## Current Status

**Phase 0 — Environment and Project Setup**

- React + Vite frontend configured.
- Express backend and PostgreSQL connection configured.
- FastAPI health endpoint implemented.
- Git repository initialized.

Database schema, authentication, queue operations, real-time updates and ML predictions are still under development.

## Roadmap

Development follows the phases defined in the project specification, starting with database foundation, followed by authentication, queue management, frontend features, real-time updates, ML integration, testing and deployment.
