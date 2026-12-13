# DigiLibrary Database

This directory contains the PostgreSQL schema used by DigiLibrary.

## Files

- `schema.sql` — creates the core relational tables, constraints, foreign keys, and indexes for users, library locations, books, loans, reservations, in-app notifications, and e-books.

## Initialization

The backend initializes the database schema during startup through its database initialization module. It also prepares demonstration records when the database has no users.

To apply the schema manually to a PostgreSQL database:

```bash
psql "$DATABASE_URL" -f database/schema.sql
```

The deployed application uses Neon PostgreSQL. Keep the database connection string private and configure it through the backend environment variables; never commit it to Git.
