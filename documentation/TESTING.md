# DigiLibrary Testing and Verification

This document distinguishes automated checks in the repository from manual checks of the deployed application.

## 1. Backend Integration Test Coverage

Automated backend integration tests are defined in `backend/tests/api.test.ts`. Run them with:

```bash
cd backend
npm install
npm test
```

The test file contains the following 11 test cases:

| # | Test area | Coverage |
|---|---|---|
| 1 | Health check | Checks that `GET /api/health` returns a successful API response. |
| 2 | Authentication protection | Checks that an unauthenticated request to a protected books route is rejected. |
| 3 | Student registration | Checks successful registration and duplicate registration rejection. |
| 4 | Login | Checks valid and invalid credentials for Student, Librarian, and Admin demo accounts configured by the test database. |
| 5 | Role authorization | Checks that a Student cannot access an Admin-only endpoint and that an Admin can. |
| 6 | Book catalogue and shelf | Checks book listing, input validation, book creation, and shelf-location update. |
| 7 | Issue and return | Checks inventory updates, duplicate issue prevention, and prevention of double return. |
| 8 | Reservations | Checks reservation creation, listing, and cancellation. |
| 9 | Fine handling | Checks the ₹5/day overdue fine calculation and partial/full fine settlement operations. |
| 10 | In-app notifications | Checks scheduled in-app reminders, duplicate prevention, role/user notification visibility, and read status updates. |
| 11 | E-book permissions | Checks e-book listing and rejection of a download attempt for an e-book that does not allow downloads. |

The test source is the authoritative description of the automated test cases. Run the commands above in the current checkout to obtain a fresh result; this document does not claim a new test run was performed while updating the documentation.

## 2. Build Checks

Run the backend TypeScript build:

```bash
cd backend
npm install
npm run build
```

Run the frontend production build:

```bash
cd frontend
npm install
npm run build
```

These commands are provided for repeatable verification. Execute them after code changes to confirm the current checkout builds successfully.

## 3. Live Deployment Verification

The project is deployed as follows:

- Frontend: https://digilibrary0.netlify.app
- Backend: https://digilibrary-api-rr3n.onrender.com
- Health endpoint: https://digilibrary-api-rr3n.onrender.com/api/health

After deployment, the project owner manually opened the website and confirmed that the application was working. The backend health endpoint was also checked and reported:
- API status: `ok`
- Database connected: `true`
- Database mode: Neon PostgreSQL
- Storage provider: S3

These are deployment checks reported by the project owner; they are not part of the automated integration test suite.

## 4. Environment and Scope Notes

- Automated backend tests set `USE_IN_MEMORY_PG=true` and `EBOOK_STORAGE_PROVIDER=local` for their test environment. This is separate from the deployed configuration.
- The deployed application uses Neon PostgreSQL for persistent application data.
- E-book PDFs in the deployed environment use the configured S3-compatible object storage.
- Notifications currently appear inside the application. The notification service schedules in-app reminders and alerts; the current deployed flow should not be described as sending email.
- Fine payment operations in the application update the library fine records. Do not describe them as online payment-gateway processing unless a payment gateway is separately integrated and verified.
- Keep production secrets and connection strings in deployment environment variables. Never commit real `.env` files, passwords, JWT secrets, or storage credentials.
