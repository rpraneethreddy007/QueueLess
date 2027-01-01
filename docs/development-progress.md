# QueueLess — Complete Development Progress, Engineering Record and Handoff

**Prepared:** 1 January 2027
**Repository:** https://github.com/rpraneethreddy007/QueueLess
**Local repository:** `C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess`
**Current branch (latest user-supplied local check):** `develop`
**Latest confirmed HEAD:** `47b0d4f feat(organizations): implement public discovery and approval workflow`
**Latest confirmed remote state:** GitHub `origin/develop` also points to `47b0d4f`; Phase 4 changes remain local and uncommitted.
**Purpose:** Detailed, source-aware development record and continuation instructions for the next QueueLess conversation.

---

# 1. Mandatory instructions for every future QueueLess chat

This document is a continuation record. It is not permission to redesign, restart, commit, push, or skip phases.

## 1.1 Source of truth and roadmap

1. `QueueLess_Project_Specification.md` is the authoritative source for product requirements, data rules, architecture, security, MVP scope and phase roadmap.
2. `QueueLess_Master_Execution_Plan.md` defines implementation slices, their order, tests and phase exit gates.
3. This `development-progress.md` records what has actually been implemented and verified.
4. The repository source code and database schema are authoritative for the current implementation. A handoff summary must never replace source inspection.
5. If a conflict exists, do not silently reconcile it. Identify the conflict and ask before changing requirements or architecture.

## 1.2 Development workflow

- Work on one small vertical slice at a time: database/backend, tests, frontend/API integration, and verification.
- Plan the complete phase before implementation, but present and implement it incrementally.
- Before writing or modifying code, inspect the complete relevant files and their dependencies: imports, route mounting, middleware, services, database schema/constraints, migrations, package scripts, tests and current Git diff.
- Show the exact files expected to change and explain why before a substantial edit.
- Give complete file contents when creating/replacing files. For an existing file, do not omit unchanged sections if the user needs a full replacement.
- Use beginner-friendly explanations, comments where useful, exact paths and Windows PowerShell commands.
- Group related PowerShell commands into one code block.
- Wait for the user's actual command output. Never say a test passed merely because a command was provided or because it is expected to pass.
- Preserve the user's code, staged changes, unstaged changes, untracked files and audit snapshots.
- Never run `git reset`, `git clean`, `git stash`, destructive checkout/restore, or overwrite files without explicit approval.
- Never stage, commit, or push without explicit user approval after reviewing the exact file list and diff.
- Never expose `.env`, passwords, session secrets, API keys, raw verification tokens or other credentials.
- Do not weaken validation, authorization, CSRF, rate limits, tests or database constraints to make a test pass.
- If a test assertion conflicts with actual data, inspect fixtures and database state first. Do not change correct application behavior just to satisfy stale test assumptions.
- Do not call QueueLess production-ready based on local tests.
- Do not begin Phase 4 until Phase 3's final review/exit gate is accepted by the user and the user explicitly authorizes Phase 4.

## 1.3 Evidence labels and date discipline

- **Confirmed by current user output:** an exact command/result was supplied in this conversation.
- **Previously reported by user:** a result was supplied earlier in the project, but the raw output is not reproduced in this latest closeout.
- **Source-reviewed:** the relevant source snapshot was inspected; this is not the same as runtime verification.
- **Not verified:** no evidence is available; do not silently upgrade this to passed.
- Historical commit/branch details are snapshots. Always re-check the live local repository before Git actions.

## 1.4 Communication style

The user wants direct, factual, actionable feedback. Avoid filler and false reassurance. Explain technical concepts clearly and briefly. The user has time available and prefers correctness over rushing.

---

# 2. Product overview and confirmed product decisions

QueueLess is a medium-scale, solo-developer, resume-oriented, browser-based virtual queue management platform. Customers discover organizations and services, join a queue remotely, receive a digital token and monitor queue progress. Organizations configure services, counters and staff; staff operate queues.

## 2.1 Core product model

- An organization can have multiple services.
- Every service uses a common service structure with a limited set of supported settings. Different organizations/services can configure those settings differently.
- Each service has its own queue and can have multiple counters working from the same FCFS queue.
- Queue joining is instant. Scheduled appointments are not part of the MVP.
- A customer can have at most one active queue entry in one organization at a time, even across that organization's different services.
- The same customer may have active queue entries at different organizations simultaneously.
- Once an entry is completed, cancelled or skipped, the customer can join another queue in that organization, subject to the exact queue-state rules.
- Queue order is FCFS and controlled by the backend/database, never by the frontend.
- The backend and PostgreSQL are authoritative for queue state, permissions, token allocation and queue order.
- A small ML regression model will estimate waiting time in a later phase. The queue must continue to work if the ML service is unavailable.
- Public queue information must not expose customer names, email addresses, phone numbers or private notes.

## 2.2 Roles

- Customer: browse, join, track and cancel their own eligible queue entry.
- Organization OWNER: after organization approval, manage their organization, services, operating hours, counters and staff.
- STAFF: access only their organization and assigned counter/service operations.
- Platform administrator: approve/reject applications and perform the limited platform-level actions described in the specification.

The platform administrator is separate from organization OWNER/STAFF memberships. A hidden React button is not authorization; every protected backend route must enforce access.

## 2.3 MVP exclusions

Do not introduce these unless the user explicitly changes the specification: payments, SMS/WhatsApp, native mobile apps, GPS discovery/maps, emergency/priority queues, automatic queue calling/skipping, arbitrary workflow builders, customer reviews/ratings, chat, advanced BI, Kubernetes, message brokers, or unnecessary microservices.

---

# 3. Technology stack and local environment

Last reported environment (verify if it has changed):

| Area            | Technology                                       |
| --------------- | ------------------------------------------------ |
| OS / shell      | Windows 11 / PowerShell                          |
| Frontend        | React 19, Vite 8, Tailwind CSS 4, React Router 7 |
| Backend         | Node.js 24, Express 5                            |
| Database        | PostgreSQL 19, `pg` connection pool              |
| Migrations      | `node-pg-migrate` through project scripts        |
| ML service      | Python 3.13, FastAPI                             |
| Version control | Git and GitHub                                   |

Reported versions:

- Node.js `v24.18.0`
- npm `11.16.0`
- Python `3.13.5`
- PostgreSQL `19`
- Git `2.55.0`
- Local database: `queueless_dev`
- PostgreSQL host/port/user: `localhost:5432`, `postgres`
- `psql.exe`: `C:\Program Files\PostgreSQL\19\bin\psql.exe`

Repository:

- Local: `C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess`
- Remote: `https://github.com/rpraneethreddy007/QueueLess`
- Branches: `main`, `develop`
- Phase 2 commit: `0d5ee17`, already pushed to `origin/develop`.

Database credentials and all secrets are stored locally in ignored environment files. Never ask the user to paste them or include them in handoff archives.

---

# 4. Phase-by-phase development history

## Phase 0 — Environment and project setup

**Status: COMPLETE.**

The repository and initial development environment were established.

Recorded work:

- GitHub repository connected.
- `main` and `develop` branches created.
- React + Vite frontend scaffolded in `client/`.
- Tailwind CSS configured.
- Express backend initialized in `server/`.
- Backend health endpoint implemented.
- PostgreSQL local database created and backend connection pool configured.
- FastAPI ML service scaffolded in `ml-service/` with a health endpoint.
- README and project documentation were created/updated.
- Initial dependency installation and basic lint/build/health checks were performed.

Relevant early commits include:

- `a02b36e feat(ml-service): initialize FastAPI health endpoint`
- `1d41b4f chore: complete phase 0 project setup` (main)
- `7c00de7 docs: finalize phase 0 handoff`

Do not recreate these foundations.

## Phase 1 — Database foundation

**Status: COMPLETE.**

PostgreSQL schema and database integrity foundation were implemented through migrations.

Recorded schema areas:

- users
- organizations
- organization memberships
- organization invitations
- services
- service operating hours
- service counters
- queue sessions
- queue entries
- queue entry events
- notifications
- email verification tokens

Recorded database work:

- Primary keys, foreign keys, unique constraints and check constraints.
- Queue-related indexes, including integrity for one active queue entry per customer per organization.
- Staff/counter assignment integrity rules.
- Automatic `updated_at` handling with database functions/triggers.
- Migration runner using `node-pg-migrate`.
- Migration tracking through `pgmigrations`.
- Development seed script with transaction handling, secure password hashing and idempotency.
- Seed data for demo owner, staff and customer; organization, services, operating hours, counters and memberships.
- Tests/checks for token uniqueness, active queue uniqueness, staff/counter relationship integrity, service organization consistency, trigger updates and repeatable seeding.

Recorded migration files:

- `server/migrations/1798369877751_initial-schema.sql`
- `server/migrations/1798372022096_database-integrity-triggers.sql`

Recorded Phase 1 commit:

- `990ed1f feat(db): complete phase 1 database foundation`

No Phase 3 migration was added. Do not add one in Phase 4 without inspecting the actual schema and proving a gap.

## Phase 2 — Authentication and authorization

**Status: COMPLETE, committed and pushed.**

Commit:

- `0d5ee17 feat(auth): implement Phase 2 authentication and authorization`

This commit was explicitly approved and pushed to `origin/develop`. Do not recommit Phase 2.

Recorded features:

