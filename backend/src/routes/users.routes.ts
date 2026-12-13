import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../config/db';
import { requireAuth, requireRole } from '../middleware/auth';
import { mapUser, UserRow } from '../utils/mappers';

const router = Router();

router.get('/students', requireAuth, requireRole('LIBRARIAN', 'ADMIN'), async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const { rows } = await query<UserRow>(`SELECT * FROM users WHERE role = 'STUDENT' ORDER BY created_at DESC`);
    let list = rows.map(mapUser);
    if (q) {
      list = list.filter(
        (s: any) =>
          s.name.toLowerCase().includes(q) ||
          s.usn.toLowerCase().includes(q) ||
          s.libraryId.toLowerCase().includes(q)
      );
    }
    res.json(list);
  } catch (err) {
    next(err);
  }
});

const createStudentSchema = z.object({
  name: z.string().trim().min(2),
  usn: z.string().trim().min(4),
  email: z.string().trim().email(),
  department: z.string().trim().min(2),
  semester: z.coerce.number().int().min(1).max(8),
  maxBorrowLimit: z.coerce.number().int().min(1).max(10).optional().default(4),
  password: z.string().min(6).optional().default('demo@student2026'),
});

router.post('/students', requireAuth, requireRole('ADMIN', 'LIBRARIAN'), async (req, res, next) => {
  try {
    const parsed = createStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student data' });
      return;
    }
    const d = parsed.data;
    const usn = d.usn.toUpperCase();
    const email = d.email.toLowerCase();

    const { rows: dup } = await query<{ id: string }>(
      `SELECT id FROM users WHERE UPPER(usn) = $1 OR LOWER(email) = $2 LIMIT 1`,
      [usn, email]
    );
    if (dup.length > 0) {
      res.status(409).json({ error: 'Student with this USN or email already exists.' });
      return;
    }

    const id = `std_${Date.now()}`;
    const deptCode = d.department.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'CS';
    const libraryId = `LIB-${deptCode}-2026-${Math.floor(100 + Math.random() * 900)}`;
    const hash = await bcrypt.hash(d.password, 10);

    const { rows } = await query<UserRow>(
      `INSERT INTO users (id, role, name, email, password_hash, usn, library_id, department, semester, max_borrow_limit, avatar_color)
       VALUES ($1, 'STUDENT', $2, $3, $4, $5, $6, $7, $8, $9, 'from-blue-600 to-indigo-600')
       RETURNING *`,
      [id, d.name, email, hash, usn, libraryId, d.department, d.semester, d.maxBorrowLimit]
    );

    res.status(201).json(mapUser(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.get('/librarians', requireAuth, requireRole('ADMIN'), async (_req, res, next) => {
  try {
    const { rows } = await query<UserRow>(`SELECT * FROM users WHERE role = 'LIBRARIAN' ORDER BY created_at DESC`);
    res.json(rows.map(mapUser));
  } catch (err) {
    next(err);
  }
});

const createLibrarianSchema = z.object({
  name: z.string().trim().min(2),
  staffId: z.string().trim().min(3),
  email: z.string().trim().email(),
  desk: z.string().trim().min(2),
  shift: z.string().trim().min(2),
  password: z.string().min(6).optional().default('demo@lib2026'),
});

router.post('/librarians', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const parsed = createLibrarianSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid librarian data' });
      return;
    }
    const d = parsed.data;
    const staffId = d.staffId.toUpperCase();
    const email = d.email.toLowerCase();

    const { rows: dup } = await query<{ id: string }>(
      `SELECT id FROM users WHERE UPPER(staff_id) = $1 OR LOWER(email) = $2 LIMIT 1`,
      [staffId, email]
    );
    if (dup.length > 0) {
      res.status(409).json({ error: 'Librarian with this Staff ID or email already exists.' });
      return;
    }

    const id = `lib_${Date.now()}`;
    const hash = await bcrypt.hash(d.password, 10);

    const { rows } = await query<UserRow>(
      `INSERT INTO users (id, role, name, email, password_hash, staff_id, desk, shift)
       VALUES ($1, 'LIBRARIAN', $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [id, d.name, email, hash, staffId, d.desk, d.shift]
    );

    res.status(201).json(mapUser(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.get('/locations', requireAuth, async (_req, res, next) => {
  try {
    const { rows } = await query<{
      id: string;
      floor: number;
      wing: string;
      rack_prefix: string;
      total_racks: number;
      capacity_books: number;
      category_focus: string;
    }>(`SELECT * FROM library_locations ORDER BY floor ASC, id ASC`);

    res.json(
      rows.map((r) => ({
        id: r.id,
        floor: r.floor,
        wing: r.wing,
        rackPrefix: r.rack_prefix,
        totalRacks: r.total_racks,
        capacityBooks: r.capacity_books,
        categoryFocus: r.category_focus,
      }))
    );
  } catch (err) {
    next(err);
  }
});

export default router;
