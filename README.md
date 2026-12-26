# Hospital Management System

A multi-branch hospital and clinic management system (HMIS/ERP) built as a modular monolith.
It is designed so a single clinic, a mid-size hospital or a group of branches can use the same software.
The interface is Amharic by default with an English switch, and the data is shared through one patient record and one billing engine.

> Status: foundation phase. All data in this repository is fake demo data.

## Tech stack

| Layer | Technology |
|---|---|
| Database | PostgreSQL 16 (Docker) |
| Schema and migrations | Prisma 6 |
| Backend | NestJS (TypeScript), one module per hospital area |
| Frontend | Next.js, React, Tailwind CSS |
| CI | GitHub Actions (lint and build) |

## Roadmap

| Phase | Scope | Status |
|---|---|---|
| 0 | Foundation: repo, Docker, Prisma, API, web, design tokens, language switch; then login, roles, audit log | done |
| 1 | Core: patient registry, appointments, OPD and medical record, basic billing | done |
| 2 | Clinical: laboratory, inpatient and beds, pharmacy and inventory | planned |
| 3 | Money and people: finance, insurance claims, HR and payroll | planned |
| 4 | Advanced: radiology, operating theatre, blood bank, emergency, maternity, patient portal, dashboards | planned |
| 5 | Polish: equipment, quality, reports, tests, deployment, optional AI assistant | planned |

## Run it locally

Requirements: Node 20.9+, Docker Desktop.

1. Start PostgreSQL from the project root:

        npm run db:up

2. API (create the env file, install, create tables, add demo branches, run):

        cd apps/api
        copy .env.example .env
        npm install
        npm run db:migrate
        npm run db:seed
        npm run start:dev

3. Web (in a new terminal):

        cd apps/web
        npm install
        npm run dev

- Web: http://localhost:3000
- API health check: http://localhost:4000/api/health
- Browse the database: npm run db:studio (Prisma Studio), or npm run db:tools for pgAdmin at http://localhost:5050

## Project layout

    apps/api             NestJS backend and Prisma schema/migrations
    apps/web             Next.js frontend
    docker-compose.yml   PostgreSQL (and optional pgAdmin)
    .github/workflows    CI

The development database password in docker-compose.yml is for local use only. Real environment files are never committed.
## Authentication and roles

- Login with email and password. The API sets an httpOnly cookie that holds a signed JWT, so the token is not readable by page scripts.
- Passwords are hashed with bcrypt. Login attempts are rate limited, and unknown emails take the same time as wrong passwords.
- Ten roles: super admin, branch admin, doctor, nurse, receptionist, pharmacist, lab technician, accountant, HR officer and patient.
- Branch-level access: a branch admin can only see and create staff in their own branch and cannot create admins.
- The account is checked on every request, so disabling a user or changing a role takes effect immediately.
- An audit log records logins, failed logins, and every user or branch created.
- The first super admin is created by the seed script from SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in the local .env file. Real values are never committed.
## Patients, appointments, visits and billing

Phase 1 adds the clinical and financial core: a patient registry where every branch numbers its own patients (MAIN-1, MAIN-2, BOLE-1) with a duplicate warning, doctor schedules with free slots in Addis Ababa time and double-booking protection, a daily queue, OPD visits with role-restricted clinical notes, and invoices with partial payments (cash, card, mobile money, bank, insurance). Every view of a patient or visit is written to the audit log.

The seed script creates fake demo staff (reception, nurse, accountant, doctor at example.com). Their shared password is DEMO_STAFF_PASSWORD in your local apps/api/.env file, which is never committed.