- Registration and email verification.
- Password hashing.
- Login/logout.
- PostgreSQL-backed server-side sessions.
- Secure cookie, CORS and CSRF handling.
- Current-user endpoint and membership filtering.
- Active/deactivated account and session handling.
- Organization membership authorization.
- Separate platform-admin authorization.
- Rate limiting and error handling.
- Protected frontend routes and authentication context.

All 15 individual backend test scripts were reported passing:

1. `test-cookie-cors.js`
2. `test-csrf.js`
3. `test-current-user.js`
4. `test-deactivated-session.js`
5. `test-email-verification.js`
6. `test-error-handling.js`
7. `test-inactive-organization-membership.js`
8. `test-login.js`
9. `test-membership-filtering.js`
10. `test-organization-authorization.js`
11. `test-platform-admin.js`
12. `test-rate-limit.js`
13. `test-registration.js`
14. `test-resend-verification.js`
15. `test-session-persistence.js`

Backend lint, frontend lint/build, and manual browser authentication checks were reported passing in the Phase 2 handoff.

### Phase 2 known limitations retained for later

- Production email delivery provider is not integrated; development verification URL logging is used locally and production registration is disabled until delivery is configured.
- In-memory rate limiting is single-process; use a shared store before multi-instance deployment.
- Frontend API base URL was hardcoded to localhost; make it deployment-configurable before deployment.
- Production proxy/trusted-proxy and cross-origin cookie behavior need deployment verification.
- Some test sessions may persist until expiry.
- No formal automated React component/browser test suite was confirmed.
- Generic server `npm test` may be a placeholder; individual scripts were run directly.
- These are not reasons to reopen completed Phase 2 unless a later phase or deployment requires it.

---

# 5. Phase 3 — Public discovery and organization approval

**Status: IMPLEMENTED, SOURCE-REVIEWED AND LOCALLY VERIFIED; Phase 3 is committed and pushed as `47b0d4f`.**

Phase 3 was committed and pushed to `origin/develop` as `47b0d4f`. Phase 4 was subsequently authorized and implemented. The historical file lists and test evidence in this section describe Phase 3; the latest working-tree state is recorded in Sections 7 and 8.

## 5.1 Phase 3 goal and specification deliverables

Visitors can browse approved organizations and their public services. A signed-in, verified user can submit an organization application. A platform administrator can review and approve/reject pending applications. Approval makes the organization publicly discoverable; rejected/pending/suspended organizations remain private.

Specification deliverables:

- Public homepage and organization list.
- Organization detail page.
- Provider/organization application form.
- Admin pending-application dashboard.
- Approval/rejection workflow.
- Approved providers visible publicly.

## 5.2 Implemented backend API surface

Recorded endpoints:

| Method | Endpoint                                   | Purpose                                                                 |
| ------ | ------------------------------------------ | ----------------------------------------------------------------------- |
| GET    | `/api/v1/organizations`                    | Public organization directory with supported search/category/pagination |
| GET    | `/api/v1/organizations/:slug`              | Public organization detail                                              |
| GET    | `/api/v1/organizations/:slug/services`     | Active public services for an approved organization                     |
| POST   | `/api/v1/owner/organizations`              | Submit organization application                                         |
| GET    | `/api/v1/admin/organization-applications`  | Platform-admin pending applications                                     |
| PATCH  | `/api/v1/admin/organizations/:id/decision` | Approve or reject an application                                        |

The exact route registration, middleware order and request/response shapes must be checked against the actual source before any future modification. Do not invent or silently rename endpoints.

## 5.3 Backend behavior recorded as implemented

- Public endpoints expose approved/public organizations and safe fields only.
- Pending, rejected and suspended organizations are not publicly discoverable.
- Unavailable/non-public organization detail returns the same 404 behavior, avoiding disclosure of private organization existence.
- Public service list returns active services only.
- Application requires authenticated, verified and active user.
- New applications begin in `PENDING_APPROVAL`; there is no automatic approval.
- Organization and active OWNER membership are created in one database transaction.
- Duplicate pending applications are blocked, including concurrent submission protection using a transaction-level lock.
- Admin routes require authentication and platform-admin authorization on the backend.
- Admin decision changes are transactional.
- Invalid/repeated decisions are rejected.
- No Phase 3 database migration was added. Phase 4 later introduced the migration documented in Section 7.

## 5.4 Frontend work recorded as implemented

- Shared public layout and navigation.
- Homepage/hero section.
- Organization directory with search, category filtering and pagination.
- Loading, error, retry and empty states.
- Organization detail page and active service list.
- Authenticated organization application form.
- Platform-admin dashboard for pending applications.
- Approve/reject confirmation and feedback.
- Admin-only navigation and route protection.
- Application link is hidden when logged out; direct access to `/organizations/apply` was observed to return to the homepage.
- Public organization pages are available without login.

## 5.5 Phase 3 files

### Modified tracked files in the last confirmed Git status

- `client/src/App.jsx`
- `client/src/context/AuthContext.jsx`
- `client/src/lib/api.js`
- `client/src/pages/LoginPage.jsx`
- `server/scripts/test-current-user.js`
- `server/src/app.js`
- `server/src/controllers/session.controller.js`

### New/untracked Phase 3 frontend files in the last confirmed Git status

- `client/src/components/OrganizationDirectory.jsx`
- `client/src/components/PublicLayout.jsx`
- `client/src/pages/AdminDashboardPage.jsx`
- `client/src/pages/HomePage.jsx`
- `client/src/pages/OrganizationApplicationPage.jsx`
- `client/src/pages/OrganizationDetailsPage.jsx`

### New/untracked Phase 3 backend files in the last confirmed Git status

- `server/scripts/test-admin-organization-review.js`
- `server/scripts/test-organization-application.js`
- `server/scripts/test-public-organization-details.js`
- `server/scripts/test-public-organizations.js`
- `server/src/controllers/admin.controller.js`
- `server/src/controllers/organization.controller.js`
- `server/src/controllers/owner.controller.js`
- `server/src/routes/admin.routes.js`
- `server/src/routes/organization.routes.js`
- `server/src/routes/owner.routes.js`
- `server/src/services/admin.service.js`
- `server/src/services/organization.service.js`
- `server/src/utils/organization-validation.js`

The files above must be preserved. The actual repository is the canonical source. Audit text snapshots are supplementary and may predate later fixes.

## 5.6 Verification evidence supplied by user

### Phase 3 backend tests

| Script                                |  Reported result |
| ------------------------------------- | ---------------: |
| `test-public-organizations.js`        | 15 checks passed |
| `test-public-organization-details.js` | 14 checks passed |
| `test-organization-application.js`    | 10 checks passed |
| `test-admin-organization-review.js`   | 19 checks passed |

Backend ESLint was reported passing.

### Phase 2 regression tests

All 15 Phase 2 scripts listed in Section 4 were re-run after Phase 3 changes and reported passing.

### Frontend

- `npm run lint` reported passing.
- `npm run build` reported passing.
- Recorded build output: JavaScript 298.30 kB (90.23 kB gzip); CSS 29.08 kB (6.03 kB gzip).

### Manual browser flow reported passing

- Public directory and organization details load.
- Pending/rejected organizations are not publicly visible.
- Application route is inaccessible while logged out.
- Admin route sends logged-out user to login.
- Logged-in non-admin is blocked from admin page.
- Admin dashboard lists pending applications.
- Admin can approve/reject.
- Approval publishes the organization.
- Rejection keeps the organization private.
- Admin list refresh/retry behavior works.

These results are user-supplied evidence from the current development work. The next chat must not claim it personally reran these tests unless new output is supplied.

## 5.7 Current-user test correction

A stale assertion in `server/scripts/test-current-user.js` expected `customer@demo.queueless.local` to have no memberships. Read-only PostgreSQL inspection showed two active OWNER memberships (one pending organization and one approved organization). The current-user controller correctly returned active memberships. The test was updated to compare the API response against actual active DB membership rows.

Important rule: do not change controller behavior or weaken authorization to satisfy stale test data. Inspect database rows and fixtures first.

## 5.8 Deliberately deferred: My Applications

Do not silently expand Phase 3 to add this.

Later, add a user-scoped API and frontend page where a signed-in applicant can see only their own organization applications:

- `PENDING_APPROVAL`
- `APPROVED`
- `REJECTED`
- rejection reason when available

Security requirements:

- Never expose another user's applications.
- Never reuse the admin pending-application endpoint for the applicant view.
- Derive user identity from the authenticated session, not a client-supplied user ID.

This was explicitly deferred to keep Phase 3 within its agreed scope. Carry it into future handoffs and a suitable later phase.

## 5.9 Phase 3 closeout record (historical)

Phase 3 source and behavior were reviewed, local verification was reported, and the phase was subsequently committed and pushed. The final confirmed commit is `47b0d4f`. The checklist below records the closeout discipline used; it is not a list of outstanding Phase 3 tasks:

