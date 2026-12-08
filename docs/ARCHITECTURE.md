# Anjali House SIMS — System Architecture & Reference

## 1. Stack Resolution & Integration
- **Live Executable Stack**: React 19 + TypeScript + Vite + Tailwind CSS v4 (PWA) + Node.js 22 (`node:sqlite` + Express) + Flutter mobile source (`/flutter_app/`).
- **Why this single backend powers both Web and Mobile**: Both the React dashboard, the in-app Mobile Companion Mode, and the Flutter app consume the same REST API (`/api/*`) and SQLite database so registrations, class transfers, attendance, grades, and calendar events remain synchronized in real time.
- **ASP.NET Core / SQL Server Deployment Blueprint**: For organizations deploying onto Microsoft IIS / Azure SQL Server, the exact relational schema is exported in [`docs/sql_server_schema.sql`](./sql_server_schema.sql). Every SQLite table, foreign key, uniqueness constraint, and transaction boundary maps 1:1 to T-SQL.

## 2. Database Entity-Relationship (ER) Overview

```text
roles (1) ─── users (N) ──┬── (N) teachers (1) ─── classes (N) ──┐
                          │                                      │
                          ├── (N) students (N) ──────────────────┤
                          │         │                            │
                          │         ├── (N) class_transfers ─────┤ (from_class_id / to_class_id)
                          │         ├── (N) attendance ──────────┤
                          │         └── (N) grades ──── subjects │
                          │                                      │
                          ├── (N) events ── event_categories     │
                          │         └── (N) event_reminders      │
                          ├── (N) news                           │
                          ├── (N) gallery                        │
                          ├── (N) questions                      │
                          ├── (N) notifications                  │
                          └── (N) audit_logs                     │
```

## 3. Core System Flows
1. **Authentication & RBAC**:
   - First-run admin password claim (`/api/auth/setup-admin`) or `INITIAL_ADMIN_PASSWORD` env secret.
   - Passwords hashed with `crypto.scryptSync` + 16-byte random salt and verified with `crypto.timingSafeEqual`.
   - JWT tokens signed with HMAC-SHA256 (`JWT_SECRET` or ephemeral runtime secret), stored strictly in client JS memory (Web) / app state (Flutter).
2. **Atomic Class Transfer (`executeClassTransferTransaction`)**:
   - Runs inside `BEGIN IMMEDIATE ... COMMIT` (rollback on any failure).
   - Rejects transfers to the same class (`400`) or classes at full capacity (`409`).
   - Updates `students.class_id`, inserts `class_transfers` history, inserts `audit_logs`, and broadcasts a bilingual notification.
3. **Calendar & Reminder Engine**:
   - Supports 10 official Anjali House event categories (`School Event`, `Exam / Assessment`, `Holiday`, `Parent-Teacher Meeting`, `Art & Photography Workshop`, `Field Trip`, `Community Outreach`, `Teacher Training`, `Fundraising Event`, `Sports / Cultural Day`).
   - Background worker runs every 60 seconds (`processDueEventReminders`) to convert due `PENDING` reminders into in-app notifications without duplication.

## 4. API Reference Summary
Interactive OpenAPI 3.0 documentation is served live at:
- `GET /api/docs` (HTML reference)
- `GET /api/openapi.json` (OpenAPI 3.0 JSON specification)

Key endpoint groups:
- **Auth**: `GET /api/auth/bootstrap-status`, `POST /api/auth/setup-admin`, `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/change-password`, `GET /api/auth/me`
- **Dashboard & Reports**: `GET /api/dashboard/overview`, `GET /api/reports/summary`
- **Students & Registrations**: `GET/POST /api/students`, `GET/PUT/DELETE /api/students/:id`, `POST /api/students/:id/approve`
- **Academics**: `GET/POST /api/classes`, `PUT/DELETE /api/classes/:id`, `GET/POST /api/class-transfers`, `GET/POST /api/attendance`, `GET/POST /api/grades`, `GET/POST/PUT/DELETE /api/teachers`, `GET/POST /api/subjects`
- **Calendar & Events**: `GET/POST /api/event-categories`, `GET/POST /api/events`, `PUT/DELETE /api/events/:id`, `POST /api/events/:id/reminders`
- **Community & Admin**: `GET/POST/DELETE /api/news`, `GET/POST/DELETE /api/gallery`, `GET/POST /api/questions`, `POST /api/questions/:id/reply`, `GET/POST/PUT /api/contact`, `GET/POST /api/notifications/:id/read`, `GET/POST/PUT /api/users`, `GET /api/audit-logs`, `GET/PUT /api/settings`
