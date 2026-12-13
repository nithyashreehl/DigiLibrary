# DigiLibrary Testing Report

## 1. Automated Backend Integration Tests (`backend/tests/api.test.ts`)
Executed via `cd backend && npm test` (`tsx --test tests/api.test.ts`).

| # | Test Case | Status | Details |
|---|---|---|---|
| 1 | Health check (`GET /api/health`) | PASS | Verified `200 OK` and service metadata |
| 2 | Protected routes without JWT | PASS | Verified `401 Unauthorized` on `/api/books` |
| 3 | Student registration & duplicate check | PASS | Verified `201 Created` and `409 Conflict` on duplicate USN/email |
| 4 | Multi-role login (Student, Librarian, Admin) | PASS | Verified `bcryptjs` password check (`401` on wrong password, `200` on valid) |
| 5 | Role-based authorization | PASS | Verified Student receives `403` on `/api/admin/stats`; Admin receives `200` |
| 6 | Book retrieval, creation, validation, shelf update | PASS | Verified `400` on invalid input, `201` on Admin create, `200` on shelf update |
| 7 | Transactional issue & single-return consistency | PASS | Verified `availableCopies` decrements on issue, duplicate issue blocked (`409`), double return blocked (`409`), inventory restored |
| 8 | Reservations create & cancel | PASS | Verified hold creation and cancellation |
| 9 | Overdue fine calculation & partial/full payment | PASS | Verified ₹5/day calculation, partial payment balance, and full settlement |
| 10 | Automated email reminders | PASS | Verified 1-day-before reminder logged in `email_reminders` and duplicate run skipped |
| 11 | E-Book library & download permissions | PASS | Verified subject list and `403` when downloading read-only e-book |

**Result**: 11/11 tests passing.

## 2. Build & TypeScript Verification
- `cd backend && npm run build`: **PASS** (`tsc` exited with code 0)
- `cd frontend && npm run build`: **PASS** (`tsc -b && vite build` exited with code 0)
- Live backend server smoke test (`node dist/server.js` + `GET http://localhost:5000/api/health`): **PASS**

## 3. Known Limitations & Environment Notes
- **Database**: Local PostgreSQL (`psql`) is not installed on this machine, so backend tests ran against `pg-mem` (in-memory PostgreSQL engine). Connecting to a live PostgreSQL server (Neon/Supabase/Render/local Postgres) requires setting `DATABASE_URL` and `USE_IN_MEMORY_PG=false` in `backend/.env`.
- **Email Delivery**: Verified in `EMAIL_TEST_MODE=true`. Live SMTP delivery requires configuring valid `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, and setting `EMAIL_TEST_MODE=false`.
- **Deployment**: Not deployed to external Netlify/Render accounts from this session; configuration files and step-by-step deployment instructions are provided.