1. Confirm branch and HEAD.
2. Confirm no unexpected staged changes.
3. Confirm `git status --short` and preserve every listed modified/untracked file.
4. Inspect `.gitignore`; the user intentionally added `docs/` and wants it ignored. Do not remove that rule.
5. Do not require or generate `AI_WORKING_CONTEXT.md`. The user explicitly does not need that file.
6. Review `git diff --check`; LF/CRLF warnings alone are not whitespace errors.
7. Review complete Phase 3 source files, route mounting, middleware, validation, SQL, transaction/locking behavior, response shapes and tests.
8. Verify the current-user regression test change is consistent with current DB fixtures.
9. Check the admin application query for duplicate rows/cardinality and the relevant DB uniqueness constraints.
10. Check application field validation lengths against actual DB column lengths.
11. Review reviewer/timestamp audit fields only if required by the specification/current schema; do not add a migration speculatively.
12. Re-run backend lint and all 19 Phase 3 checks, then all 15 Phase 2 regression scripts, and frontend lint/build. Record exact output.
13. Recheck browser flows and public privacy boundaries if the browser environment is available.
14. Verify no private applicant/customer data is returned by public endpoints.
15. Compare every Phase 3 deliverable against the exit gate in the master plan.
16. Update this progress record only after final evidence is checked.
17. Present the exact proposed Git file list and diff summary. Do not stage, commit or push unless the user explicitly approves.

**Phase 3 exit gate from the master plan:** visitor browses approved organizations and services; authenticated user submits an application; platform admin approves/rejects; approved organizations become public; no private data leaks. Search/filter/pagination are validated and parameterized; non-admin roles cannot access admin routes; frontend lint/build and browser flow pass.

---

# 6. Git state, branch history and preservation rules

## 6.1 Latest confirmed Git state (1 January 2027)

The latest user-supplied PowerShell output was run from:

`C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess`

It reported:

- Current branch: `develop`.
- Local HEAD: `47b0d4f feat(organizations): implement public discovery and approval workflow`.
- `origin/develop` at the same commit.
- GitHub read-only branch lookup independently returned the full SHA `47b0d4feccea23950375ce0774679f3b8c6c8bf1`.
- No Phase 4 commit exists yet.
- The Phase 4 working tree has modified tracked files and many new/untracked files.
- No `git add`, commit, push, reset, clean, stash, or restore was performed during the closeout review.

The local and remote `develop` branches were aligned at the Phase 3 commit at the time of the check. Do not assume this remains true after the date of this document; verify before any future Git operation.

## 6.2 Exact modified tracked paths from the latest status

```text
.gitignore
client/index.html
client/package-lock.json
client/package.json
client/src/App.jsx
client/src/components/ProtectedRoute.jsx
client/src/index.css
client/src/lib/api.js
client/src/pages/LoginPage.jsx
client/vite.config.js
docs/development-progress.md
server/src/app.js
server/src/middleware/organization.middleware.js
server/src/middleware/rate-limit.middleware.js
server/src/routes/owner.routes.js
```

The progress document is an already tracked file. The fact that `.gitignore` contains a `docs/` rule does not make an already tracked file untracked or prevent its modifications from appearing in `git status`. The user's latest `git check-ignore -v docs/development-progress.md` produced no output, consistent with this file remaining tracked.

## 6.3 Exact untracked paths from the latest status

Frontend:

```text
client/src/components/DashboardLayout.jsx
client/src/pages/AcceptInvitationPage.jsx
client/src/pages/AcceptInvitationPage.test.jsx
client/src/pages/CountersPage.jsx
client/src/pages/CountersPage.test.jsx
client/src/pages/DashboardOverviewPage.jsx
client/src/pages/OperatingHoursPage.jsx
client/src/pages/OperatingHoursPage.test.jsx
client/src/pages/OrganizationSettingsPage.jsx
client/src/pages/OrganizationSettingsPage.test.jsx
client/src/pages/RegisterPage.jsx
client/src/pages/RegisterPage.test.jsx
client/src/pages/ServicesPage.jsx
client/src/pages/ServicesPage.test.jsx
client/src/pages/StaffPage.jsx
client/src/pages/StaffPage.test.jsx
client/src/pages/VerifyEmailPage.jsx
client/src/pages/VerifyEmailPage.test.jsx
client/src/test/setup.js
```

Phase 4 database migration and backend test scripts:

```text
server/migrations/1798694640000_phase-4-service-configuration.sql
server/scripts/test-phase4-counter-management.js
server/scripts/test-phase4-operating-hours.js
server/scripts/test-phase4-organization-management.js
server/scripts/test-phase4-service-management.js
server/scripts/test-phase4-staff-invitation-acceptance.js
server/scripts/test-phase4-staff-invitation-lifecycle.js
server/scripts/test-phase4-staff-invitations.js
```

Phase 4 backend controllers and routes:

```text
server/src/controllers/counter-configuration.controller.js
server/src/controllers/operating-hours.controller.js
server/src/controllers/owner-configuration.controller.js
server/src/controllers/staff-invitation-acceptance.controller.js
server/src/controllers/staff-invitation.controller.js
server/src/routes/staff.routes.js
```

Phase 4 backend services:

```text
server/src/services/counter-configuration.service.js
server/src/services/operating-hours.service.js
server/src/services/owner-configuration.service.js
server/src/services/staff-invitation-acceptance.service.js
server/src/services/staff-invitation.service.js
```

Phase 4 backend validation:

```text
server/src/utils/counter-configuration-validation.js
server/src/utils/operating-hours-validation.js
server/src/utils/organization-configuration-validation.js
server/src/utils/service-configuration-validation.js
server/src/utils/staff-invitation-acceptance-validation.js
server/src/utils/staff-invitation-validation.js
```

Preserve every path above. This is a snapshot, not a permanent claim about the current working tree. Run `git status --short` again before preparing any commit.

## 6.4 `git diff --stat` snapshot

The user supplied this tracked-file diff summary:

- 15 tracked paths changed.
- 2,567 insertions and 316 deletions in tracked diffs.
- This statistic does not include the contents of untracked files.
- `docs/development-progress.md` accounted for a large tracked diff because the document had been substantially edited before this final rewrite.

## 6.5 `git diff --check` findings

The supplied check reported trailing whitespace in the added metadata lines at the top of the then-current `docs/development-progress.md`. It also emitted LF-to-CRLF working-copy warnings for several files.

A later byte/line-ending inspection of the progress document reported:

- First bytes: `23 20 51 75` (`# Qu`), so no UTF-8 BOM was present.
- 38,685 bytes at that point.
- 825 LF line endings.
- 0 CRLF line endings.
- 0 standalone CR line endings.

Interpretation:

- The trailing whitespace was a real cleanup item in the progress document.
- LF/CRLF conversion messages are warnings, not proof of a code defect.
- Do not globally normalize line endings or change `.gitattributes`/Git settings merely to silence warnings.
- The rewritten progress document should use UTF-8 without BOM and consistent LF line endings.

## 6.6 Git safety and commit protocol

- Preserve all modified, staged, and untracked user files.
- Never use `git reset`, `git clean`, `git stash`, destructive checkout/restore, or force-push without explicit approval.
- Never run `git add -A`.
- Before any commit, inspect tracked unstaged changes, staged changes, and untracked files independently.
- The user must approve the exact proposed file list and commit message before staging/committing.
- The user must separately approve pushing if not already included in the explicit approval.
- Keep Phase 4 in one logical commit or a small set of logical commits only if the user approves that plan.
- Do not add the ignored/local progress document to a commit unless the user explicitly changes the documentation policy.
- Do not change the `.gitignore` `docs/` rule to force local handoff files into Git.
- Never include `.env`, raw tokens, session secrets, API keys, local credentials, `node_modules`, `.venv`, or build output.
- A successful local test run does not imply production readiness.

## 6.7 Phase 4 commit status

**Not committed and not pushed as of the latest supplied status.**

The Phase 4 candidate set includes the modified and untracked source/test/migration files listed in Sections 6.2 and 6.3, subject to a fresh review. The exact commit candidate list must be regenerated from the current working tree; do not stage based solely on this historical list.

---

# 7. Phase 4 — Service configuration: complete implementation record

**Status: IMPLEMENTED; core source integration reviewed; local verification evidence supplied by the user; lifecycle test now passed. Not committed or pushed.**

Phase 4 was authorized after Phase 3. Its agreed purpose was to let approved organization owners configure their organization profile, services, operating hours, counters, and staff access, while enforcing organization boundaries and keeping pending organizations read-only.

## 7.1 Phase 4 decisions confirmed before implementation

These are product decisions, not suggestions to revisit:

1. **Organization profile:** owners can edit exactly six fields:
   - Organization name.
   - Description.
   - Category.
   - Address/location text.
   - Public contact email.
   - Timezone.
