# DigiLibrary – Digital College Library Management System

> **Full-Stack Campus Digital Library Portal** featuring role-based authentication (Student, Librarian, Admin), PostgreSQL persistence, Express REST APIs, physical shelf coordinate tracking, transactional circulation desk operations, overdue fine management, automated email reminders, and an Open Educational Resource (OER) E-Book Library.

---

## 1. Problem Statement
Traditional college library workflows rely on disconnected spreadsheets or manual registers for tracking book availability, physical shelf locations, student borrowing quotas, overdue fines, and waitlist holds. Students lack real-time visibility into shelf coordinates and digital course materials, while librarians lack automated overdue reminders and transactional inventory consistency.

## 2. Objectives
- Provide a unified, role-based web portal for **Students**, **Librarians**, and **Administrators**.
- Maintain transactional consistency between physical book inventory, active loans, and waitlist reservations in PostgreSQL.
- Help students locate physical books by **Floor, Wing, Rack, Shelf Tier, and Call Number**.
- Automate overdue fine calculation (₹5.00/day) and 1-day-before email reminders for returns and pending fees.
- Provide a separate **E-Book Library** for subject-wise online PDF reading with license-based download controls.

## 3. Features
- **Student Portal**: JWT login & registration, catalog search/filtering, physical shelf locator, department-based curriculum recommendations, active loans & due dates, fine payment (full/partial), reservations/waitlists, in-app notifications, and E-Book reader.
- **Librarian Portal**: Circulation desk (issue/return), student records lookup, waitlist fulfillment/cancellation, fine ledger (collect/waive), and physical shelf lookup.
- **Admin Portal**: Institutional KPI analytics, catalog & shelf coordinate CRUD, student & librarian account management, floor layout directory, E-Book PDF upload/management, and email reminder trigger/logs.
- **Automated Email Reminders**: Scheduled `node-cron` + `nodemailer` job sending 1-day-before book return and fine payment reminders with duplicate prevention (`email_reminders` table) and `EMAIL_TEST_MODE`.
- **E-Book Library**: Separate digital repository categorized by subject (`Data Structures`, `DBMS`, `Computer Networks`, `Operating Systems`, `Software Engineering`, `Programming Languages`, `Mathematics`) with inline PDF reading and permission-controlled downloads.

## 4. Technology Stack
- **Frontend**: React 18, TypeScript 5.6, Tailwind CSS 3.4, Vite 6.0, Lucide React
- **Backend**: Node.js, Express.js, TypeScript, Zod validation, Multer, Node-Cron, Nodemailer
- **Database**: PostgreSQL (`pg` Pool; `pg-mem` supported for local in-memory dev/testing when `USE_IN_MEMORY_PG=true`)
- **Security**: `bcryptjs` password hashing, `jsonwebtoken` (JWT), `helmet`, `cors`, parameterized SQL queries

## 5. Architecture Diagram

```text
Student / Librarian / Admin
            │
            ▼
React + TypeScript Frontend (Vite / Netlify)
            │  REST API (JSON + JWT Bearer)
            ▼
Node.js + Express Backend (backend/)
   ├──► PostgreSQL Database (database/schema.sql)
   ├──► Email Reminder Service (Nodemailer + node-cron)
   └──► E-Book Object Storage (Local uploads / S3-compatible)
```

## 6. Application Flow Diagram

```text
[AuthScreen] ──(POST /api/auth/login or /register)──► [JWT Token + Role Session]
      │
      ├──► STUDENT   ──► Catalog / Shelf Locator / E-Books / My Loans & Fines / Reservations
      ├──► LIBRARIAN ──► Circulation Desk (Issue/Return) / Student Lookup / Waitlists / Fine Ledger / E-Books
      └──► ADMIN     ──► Analytics / Catalog & Shelf CRUD / Students / Staff / Floor Layout / E-Books
```

## 7. Database Design & Relationship Diagram

```text
users (id PK, role, email UNIQUE, usn UNIQUE, staff_id UNIQUE, admin_id UNIQUE)
  ├──< loans (id PK, book_id FK -> books.id, student_id FK -> users.id)
  │      └──< email_reminders (id PK, user_id FK, loan_id FK, UNIQUE(loan_id, reminder_type))
  ├──< reservations (id PK, book_id FK -> books.id, student_id FK -> users.id)
  ├──< notifications (id PK, user_id FK -> users.id)
  └──< ebooks (id PK, uploaded_by FK -> users.id)

books (id PK, isbn UNIQUE, total_copies, available_copies, floor, wing, rack, shelf_number, call_number)
library_locations (id PK, floor, wing, rack_prefix, total_racks, capacity_books)
```

## 8. Frontend & Backend Architecture
- `frontend/src/services/apiService.ts`: Centralized REST API client attaching JWT `Authorization: Bearer <token>` headers and handling error responses.
- `frontend/src/components/`: Preserved role portals (`StudentCatalog`, `MyLoansView`, `ReservationsView`, `LibrarianPortal`, `AdminPortal`, `BookModal`, `ShelfBadge`, `Navbar`, `AuthScreen`) plus `EbookLibraryView`.
- `backend/src/routes/`: Modular Express routers (`auth`, `books`, `loans`, `reservations`, `users`, `notifications`, `ebooks`, `admin`).
- `backend/src/services/`: `fineService.ts` (₹5/day calculation), `emailService.ts` (cron + SMTP/test mode), `storageProvider.ts` (PDF object storage abstraction).

