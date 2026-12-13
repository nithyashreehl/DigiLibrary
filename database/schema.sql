-- DigiLibrary – Digital College Library Management System
-- PostgreSQL Relational Database Schema

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('STUDENT', 'LIBRARIAN', 'ADMIN')),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  usn TEXT UNIQUE,
  library_id TEXT UNIQUE,
  department TEXT,
  semester INT,
  max_borrow_limit INT NOT NULL DEFAULT 4,
  avatar_color TEXT DEFAULT 'from-blue-600 to-indigo-600',
  staff_id TEXT UNIQUE,
  desk TEXT,
  shift TEXT,
  admin_id TEXT UNIQUE,
  role_title TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS library_locations (
  id TEXT PRIMARY KEY,
  floor INT NOT NULL,
  wing TEXT NOT NULL,
  rack_prefix TEXT NOT NULL,
  total_racks INT NOT NULL CHECK (total_racks >= 0),
  capacity_books INT NOT NULL CHECK (capacity_books >= 0),
  category_focus TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  isbn TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  published_year INT NOT NULL,
  total_copies INT NOT NULL CHECK (total_copies >= 0),
  available_copies INT NOT NULL CHECK (available_copies >= 0 AND available_copies <= total_copies),
  floor INT NOT NULL,
  wing TEXT NOT NULL,
  rack TEXT NOT NULL,
  shelf_number TEXT NOT NULL,
  call_number TEXT NOT NULL,
  cover_gradient TEXT NOT NULL DEFAULT 'from-blue-600 to-indigo-800',
  description TEXT NOT NULL,
  publisher TEXT NOT NULL,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS loans (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE NOT NULL,
  return_date DATE,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'DUE_SOON', 'OVERDUE', 'RETURNED')),
  fine_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  fine_paid BOOLEAN NOT NULL DEFAULT FALSE,
  fine_paid_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  fine_due_date DATE,
  fine_waived BOOLEAN NOT NULL DEFAULT FALSE,
  waive_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reserved_at DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL CHECK (status IN ('WAITING', 'READY_FOR_PICKUP', 'EXPIRED', 'FULFILLED', 'CANCELLED')),
  queue_position INT NOT NULL,
  pickup_deadline DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('info', 'warning', 'success')),
  action_tab TEXT,
  dedupe_key TEXT UNIQUE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ebooks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  cover_gradient TEXT NOT NULL DEFAULT 'from-indigo-600 to-blue-700',
  file_url TEXT NOT NULL,
  storage_key TEXT,
  license_type TEXT NOT NULL DEFAULT 'Open Educational Resource',
  allow_download BOOLEAN NOT NULL DEFAULT TRUE,
  uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_books_category ON books(category);
CREATE INDEX IF NOT EXISTS idx_loans_student_status ON loans(student_id, status);
CREATE INDEX IF NOT EXISTS idx_loans_book_status ON loans(book_id, status);
CREATE INDEX IF NOT EXISTS idx_reservations_book_status ON reservations(book_id, status);
CREATE INDEX IF NOT EXISTS idx_reservations_student ON reservations(student_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read);
CREATE INDEX IF NOT EXISTS idx_ebooks_subject ON ebooks(subject);