2. **Pending organizations:** an owner whose organization is not approved can view the organization profile/settings but cannot edit configuration. Do not allow service/counter/staff configuration before approval.
3. **Common service structure:** all services use the same supported field structure. Do not introduce arbitrary per-industry workflows or custom workflow builders.
4. **New services:** created inactive. An owner activates a service only after its operating hours and at least one active counter are configured.
5. **Service removal:** deactivate rather than physically delete. Preserve queue/history relationships. Deactivation does not cancel tickets.
6. **Operating hours:** seven days per week; one interval per day; explicit open/closed state; strict 24-hour `HH:MM`; no overnight interval; use the organization's IANA timezone.
7. **Hours changes:** apply to future queue eligibility only. They do not cancel or invalidate existing queue tickets.
8. **Counter staffing:** one staff member per counter; one staff member may be assigned to multiple counters.
9. **Eligible staff:** assignment requires an active `STAFF` membership in the same organization. Owners, inactive memberships, inactive users, and cross-organization staff are not eligible.
10. **Counter safety:** a counter cannot be deactivated or reassigned while it has a ticket in `CALLED` or `SERVING`; return a conflict (409) rather than silently disrupting service.
11. **Invitation security:** cryptographically random token; store only SHA-256 hash; seven-day expiry; authenticated invitee must have an email matching the invitation; one-time acceptance; acceptance activates a `STAFF` membership.
12. **Invitation lifecycle:** pending invitations can be revoked; expired or revoked invitations can be resent with a new token; old tokens must remain unusable.
13. **Email delivery:** provider integration is deferred to Phase 8. Development may return a local invite URL; production must not expose raw invitation tokens and returns an unavailable/not-configured response until delivery is implemented.
14. **Dashboard destinations:** Overview, Services, Queue Operations, Counters, Staff, Operating Hours, Queue History, Reports, and Organization Settings. Phase 4 implements only Overview/basic dashboard, Services, Counters, Staff, Operating Hours, and Organization Settings. Queue Operations, Queue History, and Reports are later work; do not add empty placeholder pages.
15. **Shared dashboard:** owners and staff share the dashboard shell with role-aware navigation. Staff cannot manage organization profile, services, counters, hours, or invitations. Staff queue operations belong to a later queue phase.
16. **Queue API:** queue read/operation APIs are deferred to later queue phases. Phase 4 includes only the minimum DB protection needed for counter safety.
17. **Invitation onboarding:** invitation acceptance page is required and must handle login/register/verification, token validation, success, expired, revoked, invalid, and already-used states.
18. **Invitation onboarding flow — Option B:** registration and email verification are independent of the invitation token. An invitee registers (if needed), verifies their email, logs in, then reopens the original invitation URL to accept. The invitee must retain the original invite URL. Do not append the invitation token to registration or verification URLs. Do not reopen Option A.
19. **Design direction:** professional business dashboard; light content canvas; restrained blue accent; dark sidebar; consistent typography and spacing; responsive navigation/hamburger; accessible focus states; moderate information density; minimal decoration.

## 7.2 Phase 4 architecture and cross-layer relationships

The Phase 4 work extends the existing stack rather than creating a new architecture:

```text
React/Vite client
  ├─ AuthContext: authenticated user and organization memberships
  ├─ ProtectedRoute: session restoration and safe login return path
  ├─ DashboardLayout: selected organization, role-aware navigation,
  │  organization overview loading/error state, shared outlet context
  ├─ Owner configuration pages
  │  ├─ Services
  │  ├─ Counters
  │  ├─ Operating Hours
  │  ├─ Staff
  │  └─ Organization Settings
  └─ Public onboarding pages
     ├─ Register
     ├─ Verify Email
     └─ Accept Staff Invitation

Express API
  ├─ Existing auth/session/CSRF middleware
  ├─ Existing organization membership/owner authorization
  ├─ Owner configuration routes/controllers/services/validators
  ├─ Staff invitation acceptance route/controller/service/validator
  └─ PostgreSQL transaction and integrity rules

PostgreSQL
  ├─ Existing organizations/services/hours/counters/memberships
  ├─ Phase 4 invitation lifecycle columns/indexes
  └─ Existing queue-entry relationship used to protect active counters
```

Important boundaries:

- React navigation and disabled controls improve UX; backend middleware independently enforces owner/organization/approval permissions.
- Organization IDs are taken from authenticated membership and route parameters are checked against that membership. A client-supplied ID never grants access.
- The organization profile timezone is the time-zone context for operating-hours interpretation.
- A service is created inactive. Activation checks the required hours and active counter configuration.
- Operating-hours and counter mutations coordinate with service activation through service-row locking, preventing a concurrent activation from observing a partially configured service.
- Counter assignment is checked both in the API/service layer and by a PostgreSQL trigger.
- Invitation tokens are not stored in plaintext. The browser submits the raw token only at acceptance; the backend hashes it and looks up/locks the invitation record.
- The database is authoritative. Frontend state is a presentation of API results and is not a permission or integrity boundary.

## 7.3 Backend implementation

### 7.3.1 Organization profile and service configuration

Implemented backend areas:

- Organization configuration read/update.
- Service creation, update, and activation/deactivation.
- Owner authorization and organization scoping.
- Validation utilities for organization and service payloads.
- Transactional service state changes.

Organization profile fields and validation:

| Field          | Contract                                                                   |
| -------------- | -------------------------------------------------------------------------- |
| `name`         | Required, trimmed, maximum 150 characters                                  |
| `description`  | Nullable text                                                              |
| `category`     | Required, maximum 80 characters                                            |
| `addressText`  | Nullable location/address text                                             |
| `contactEmail` | Nullable, normalized lowercase and email-validated, maximum 255 characters |
| `timezone`     | Required/validated IANA timezone, maximum 80 characters                    |

Unsupported fields and empty update payloads are rejected. The backend locks the organization during update and requires an active OWNER membership and an approved organization for mutation. The settings page can still render the profile read-only for a pending owner.

Service lifecycle:

- Service creation explicitly inserts `is_active = FALSE`.
- Owner can update supported service fields.
- Activation checks that exactly seven operating-hours rows exist and that at least one active counter exists.
- Deactivation is a status change, not a physical delete.
- Existing queue records are not deleted or cancelled by service deactivation.
- Service row locking coordinates activation with operating-hours and counter configuration changes.

### 7.3.2 Operating hours

Implemented behavior:

- Exactly seven unique weekday records, numbered 0–6.
- Strict `HH:MM` 24-hour validation.
- A closed day must have null opening/closing values.
- An open day must have both values and opening time strictly earlier than closing time.
- Overnight intervals are rejected.
- Replacement is transactional and the response is checked for all seven days.
- Database uniqueness and check constraints back up application validation.
- Organization timezone is validated as an IANA timezone and is the context for schedule interpretation.
- Updating hours affects future joining eligibility; it does not mutate existing queue tickets.

### 7.3.3 Counters and staff assignment

Implemented behavior:

- Counter create/update/activate/deactivate under owner authorization and organization scope.
- Staff assignment requires same-organization membership, role `STAFF`, membership status `ACTIVE`, and an active user account.
- One staff member per counter; one staff member may have multiple counters.
- Database trigger validates the same-organization active STAFF assignment.
- A separate membership-protection trigger prevents deletion/role/status changes that would invalidate an assigned staff member.
- Counter assignment change or deactivation checks for an active `CALLED` or `SERVING` queue entry and returns conflict instead of disrupting it.
- The active-ticket check is scoped by counter and active ticket status.

The future queue phase must re-check concurrency behavior as queue transitions are implemented. Phase 4's source review did not establish full runtime race-proofing for future queue-operation concurrency.

### 7.3.4 Staff invitation creation/list/revoke/resend

Implemented invitation behavior:

- Secure random invitation token generated with Node crypto (`randomBytes(32)`).
- SHA-256 token hash stored in the database; raw token is not stored.
- Seven-day expiry.
- Owner can create and list invitations for their approved organization.
- Invitation response fields are safe: `id`, `email`, `role`, `status`, `expiresAt`, `acceptedAt`, `revokedAt`, and `createdAt`; `token_hash` is not exposed.
- Revoke is allowed only for `PENDING`.
- Resend is allowed only for `EXPIRED` or `REVOKED`.
- Resend invalidates the old expired/revoked invitation and creates a replacement with a new token/hash and new seven-day expiry.
- A pending invitation cannot be resent.
- Accepted invitations cannot be revoked or resent.
- Cross-organization invitation IDs are not accessible.
- Staff and non-members cannot use owner invitation lifecycle endpoints.
- In production, raw invite URLs/tokens are never returned. Until the Phase 8 email provider is integrated, production resend is unavailable rather than exposing the token.
- Development-only invite URL behavior is intentionally limited to local development.

Known endpoint paths confirmed during source review:

| Method  | Endpoint                                                                             | Purpose                           |
| ------- | ------------------------------------------------------------------------------------ | --------------------------------- |
| `GET`   | `/api/v1/owner/organizations/:organizationId/staff-invitations`                      | List invitations                  |
| `POST`  | `/api/v1/owner/organizations/:organizationId/staff-invitations`                      | Create invitation                 |
| `PATCH` | `/api/v1/owner/organizations/:organizationId/staff-invitations/:invitationId/revoke` | Revoke pending invitation         |
| `POST`  | `/api/v1/owner/organizations/:organizationId/staff-invitations/:invitationId/resend` | Resend expired/revoked invitation |
| `POST`  | `/api/v1/staff/invitations/accept`                                                   | Accept invitation                 |

### 7.3.5 Invitation acceptance

Acceptance route is authenticated and rate-limited. The service:

1. Receives the raw invitation token from the authenticated user.
2. Hashes the token with SHA-256.
3. Locks the matching invitation row.
4. Rejects invalid, revoked, expired, or already accepted invitations with stable error codes/statuses.
5. Verifies that the authenticated user's normalized email matches the invited email.
6. Locks/checks the organization and requires it to be approved.
7. Rejects incompatible existing memberships and prevents OWNER downgrade.
8. Reactivates an eligible existing `INVITED`/`REMOVED` STAFF membership or inserts a new STAFF membership.
9. Marks the invitation accepted in the same transaction.

Known error mapping from the reviewed implementation:

