# DigiLibrary Database (`database/`)

This directory contains the PostgreSQL relational schema for **DigiLibrary – Digital College Library Management System**.

## Files

- `schema.sql` — Idempotent DDL creating all tables (`users`, `library_locations`, `books`, `loans`, `reservations`, `notifications`, `email_reminders`, `ebooks`), constraints, foreign keys, and indexes.

## Applying the Schema

### Automatic Initialization (Recommended)
When the backend starts (`backend/`), it automatically runs `database/schema.sql` and seeds initial demonstration records if the `users` table is empty (using `bcryptjs`-hashed passwords).

### Manual Initialization via `psql`
```bash
psql "$DATABASE_URL" -f database/schema.sql
```