## 9. REST API Structure
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | Server & DB mode health check |
| `POST` | `/api/auth/login` | Public | Role-based login returning JWT |
| `POST` | `/api/auth/register` | Public | Student registration returning JWT |
| `GET` | `/api/auth/me` | Authenticated | Current user profile |
| `GET` | `/api/books` | Authenticated | List/search/filter physical books |
| `POST/PUT/DELETE` | `/api/books/:id` | Admin / Librarian | Manage catalog & shelf coordinates |
| `POST` | `/api/loans/issue` | Authenticated | Transactional book checkout |
| `POST` | `/api/loans/:id/return` | Authenticated | Transactional return + fine + waitlist promotion |
| `POST` | `/api/loans/:id/pay-fine` | Authenticated | Full or partial fine payment |
| `POST` | `/api/loans/:id/waive-fine` | Librarian / Admin | Waive overdue fine |
| `GET/POST/DELETE` | `/api/reservations` | Authenticated | Manage book holds & waitlists |
| `GET/POST/DELETE` | `/api/ebooks` | Authenticated / Admin | Browse, read, upload, delete e-books |
| `GET` | `/api/ebooks/:id/file` | Authenticated | Stream PDF inline or download if permitted |
| `GET` | `/api/admin/stats` | Librarian / Admin | Live database KPIs |
| `GET/POST` | `/api/admin/reminders` | Librarian / Admin | View reminder logs / trigger reminder run |

## 10. Authentication & Security
- Passwords hashed with `bcryptjs` (10 salt rounds).
- Stateless JWT authentication (`jsonwebtoken`) with role-based middleware (`requireAuth`, `requireRole`).
- Parameterized SQL queries (`$1, $2, ...`) prevent SQL injection.
- `helmet` security headers, strict `cors` origin allowlist, and Zod input validation on all write endpoints.
- Secrets excluded from Git via `.gitignore` (`.env` never committed; `.env.example` provided).

## 11. AI Tool Usage
Google Antigravity was used as an AI-assisted development environment for:
- Inspecting the existing React prototype and designing the PostgreSQL schema.
- Scaffolding and refactoring modular Express TypeScript routes, services, and Zod validators.
- Integrating the React frontend with the centralized `apiService.ts` client.
- Writing integration tests and debugging SQL/TypeScript issues.
- Generating technical documentation and deployment guides.

*Note: Curriculum-based book recommendations use deterministic SQL/keyword matching against student departments and borrowing history; no external LLM/vector API is called at runtime (vector search remains a planned future enhancement).*

## 12. Setup & Environment Variables

### Backend (`backend/`)
1. `cd backend`
2. `npm install`
3. Copy `backend/.env.example` to `backend/.env` and configure:
   - `PORT=5000`
   - `DATABASE_URL=postgresql://user:pass@host:5432/digilibrary` (or `USE_IN_MEMORY_PG=true` for local dev without PostgreSQL)
   - `JWT_SECRET=<strong-random-secret>`
   - `CORS_ORIGIN=http://localhost:5173`
   - `EMAIL_TEST_MODE=true` (set `false` and configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` for real email delivery)
4. Run `npm run dev` (starts on `http://localhost:5000`).

### Frontend (`frontend/`)
1. `cd frontend`
2. `npm install`
3. Copy `frontend/.env.example` to `frontend/.env` (`VITE_API_URL=/api` in local dev).
4. Run `npm run dev` (starts on `http://localhost:5173`).

## 13. Testing Instructions & Results
See [documentation/TESTING.md](documentation/TESTING.md) for the full test matrix.
- Backend integration tests: `cd backend && npm test` (11/11 passing against in-memory PostgreSQL).
- Backend build: `cd backend && npm run build` (0 TypeScript errors).
- Frontend build: `cd frontend && npm run build` (0 TypeScript errors, Vite production bundle built).

## 14. Deployment Instructions
- **Frontend (Netlify)**: `netlify.toml` is configured (`base = "frontend"`, `publish = "dist"`, `command = "npm run build"`, SPA redirect). Set `VITE_API_URL=https://<your-backend-domain>/api` in Netlify environment variables.
- **Database (PostgreSQL)**: Provision a managed PostgreSQL database (e.g., Neon, Supabase, or Render Postgres) and copy its `DATABASE_URL`.
- **Backend (Render / Railway / Fly.io)**: Deploy `backend/` with `npm install && npm run build` and start command `npm start`. Set `DATABASE_URL`, `USE_IN_MEMORY_PG=false`, `JWT_SECRET`, `CORS_ORIGIN=https://<your-site>.netlify.app`, and SMTP credentials.

## 15. Implementation Status & Future Enhancements
- **Completed**: Full React + TypeScript frontend, Express REST APIs, PostgreSQL schema & transactions, JWT + bcryptjs auth, role-based access control, overdue fines (with partial payment), reservations/waitlists, E-Book library with online PDF reader & download permission enforcement, automated email reminder scheduler (tested in `EMAIL_TEST_MODE`), and integration tests.
- **Future Enhancements**: Vector-embedding AI book recommendations (`ai-service/`), S3/Cloudflare R2 presigned URL uploads for e-books, and barcode/RFID scanner integration at the circulation desk.