| Error code                         | HTTP status |
| ---------------------------------- | ----------: |
| `INVITATION_INVALID`               |         400 |
| `INVITATION_EXPIRED`               |         410 |
| `INVITATION_REVOKED`               |         410 |
| `INVITATION_ALREADY_ACCEPTED`      |         409 |
| `INVITATION_EMAIL_MISMATCH`        |         403 |
| `ORGANIZATION_NOT_FOUND`           |         404 |
| `ORGANIZATION_NOT_APPROVED`        |         403 |
| `USER_ALREADY_ORGANIZATION_MEMBER` |         409 |
| `OWNER_MEMBERSHIP_EXISTS`          |         409 |
| `VALIDATION_ERROR`                 |         400 |

The acceptance service uses row locking and a transaction to avoid double acceptance. One robustness observation from source review: its catch path performs rollback without the guarded rollback pattern used by some sibling services. No runtime defect was demonstrated; do not change it speculatively. If revisited, preserve the original error if rollback itself fails and add a focused test.

### 7.3.6 Backend file inventory

New Phase 4 backend files:

```text
server/migrations/1798694640000_phase-4-service-configuration.sql

server/src/controllers/counter-configuration.controller.js
server/src/controllers/operating-hours.controller.js
server/src/controllers/owner-configuration.controller.js
server/src/controllers/staff-invitation-acceptance.controller.js
server/src/controllers/staff-invitation.controller.js

server/src/routes/staff.routes.js

server/src/services/counter-configuration.service.js
server/src/services/operating-hours.service.js
server/src/services/owner-configuration.service.js
server/src/services/staff-invitation-acceptance.service.js
server/src/services/staff-invitation.service.js

server/src/utils/counter-configuration-validation.js
server/src/utils/operating-hours-validation.js
server/src/utils/organization-configuration-validation.js
server/src/utils/service-configuration-validation.js
server/src/utils/staff-invitation-acceptance-validation.js
server/src/utils/staff-invitation-validation.js

server/scripts/test-phase4-counter-management.js
server/scripts/test-phase4-operating-hours.js
server/scripts/test-phase4-organization-management.js
server/scripts/test-phase4-service-management.js
server/scripts/test-phase4-staff-invitation-acceptance.js
server/scripts/test-phase4-staff-invitation-lifecycle.js
server/scripts/test-phase4-staff-invitations.js
```

Existing backend files modified for Phase 4:

```text
server/src/app.js
server/src/middleware/organization.middleware.js
server/src/middleware/rate-limit.middleware.js
server/src/routes/owner.routes.js
```

### 7.3.7 Migration and database state

Migration:

`server/migrations/1798694640000_phase-4-service-configuration.sql`

Reviewed migration responsibilities:

- Changes the default for newly created services to inactive; existing service values are retained.
- Adds invitation `revoked_at` support and a check preventing accepted/revoked timestamp combinations from being simultaneously set.
- Checks for duplicate unaccepted/unrevoked invitations before creating a partial unique index on organization and email.
- Down migration marks revoked invitations unusable/expired before removing the `revoked_at` column, preserving invalidation semantics.

The user confirmed the Phase 4 migration was applied locally. **Do not rerun the migration just because this handoff is being read.** Before any future migration operation, inspect `pgmigrations` and the live database. Never edit an applied migration to change its behavior; create a new migration if a real schema correction is required.

The database schema and constraints were reviewed as part of the Phase 4 integration audit. The Phase 4 migration is additive to the earlier schema. No speculative migration should be added.

## 7.4 Frontend implementation

### 7.4.1 Dashboard shell and role boundaries

Implemented shared dashboard shell:

- Organization selection from authenticated memberships.
- Overview data loaded for the selected organization.
- Loading/error states and request cancellation/version protection against stale organization responses.
- Shared outlet context provides organization, membership, loading, and error state to child pages.
- Owner-only navigation for Services, Counters, Operating Hours, and Staff appears only for an approved OWNER.
- Organization Settings is visible to an OWNER even when the organization is pending, allowing read-only profile inspection.
- Staff can use the shared dashboard shell but do not receive owner configuration navigation.
- Backend authorization remains authoritative even if a user manually navigates to a URL.

The settings page checks role itself. Pending owners see disabled/read-only fields. Non-owners are blocked.

### 7.4.2 Services page

Implemented service list/configuration UI using the common service model. It supports loading, error/retry, empty state, owner actions and service status/configuration feedback. Service creation begins inactive; activation is subject to backend prerequisites.

### 7.4.3 Counters page

Implemented counter management UI for creating and managing counters and assigning eligible staff. It handles loading/error/empty states, validation/API feedback and conflict responses from backend rules.

### 7.4.4 Operating Hours page

Implemented seven-day editor with open/closed controls and time values. UI validation supports the backend contract; invalid or overnight ranges are rejected by the backend regardless of UI behavior.

### 7.4.5 Staff page

Implemented staff invitation/assignment management interface:

- List invitations and their lifecycle statuses.
- Create invitation.
- Revoke pending invitation.
- Resend expired/revoked invitation.
- Display the development invite URL only when returned by the backend.
- Assign eligible staff to counters through the supported counter workflow.
- Handle loading, errors, refresh, success, and conflict states.

### 7.4.6 Organization Settings page

Implemented six-field organization profile form:

- `name`
- `description`
- `category`
- `addressText`
- `contactEmail`
- `timezone`

It loads the selected organization profile, trims and normalizes form values before submission, submits only the six supported fields, refreshes organization context after a successful save, displays validation/API errors, supports reset, and handles pending-owner read-only state. A refresh failure after a successful save is not falsely presented as if the profile update itself failed.

The page is isolated by organization identity so a switch between organizations does not intentionally reuse the prior organization's form state. The test suite supplied at this point did not include a dedicated organization-switch regression test; do not claim that scenario was independently tested.

### 7.4.7 Registration, email verification and invitation acceptance

Added frontend onboarding pages:

- `RegisterPage.jsx`
- `VerifyEmailPage.jsx`
- `AcceptInvitationPage.jsx`

Updated route integration, login behavior, protected-route return path handling, and API helpers.

Registration/verification contract:

- Registration accepts full name, email, and password.
- Email is normalized.
- Password minimum is 12 characters and maximum is 72 UTF-8 bytes, matching backend validation.
- Email verification submits the token to the existing verification endpoint.
- Resend verification is supported through the existing public endpoint.
- Production email delivery remains unavailable until the Phase 8 provider is integrated; development logs/links are local-only.

Invitation acceptance flow is Option B:

1. Invitee opens original invitation URL.
2. If not authenticated, the page redirects to login while preserving the invitation URL/token in route state.
3. If account creation is needed, invitee registers independently.
4. Invitee verifies email independently.
5. Invitee logs in.
6. Invitee reopens the original invitation URL and accepts.
7. The client refreshes authenticated user/membership context after successful acceptance.

Do not attach invitation tokens to registration or email-verification links. The original invite URL must be retained by the invitee.

### 7.4.8 Frontend file inventory

New frontend files:

```text
client/src/components/DashboardLayout.jsx

client/src/pages/AcceptInvitationPage.jsx
client/src/pages/AcceptInvitationPage.test.jsx
client/src/pages/CountersPage.jsx
client/src/pages/CountersPage.test.jsx
client/src/pages/DashboardOverviewPage.jsx
client/src/pages/OperatingHoursPage.jsx
client/src/pages/OperatingHoursPage.test.jsx
client/src/pages/OrganizationSettingsPage.jsx
client/src/pages/OrganizationSettingsPage.test.jsx
client/src/pages/RegisterPage.jsx
client/src/pages/RegisterPage.test.jsx
client/src/pages/ServicesPage.jsx
client/src/pages/ServicesPage.test.jsx
client/src/pages/StaffPage.jsx
client/src/pages/StaffPage.test.jsx
client/src/pages/VerifyEmailPage.jsx
client/src/pages/VerifyEmailPage.test.jsx
client/src/test/setup.js
```

Modified frontend files:

```text
client/index.html
client/package.json
client/package-lock.json
client/src/App.jsx
client/src/components/ProtectedRoute.jsx
client/src/index.css
client/src/lib/api.js
client/src/pages/LoginPage.jsx
client/vite.config.js
```

## 7.5 Automated frontend testing foundation

A formal frontend test harness was added because the project previously had no confirmed React component/browser test framework.

Installed packages reported by the user:

- `vitest@5.1.2`
- `@testing-library/react@16.3.3`
- `@testing-library/user-event@14.6.15`
- `@testing-library/jest-dom@8.0.0`
- `jsdom@31.3.0`

Configuration:

- `client/vite.config.js` configures Vitest with jsdom.
- Setup file: `client/src/test/setup.js`.
- Setup imports `@testing-library/jest-dom/vitest`, registers React Testing Library cleanup after each test, and uses Vitest hooks.
- Client scripts include `npm test` (`vitest run`) and `npm run test:watch` (`vitest`).

Test files:

- `ServicesPage.test.jsx`
- `CountersPage.test.jsx`
- `OperatingHoursPage.test.jsx`
- `StaffPage.test.jsx`
- `OrganizationSettingsPage.test.jsx`
- `RegisterPage.test.jsx`
- `VerifyEmailPage.test.jsx`
- `AcceptInvitationPage.test.jsx`

### Important frontend debugging history

