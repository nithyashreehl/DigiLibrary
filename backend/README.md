# DigiLibrary Backend

The backend is a Node.js, Express, and TypeScript REST API for DigiLibrary.

## Responsibilities
- Authenticate users and enforce Student, Librarian, and Admin roles.
- Provide APIs for books, loans, reservations, users, notifications, e-books, and administration.
- Persist application data in PostgreSQL (Neon in the deployed environment).
- Store e-book PDFs using the configured S3-compatible object storage provider.
- Generate scheduled in-app reminders and alerts.

## Commands

```bash
npm install
npm run dev
npm run build
npm start
npm test
```

- `npm run dev`: development server with automatic reload.
- `npm run build`: compile TypeScript into `dist/`.
- `npm start`: run the compiled production server.
- `npm test`: run the backend integration tests.

## Configuration

Copy `.env.example` to `.env` and configure the values for your environment. The main settings include `DATABASE_URL`, `USE_IN_MEMORY_PG`, `JWT_SECRET`, `CORS_ORIGIN`, `REMINDER_CRON_SCHEDULE`, and the S3-compatible storage settings.

Never commit `.env` or production credentials.

## Health Check

When running locally, check:

`http://localhost:5000/api/health`

The deployed API health check is:

https://digilibrary-api-rr3n.onrender.com/api/health

## Notifications

The current implementation uses the in-app notification service in `src/services/notificationService.ts`. Scheduled reminders are stored as application notifications; this backend documentation does not describe email delivery.
