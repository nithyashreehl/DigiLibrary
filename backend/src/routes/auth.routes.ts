import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../config/db';
import { requireAuth, signToken, AuthenticatedRequest } from '../middleware/auth';
import { notifyRole, createNotification } from '../services/notificationService';
import { mapUser, UserRow } from '../utils/mappers';

const router = Router();

const loginSchema = z.object({
  role: z.enum(['STUDENT', 'LIBRARIAN', 'ADMIN']),
  identifier: z.string().trim().min(1, 'Identifier (USN, Library ID, Staff ID, Admin ID, or Email) is required'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required'),
  usn: z.string().trim().min(4, 'Valid college USN is required').max(30),
  email: z.string().trim().email('Valid college email address is required'),
  department: z.string().trim().min(2, 'Department is required'),
  semester: z.coerce.number().int().min(1).max(8),
  password: z.string().min(6, 'Password must be at least 6 characters').optional().default('demo@student2026'),
});

router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login request' });
      return;
    }

    const { role, identifier, password } = parsed.data;
    const idNorm = identifier.trim();

    let sql = '';
    if (role === 'STUDENT') {
      sql = `SELECT * FROM users WHERE role = 'STUDENT' AND (UPPER(usn) = UPPER($1) OR UPPER(library_id) = UPPER($1) OR LOWER(email) = LOWER($1)) LIMIT 1`;
    } else if (role === 'LIBRARIAN') {
      sql = `SELECT * FROM users WHERE role = 'LIBRARIAN' AND (UPPER(staff_id) = UPPER($1) OR LOWER(email) = LOWER($1)) LIMIT 1`;
    } else {
      sql = `SELECT * FROM users WHERE role = 'ADMIN' AND (UPPER(admin_id) = UPPER($1) OR LOWER(email) = LOWER($1)) LIMIT 1`;
    }

    const { rows } = await query<UserRow>(sql, [idNorm]);
    const userRow = rows[0];

    if (!userRow || !userRow.password_hash) {
      res.status(401).json({ error: 'Invalid credentials. Account not found for the selected role.' });
      return;
    }

    const validPassword = await bcrypt.compare(password, userRow.password_hash);
    if (!validPassword) {
      res.status(401).json({ error: 'Invalid password. Please check your credentials.' });
      return;
    }

    const token = signToken({
      userId: userRow.id,
      role: userRow.role,
      email: userRow.email,
    });

    res.json({
      token,
      session: {
        role: userRow.role,
        user: mapUser(userRow),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/register', async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
      return;
    }

    const { name, usn, email, department, semester, password } = parsed.data;
    const normalizedUsn = usn.toUpperCase();
    const normalizedEmail = email.toLowerCase();

    const { rows: existing } = await query<{ id: string }>(
      `SELECT id FROM users WHERE UPPER(usn) = $1 OR LOWER(email) = $2 LIMIT 1`,
      [normalizedUsn, normalizedEmail]
    );
    if (existing.length > 0) {
      res.status(409).json({ error: 'A student with this USN or email address is already registered.' });
      return;
    }

    const id = `std_${Date.now()}`;
    const deptCode = department.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'CS';
    const libraryId = `LIB-${deptCode}-2026-${Math.floor(100 + Math.random() * 900)}`;
    const passwordHash = await bcrypt.hash(password, 10);

    const { rows } = await query<UserRow>(
      `INSERT INTO users (id, role, name, email, password_hash, usn, library_id, department, semester, max_borrow_limit, avatar_color)
       VALUES ($1, 'STUDENT', $2, $3, $4, $5, $6, $7, $8, 4, 'from-blue-600 to-indigo-600')
       RETURNING *`,
      [id, name, normalizedEmail, passwordHash, normalizedUsn, libraryId, department, semester]
    );

    const userRow = rows[0];
    await createNotification({
      userId: userRow.id,
      title: 'Welcome to DigiLibrary',
      message: `Your student account (${normalizedUsn}) is active. Library Card ID: ${libraryId}.`,
      type: 'success',
      actionTab: 'CATALOG',
    });
    await notifyRole('ADMIN', {
      title: 'New Student Registered',
      message: `${name} (${normalizedUsn}) registered under ${department}.`,
      type: 'info',
      actionTab: 'STUDENTS',
    });

    const token = signToken({
      userId: userRow.id,
      role: 'STUDENT',
      email: userRow.email,
    });

    res.status(201).json({
      token,
      session: {
        role: 'STUDENT',
        user: mapUser(userRow),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { rows } = await query<UserRow>(`SELECT * FROM users WHERE id = $1 LIMIT 1`, [req.auth!.userId]);
    if (!rows[0]) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    res.json({
      role: rows[0].role,
      user: mapUser(rows[0]),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