1. Initial ServicesPage tests exposed duplicate React trees because cleanup was missing.
2. Explicit cleanup was added to the test setup. ServicesPage tests then passed.
3. StaffPage loading regression:
   - A proposed fix initially caused multiple tests to fail.
   - Exact source/test review found that the initial organization-loading effect did not update `loadedOrganizationId`, while explicit refresh did.
   - The minimal correction updates `loadedOrganizationId` in the guarded `finally` path.
   - Request-version and abort guards were retained so a stale organization request cannot overwrite the current organization.
   - The user then supplied a successful full frontend run.
4. OrganizationSettingsPage:
   - Initial pending-organization read-only rendering changed the form into static text and broke a test that expected the labeled field to remain disabled.
   - An unused `EMPTY_FORM` constant also caused lint failure.
   - The component was corrected to keep the form controls visible but disabled/read-only for pending organizations and to remove the unused constant.
   - The user then supplied 11/11 settings tests and a full 80/80 suite pass.

Do not repeat these failed approaches. Inspect exact current code and test expectations before proposing another fix.

## 7.6 Phase 4 backend integration test inventory and evidence

Scripts:

```text
server/scripts/test-phase4-organization-management.js
server/scripts/test-phase4-service-management.js
server/scripts/test-phase4-counter-management.js
server/scripts/test-phase4-operating-hours.js
server/scripts/test-phase4-staff-invitations.js
server/scripts/test-phase4-staff-invitation-acceptance.js
server/scripts/test-phase4-staff-invitation-lifecycle.js
```

Evidence status:

| Test area                    | Evidence                                                                                                                     |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Organization management      | User previously reported successful Phase 4 backend verification; no exact assertion count preserved here                    |
| Service management           | User previously reported successful Phase 4 backend verification; no exact assertion count preserved here                    |
| Counter management           | User reported `ALL PHASE 4 COUNTER MANAGEMENT TESTS PASSED`; 26 integration assertions were reported in the earlier test run |
| Operating hours              | User reported test script passed; exact assertion count is not preserved here                                                |
| Staff invitation create/list | User reported 20 assertions passed and `ALL PHASE 4 STAFF INVITATION TESTS PASSED`                                           |
| Staff invitation acceptance  | User reported 13 assertions passed and `ALL PHASE 4 STAFF INVITATION ACCEPTANCE TESTS PASSED`                                |
| Staff invitation lifecycle   | Latest user-supplied output: **22/22 assertions passed**                                                                     |

The latest lifecycle test output confirmed:

1. Owner revokes pending invitation.
2. Revoked token cannot be accepted.
3. Already revoked invitation cannot be revoked again.
4. Expired invitation cannot be revoked.
5. Owner resends expired invitation.
6. Replacement token stored as SHA-256 hash.
7. Replacement invitation receives a new seven-day expiry.
8. Previous expired invitation is invalidated during resend.
9. Old expired invitation token remains unusable.
10. Pending invitation cannot be resent.
11. Replacement invitation can be revoked.
12. Owner resends revoked invitation.
13. Resending generates a different secure token.
14. Old token cannot be used after resend.
15. New replacement token can be accepted.
16. Accepted invitation cannot be revoked.
17. Accepted invitation cannot be resent.
18. Cross-organization invitation access is blocked.
19. Staff cannot revoke invitations.
20. Staff cannot resend invitations.
21. Non-member cannot revoke invitations.
22. Invalid invitation ID is rejected.

**Confirmed output:** `ALL PHASE 4 STAFF INVITATION LIFECYCLE TESTS PASSED`.

## 7.7 Phase 4 frontend test/lint/build evidence

The latest user-supplied output reported:

- 8 test files passed.
- 80 tests passed.
- `npm run lint` passed with no errors.
- `npm run build` passed with Vite `8.4.6`.
- Build output reported JavaScript bundle `index-CATQqSjW.js`, 387.58 kB (gzip 105.88 kB).

The 80-test total included the new OrganizationSettingsPage suite (11 tests) and onboarding tests (28 tests), in addition to service, counter, operating-hours, and staff page tests.

Do not report a separate organization-switching regression test as passed; no dedicated test was established in the supplied suite.

## 7.8 Phase 4 source integration review findings

The user supplied `QueueLess_Phase4_Final_Integration_Review.txt` (18,325 lines, generated 1 January 2027 at 12:12:01) containing the relevant current frontend, backend, migration and test source files. The bundle reported no missing files. The integration review covered route wiring, role boundaries, services, hours, counters, invitation lifecycle and migration behavior.

Findings:

- App route mounting and dashboard access checks were consistent with the reviewed route/component contracts.
- ProtectedRoute waits for session restoration and preserves requested URL on login redirect.
- Invitation acceptance is outside the protected dashboard route and manages authentication itself.
- Approved OWNER gets configuration navigation; pending OWNER can open settings read-only; STAFF does not get owner configuration access.
- Backend config and invitation endpoints independently enforce owner/organization/approval authorization.
- Dashboard, services and counters include abort/request-version safeguards for stale requests.
- Service creation starts inactive; activation checks seven operating-hours rows and at least one active counter.
- Hours validation requires seven unique weekdays and strict non-overnight ranges; database checks back it up.
- Counter staff eligibility is checked in application code and by a database trigger.
- Counter deactivation/reassignment checks for `CALLED`/`SERVING` entries.
- Invitation tokens are random, hashed, expiring and single-use; revoke/resend semantics are enforced transactionally.
- Migration includes invitation revocation state and a partial unique index after checking for duplicates.
- No confirmed Phase 4 functional or security defect was found in the reviewed source.

Caveats:

- This was a source integration review, not proof of production deployment behavior.
- No dedicated organization-switch regression test was present in the frontend suite.
- Future queue-transition concurrency around counter active-ticket checks must be revisited when queue operations are implemented.
- The invitation acceptance rollback error-handling observation is a robustness note, not a demonstrated defect.
- Production email delivery is intentionally deferred.
- Do not describe the application as production-ready.

## 7.9 Phase 4 exit-gate assessment

| Exit-gate item                                                    | Assessment                                                                                                                |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Owner can manage only their own organization                      | Implemented and source-reviewed; backend authorization is independent of UI                                               |
| Staff cannot access owner-only configuration                      | Implemented and source-reviewed                                                                                           |
| Cross-organization IDs are rejected                               | Implemented; covered in invitation lifecycle tests and reviewed in configuration services                                 |
| Service fields/settings are validated                             | Implemented; backend validators and tests supplied                                                                        |
| Service begins inactive and activation prerequisites are enforced | Implemented and source-reviewed                                                                                           |
| Operating hours reject invalid/overnight combinations             | Implemented and source-reviewed                                                                                           |
| Counter/service/organization relationships remain consistent      | Implemented with application validation and DB constraints/triggers                                                       |
| Staff assignment obeys active membership/role rules               | Implemented and source-reviewed                                                                                           |
| Counter active-ticket protection                                  | Implemented; future queue-operation concurrency needs later verification                                                  |
| Invitation token hashing/expiry/single-use                        | Implemented; lifecycle test 22/22 passed                                                                                  |
| Invitation revoke/resend lifecycle                                | Implemented; lifecycle test 22/22 passed                                                                                  |
| Registration/verification/acceptance UI                           | Implemented; covered by frontend tests                                                                                    |
| Frontend automated tests                                          | 80/80 passed                                                                                                              |
| Frontend lint/build                                               | Passed                                                                                                                    |
| Full owner browser workflow                                       | User supplied page-level browser verification during implementation; preserve any additional manual evidence if available |

**Assessment:** Phase 4 implementation and local verification are substantially complete. Remaining closeout is documentation/Git review and any final user-requested manual end-to-end walkthrough. No source change is currently justified by the integration review.

## 7.10 Deferred work and boundaries from Phase 4

Do not pull these forward without roadmap authorization:

- Queue Operations UI and API.
- Queue read endpoint and all queue transitions.
- Queue History and Reports.
- Real-time Socket.IO.
- Notifications/email delivery provider.
- ML waiting-time integration.
- Production deployment configuration.
- Staff queue operations.
- Full browser automation/Playwright unless separately planned.

The Phase 4 dashboard includes a basic overview only; it must not imply queue-operation capabilities that do not yet exist.

---

# 8. Deferred work, known limitations and engineering lessons

This section carries forward useful work from Phases 0–4. Deferred means intentionally not implemented in the current phase, not forgotten.

## 8.1 Product and feature follow-ups

- **My Applications:** user-scoped API and page for the applicant's own application status (`PENDING_APPROVAL`, `APPROVED`, `REJECTED`) and rejection reason. Explicitly deferred during Phase 3.
- **Admin audit metadata:** verify against the specification/schema whether reviewer and decision timestamp are required. Do not add a migration speculatively.
- **Admin application query:** re-check join cardinality and duplicate-row risk if this query changes.
- **Application field limits:** verify validation maximums against actual database column lengths if fields change.
- **Accessibility/responsive review:** continue reviewing keyboard focus, labels, error announcements, mobile layout and responsive dashboard behavior.
- **Organization switching:** add a dedicated regression test for switching selected organization while page requests/forms are active. Current request guards/keyed page isolation were source-reviewed, but this dedicated test was not present in the 80-test suite.
- **Counter/queue concurrency:** revisit active-ticket checks when queue operation endpoints and concurrent transitions are introduced.
- **Public/private separation:** preserve privacy-safe response contracts as new public endpoints are added.

## 8.2 Engineering and deployment limitations

- Production email provider is not integrated. Registration verification and staff invitation email delivery require the later email phase; production endpoints currently return unavailable responses rather than exposing raw tokens.
- Rate limiting is in-memory/single-process. Use a shared store before multi-instance deployment.
- Frontend API base URL has historically been localhost-oriented; confirm current configuration and make it deployment-configurable before deployment.
- Production reverse-proxy/trusted-proxy and cross-origin cookie behavior have not been deployment-verified.
- Some test sessions may persist until expiry; test isolation and cleanup should be reviewed.
- The generic server `npm test` script may not represent the full backend integration suite. Individual scripts have been run directly.
- No Playwright/end-to-end browser automation suite is confirmed. Vitest/React Testing Library component tests are now installed.
- The ML service remains a separate FastAPI component and has not yet been integrated into queue operations.
- Socket.IO, notification delivery, customer queue flows, staff queue operations, ML prediction, deployment and production hardening are later phases.
- Local lint/build/integration tests do not establish production readiness.

## 8.3 Debugging lessons — do not repeat

1. **Backend script working directory:** run backend scripts from the `server` directory, not the repository root, unless a script explicitly requires another directory. Example:

   ```powershell
   Set-Location "C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess\server"
   node .\scripts\test-phase4-staff-invitation-lifecycle.js
   ```

   A previous instruction ran `node .\server\scripts\...` from the repository root. The test loaded the wrong `.env` context and failed with `SESSION_SECRET must be at least 32 bytes long` before executing any test. This was a command-location mistake, not a failing lifecycle test. The corrected run from `server` loaded 13 environment variables and passed all 22 assertions. Never suggest changing the secret or weakening validation to work around a wrong working directory.

2. **PowerShell quoting:** a multiline SQL template passed through `node --input-type=module -e` failed due to PowerShell quoting. Prefer a straightforward read-only `psql -c` query or a carefully validated script.

3. **Test fixtures and current-user memberships:** do not assume `/auth/me` or current-user membership filtering is broken before checking actual database memberships and test fixtures. A stale test expected a seeded user to have no memberships; database inspection showed active OWNER memberships. The test was corrected to compare the API response with actual active database rows.

4. **Rate-limit tests:** an invitation acceptance test initially hit HTTP 429 because the test reused the limiter key. Reset the test key in the test helper; do not weaken production rate limits.

5. **StaffPage loading regression:** inspect the initial effect and refresh callback together. The initial effect must update the loaded organization ID inside the request-version/abort-guarded completion path. Keep stale-request protection.

6. **Organization settings read-only regression:** pending owner fields should remain present and disabled/read-only if that is the UI contract; do not replace them with static text if tests and accessibility expectations require labeled controls. Remove unused constants and rerun lint.

7. **Frontend test cleanup:** React Testing Library cleanup must run after each test to avoid duplicate React trees and false failures.

8. **Diagnose before changing production code:** inspect the actual HTTP status and response body, exact current source, request count, test fixtures, middleware and variable names. Do not guess or weaken security controls.

9. **Source snapshots:** inspect exact latest complete source and tests before editing. A previous snapshot may be superseded. Preserve the user's supplied source bundles and do not ask to recreate a bundle already provided.

10. **Git preservation:** never overwrite, discard, stage, commit or push user changes without explicit permission.

## 8.4 Documentation and source-of-truth policy

- `QueueLess_Project_Specification.md` defines product requirements and scope.
- `QueueLess_Master_Execution_Plan.md` defines the cross-phase roadmap and verification gates.
- `QueueLess_Phase4_Complete_Execution_Plan.md` records Phase 4 decisions and implementation plan.
- `docs/development-progress.md` is the cumulative human-readable history and next-chat handoff.
- Current source, migrations, database and fresh Git state determine what actually exists.
- The Phase 4 integration review bundle is a review snapshot; if a future code edit is needed, inspect the current working tree/source rather than treating the snapshot as newer than the repository.
- Do not edit or recreate `docs/AI_WORKING_CONTEXT.md`; the user explicitly said it is not needed.
- Keep the user's intentional `docs/` ignore policy. The existing tracked progress document can still show modifications.

## 8.5 Important process preferences

- One roadmap phase at a time; no unapproved scope expansion.
- Inspect complete relevant files and tests before proposing changes.
- Give complete file contents for files being created or replaced.
- Include useful comments explaining non-obvious code decisions.
- Give exact working directories before commands.
- Group related PowerShell commands into one combined code block.
- Run backend scripts from `server`; frontend commands from `client` unless a root-level script is explicitly used.
- Wait for actual output and distinguish passed, failed, skipped and not-run checks.
- Do not update this progress document after every small task; update it at a meaningful milestone/phase closeout.
- Do not stage, commit or push without explicit approval.

---

# 9. Common local commands and working-directory rules

Repository root:

`C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess`

**Working-directory rule:** backend scripts and backend npm commands run from `server/`; frontend scripts and frontend npm commands run from `client/`; Git commands run from the repository root. Do not assume `.env` is loaded identically from every working directory.

## 9.1 Start backend

```powershell
Set-Location "C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess\server"
npm run dev
```

## 9.2 Start frontend in a second terminal

```powershell
Set-Location "C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess\client"
npm run dev
```

## 9.3 Run the frontend automated tests

```powershell
Set-Location "C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess\client"
npm test
```

Watch mode:

```powershell
Set-Location "C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess\client"
npm run test:watch
```

## 9.4 Run backend scripts

Always run an individual backend script from `server/`, using a path relative to `server/`:

```powershell
Set-Location "C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess\server"
node .\scripts\test-phase4-staff-invitation-lifecycle.js
```

Other Phase 4 scripts use the same working-directory pattern:

```powershell
Set-Location "C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess\server"
node .\scripts\test-phase4-organization-management.js
node .\scripts\test-phase4-service-management.js
node .\scripts\test-phase4-counter-management.js
node .\scripts\test-phase4-operating-hours.js
node .\scripts\test-phase4-staff-invitations.js
node .\scripts\test-phase4-staff-invitation-acceptance.js
node .\scripts\test-phase4-staff-invitation-lifecycle.js
```

Do not blindly rerun every script if no relevant code changed. Check script side effects and test-data cleanup first.

## 9.5 Lint and build

Backend lint from `server/`:

```powershell
Set-Location "C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess\server"
npm run lint
```

Frontend lint/build/tests from `client/`:

```powershell
Set-Location "C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess\client"
npm run lint
npm run build
npm test
```

## 9.6 Migration commands

Run migration commands from `server/` only when the user explicitly authorizes the migration operation and the migration state has been inspected:

```powershell
Set-Location "C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess\server"
npm run migrate
```

The Phase 4 migration was already applied locally. Do not rerun it unnecessarily. Never rollback/redo a migration against user data without explicit approval and a backup/recovery plan.

## 9.7 Read-only Git checks

Run from the repository root:

```powershell
Set-Location "C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess"

git branch --show-current
git status --short
git status
git log -5 --oneline --decorate
git diff --stat
git diff --name-only
git ls-files --others --exclude-standard
git diff --check
git diff --cached --check
git diff --cached --stat
git check-ignore -v docs/development-progress.md
```

Remember:

- LF/CRLF warnings are not automatically errors.
- `git diff --check` trailing whitespace is a real formatting issue.
- The progress file is tracked; `.gitignore` does not untrack it.
- These commands are read-only. Do not append `git add`, `commit`, `push`, `reset`, `clean`, `stash`, or restore commands without approval.

---

# 10. Creating a complete source handoff archive

At a meaningful phase boundary, the next chat should receive the actual current source, not only this summary. The archive must reflect the current working tree, including modified and untracked files, while excluding secrets and generated dependencies.

## 10.1 Include

- Complete `client/`, `server/`, and `ml-service/` source trees.
- Root project configuration and documentation.
- Package manifests and lockfiles.
- All database migrations and seed scripts.
- Current tests and test configuration.
- `docs/development-progress.md`.
- Original project specification and Master Execution Plan if they are stored locally.
- Phase-specific execution plan and useful review artifacts.
- Current modified and untracked source files.

## 10.2 Exclude

- `.git/`.
- `.env` and all secret-bearing `.env.*` files.
- Real passwords, session secrets, API keys, raw tokens, credentials and private keys.
- `node_modules/`, `.venv/`, `venv/`, `__pycache__/`.
- `dist/`, `build/`, coverage, `.vite`, caches, temp folders.
- Database dumps containing real user data or secrets.
- `docs/AI_WORKING_CONTEXT.md` (user explicitly does not want this file).

Inspect `.env.example` manually before including it. It must contain placeholders only, never real values.

## 10.3 Archive naming

Use a Phase 4 name rather than the stale Phase 3 filename:

`QueueLess_Phase4_Full_Source_Handoff.zip`

Keep the archive outside the repository root (for example, in the parent directory) to avoid accidentally including it in itself.

## 10.4 Safe archive procedure

Before generating an archive, inspect the current file list and ensure no user-created artifact is unintentionally excluded. The archive command must not overwrite an existing ZIP. Use a manifest and verify archive contents afterward. The earlier Phase 3 ZIP command in previous handoff versions is historical and should not be reused unchanged because its filename and expected-file list are stale.

Example PowerShell procedure:

```powershell
$ProjectRoot = "C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess"
$Parent = Split-Path $ProjectRoot -Parent
$ZipPath = Join-Path $Parent "QueueLess_Phase4_Full_Source_Handoff.zip"
$ManifestPath = Join-Path $Parent "QueueLess_Phase4_Zip_Manifest.csv"

if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) {
    throw "Project folder not found: $ProjectRoot"
}
if (Test-Path -LiteralPath $ZipPath) {
    throw "Archive already exists; refusing to overwrite: $ZipPath"
}

$ExcludedDirectories = @(
    ".git", "node_modules", ".venv", "venv", "__pycache__",
    "dist", "build", "coverage", ".vite", ".cache", "tmp", "temp"
)

$Files = Get-ChildItem -LiteralPath $ProjectRoot -File -Recurse -Force |
    Where-Object {
        $File = $_
        $Relative = $File.FullName.Substring($ProjectRoot.Length).TrimStart('\')
        $Parts = $Relative -split '[\\/]'
        $HasExcludedDirectory = @(
            $Parts | Where-Object { $ExcludedDirectories -contains $_ }
        ).Count -gt 0

        $IsEnvironmentSecret = ($File.Name -eq ".env") -or
            ($File.Name -match '^\.env\..+$' -and $File.Name -ne ".env.example")

        $IsCredentialNamed = $File.Name -match '(^|[._-])(secret|credentials|private-key)([._-]|$)'
        $IsUnwantedContext = $Relative -ieq "docs\AI_WORKING_CONTEXT.md"

        (-not $HasExcludedDirectory) -and
        (-not $IsEnvironmentSecret) -and
        (-not $IsCredentialNamed) -and
        (-not $IsUnwantedContext)
    }

if (-not $Files -or $Files.Count -eq 0) {
    throw "No eligible files found; archive was not created."
}

$Manifest = $Files | ForEach-Object {
    [PSCustomObject]@{
        RelativePath = $_.FullName.Substring($ProjectRoot.Length).TrimStart('\')
        Length = $_.Length
    }
} | Sort-Object RelativePath

$Manifest | Export-Csv -NoTypeInformation -Encoding UTF8 -LiteralPath $ManifestPath

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$Archive = [System.IO.Compression.ZipFile]::Open(
    $ZipPath,
    [System.IO.Compression.ZipArchiveMode]::Create
)

try {
    foreach ($File in $Files) {
        $Relative = $File.FullName.Substring($ProjectRoot.Length).TrimStart('\').Replace('\', '/')
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $Archive,
            $File.FullName,
            $Relative,
            [System.IO.Compression.CompressionLevel]::Optimal
        ) | Out-Null
    }
}
finally {
    $Archive.Dispose()
}

Write-Host "`nARCHIVE CREATED" -ForegroundColor Green
Get-Item -LiteralPath $ZipPath | Format-List FullName, Length, LastWriteTime
Write-Host "Files included: $($Files.Count)"
Write-Host "Manifest: $ManifestPath"
```

## 10.5 Verify the archive

```powershell
$ZipPath = "C:\Users\R.Praneeth reddy\OneDrive\Documents\QueueLess_Phase4_Full_Source_Handoff.zip"

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$Archive = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)
try {
    $Entries = $Archive.Entries
    Write-Host "Archive entries: $($Entries.Count)"

    Write-Host "`nForbidden paths (should print nothing):"
    $Entries | Where-Object {
        $_.FullName -match '(^|/)(node_modules|\.venv|venv|\.git|dist|build|coverage)(/|$)' -or
        $_.FullName -match '(^|/)\.env($|\.)' -or
        $_.FullName -ieq 'docs/AI_WORKING_CONTEXT.md'
    } | Select-Object FullName

    Write-Host "`nRequired Phase 4 files:"
    $Expected = @(
        "client/src/App.jsx",
        "client/src/context/AuthContext.jsx",
        "client/src/components/DashboardLayout.jsx",
        "client/src/pages/ServicesPage.jsx",
        "client/src/pages/CountersPage.jsx",
        "client/src/pages/OperatingHoursPage.jsx",
        "client/src/pages/StaffPage.jsx",
        "client/src/pages/OrganizationSettingsPage.jsx",
        "client/src/pages/RegisterPage.jsx",
        "client/src/pages/VerifyEmailPage.jsx",
        "client/src/pages/AcceptInvitationPage.jsx",
        "client/src/test/setup.js",
        "server/migrations/1798694640000_phase-4-service-configuration.sql",
        "server/src/routes/owner.routes.js",
        "server/src/routes/staff.routes.js",
        "server/src/services/staff-invitation.service.js",
        "server/src/services/staff-invitation-acceptance.service.js",
        "server/scripts/test-phase4-staff-invitation-lifecycle.js",
        "docs/development-progress.md"
    )

    foreach ($Path in $Expected) {
        $Normalized = $Path.Replace('\', '/')
        if ($Entries.FullName -contains $Normalized) {
            Write-Host "[OK] $Path" -ForegroundColor Green
        } else {
            Write-Host "[MISSING] $Path" -ForegroundColor Red
        }
    }
}
finally {
    $Archive.Dispose()
}
```

The archive must be checked for secret-bearing files before sharing. A filename/path filter is not a full secret scan. Preserve the manifest alongside the archive.

---

# 11. Instructions to the next QueueLess chat

This is the cumulative progress and handoff record through Phase 4. The next chat must read it together with the original Project Specification, Master Execution Plan, current source, and database state.

## 11.1 First actions

1. Read this entire `docs/development-progress.md`.
2. Read `QueueLess_Project_Specification.md` in full.
3. Read `QueueLess_Master_Execution_Plan.md` in full.
4. Read `QueueLess_Phase4_Complete_Execution_Plan.md` for Phase 4 decisions and planning history.
5. Inspect the actual current local working tree, current branch, HEAD, staged/unstaged/untracked files, and database migration state before any code or Git change.
6. Treat the Phase 4 integration review bundle as a useful source snapshot, not a replacement for current source.
7. Do not ask the user to recreate or resend a source bundle already uploaded in this project.
8. Do not expose or request `.env` values or credentials.

## 11.2 Confirmed phase status

- Phase 0 — Environment and project setup: complete.
- Phase 1 — Database foundation: complete.
- Phase 2 — Authentication and authorization: complete; commit `0d5ee17` was committed and pushed.
- Phase 3 — Public discovery and organization approval: complete; commit `47b0d4f` was committed and pushed to `origin/develop`.
- Phase 4 — Service configuration: implementation and local verification substantially complete; source integration review found no confirmed defect; frontend 80/80 tests, lint and build passed; invitation lifecycle 22/22 passed. Phase 4 remains uncommitted/unpushed in the latest supplied Git state.
- Phase 5 onward: not started in this record. Follow the Master Execution Plan and do not skip phases.

## 11.3 Immediate continuation point

The next task is **Phase 4 final closeout**, not new feature development:

1. Reconfirm `git status --short`, branch and HEAD because the snapshot may have changed.
2. Inspect the complete current diffs for the exact modified tracked files.
3. Inspect all untracked Phase 4 source/test/migration files and verify there are no unrelated user files.
4. Confirm no unexpected staged changes.
5. Review the final `docs/development-progress.md` content after the user places it in the local project; do not alter `.gitignore` to force it into a commit.
6. If desired, perform the final manual owner workflow check: approved owner, pending owner read-only settings, staff role restrictions, service activation prerequisites, counter assignment and invitation acceptance.
7. If any test needs rerunning, run backend scripts from `server/` and frontend scripts from `client/`.
8. Prepare the exact proposed Phase 4 commit file list and commit message.
9. Ask for explicit approval before staging/committing. Ask separately before pushing if needed.
10. Do not claim a commit or push until the user supplies the actual result or the action is performed with explicit approval.

## 11.4 Do not reopen or silently change

- Do not restart Phase 0–3.
- Do not change the agreed Phase 4 profile fields, service model, pending-owner restrictions, operating-hours rules, counter rules, staff eligibility, invitation security, or Option B onboarding flow.
- Do not add queue operations, queue history, reports, sockets, notifications, ML, payments, appointments, SMS/WhatsApp, mobile apps, or arbitrary workflow builders during Phase 4 closeout.
- Do not remove the Phase 3 My Applications deferral.
- Do not create or edit `docs/AI_WORKING_CONTEXT.md`.
- Do not change the `docs/` ignore policy.
- Do not edit the already-applied Phase 4 migration.
- Do not weaken security controls to make tests pass.
- Do not stage/commit/push without explicit user approval.

## 11.5 Phase 5 preview

The next planned product phase is the core queue engine, according to the Master Execution Plan. Before planning it:

- Read the complete Phase 5 requirements and exit gate from the Master Execution Plan and Project Specification.
- Inspect the current schema and Phase 4 changes.
- Re-check the one-active-queue-entry-per-customer-per-organization invariant.
- Re-check FCFS ordering and transactional token allocation.
- Re-check multiple counters sharing a single service waiting list.
- Define concurrency and transaction tests before implementation.
- Preserve the rule that PostgreSQL is the source of truth and ML/real-time services must not become prerequisites for queue correctness.
- Do not implement Phase 5 until the user explicitly authorizes it.

**The objective is continuity with the real repository, not a restart. Preserve all working code, source snapshots, tests, decisions, and evidence.**
