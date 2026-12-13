import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/db';
import { requireAuth, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { notifyRole } from '../services/notificationService';
import { BookRow, mapBook, UserRow } from '../utils/mappers';

const router = Router();

const shelfSchema = z.object({
  floor: z.coerce.number().int().min(1).max(20),
  wing: z.string().trim().min(1),
  rack: z.string().trim().min(1),
  shelfNumber: z.string().trim().min(1),
  callNumber: z.string().trim().min(1),
});

const bookSchema = z.object({
  title: z.string().trim().min(1, 'Title is required'),
  author: z.string().trim().min(1, 'Author is required'),
  isbn: z.string().trim().min(4, 'ISBN is required'),
  category: z.string().trim().min(1, 'Category is required'),
  publishedYear: z.coerce.number().int().min(1800).max(2100),
  totalCopies: z.coerce.number().int().min(0),
  availableCopies: z.coerce.number().int().min(0).optional(),
  shelfLocation: shelfSchema,
  coverGradient: z.string().optional().default('from-blue-600 to-indigo-800'),
  description: z.string().trim().optional().default(''),
  publisher: z.string().trim().min(1, 'Publisher is required'),
  tags: z.array(z.string()).optional().default([]),
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const availableOnly = req.query.availableOnly === 'true';

    const { rows } = await query<BookRow>(`SELECT * FROM books ORDER BY created_at DESC`);
    let books = rows.map(mapBook);

    if (search) {
      books = books.filter(
        (b) =>
          b.title.toLowerCase().includes(search) ||
          b.author.toLowerCase().includes(search) ||
          b.isbn.toLowerCase().includes(search) ||
          b.shelfLocation.callNumber.toLowerCase().includes(search)
      );
    }
    if (category && category !== 'ALL') {
      books = books.filter((b) => b.category === category);
    }
    if (availableOnly) {
      books = books.filter((b) => b.availableCopies > 0);
    }

    res.json(books);
  } catch (err) {
    next(err);
  }
});

router.get('/recommendations/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { rows: userRows } = await query<UserRow>(`SELECT * FROM users WHERE id = $1`, [req.auth!.userId]);
    const student = userRows[0];
    const { rows: bookRows } = await query<BookRow>(`SELECT * FROM books`);
    const { rows: loanRows } = await query<{ book_id: string }>(
      `SELECT book_id FROM loans WHERE student_id = $1`,
      [req.auth!.userId]
    );

    const borrowedIds = new Set(loanRows.map((l) => l.book_id));
    const allBooks = bookRows.map(mapBook);

    const deptKeywords = (student?.department || '').toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    const recommended = allBooks.filter((b) => {
      if (borrowedIds.has(b.id)) return false;
      const t = b.title.toLowerCase();
      const c = b.category.toLowerCase();
      return deptKeywords.some((kw) => c.includes(kw) || t.includes(kw));
    });

    if (recommended.length >= 3) {
      res.json(recommended.slice(0, 4));
      return;
    }

    const recIds = new Set(recommended.map((b) => b.id));
    const fallback = allBooks.filter((b) => !borrowedIds.has(b.id) && !recIds.has(b.id) && b.availableCopies > 0);
    res.json([...recommended, ...fallback].slice(0, 4));
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await query<BookRow>(`SELECT * FROM books WHERE id = $1`, [req.params.id]);
    if (!rows[0]) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    res.json(mapBook(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const parsed = bookSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid book data' });
      return;
    }
    const d = parsed.data;
    const availableCopies = d.availableCopies ?? d.totalCopies;
    if (availableCopies > d.totalCopies) {
      res.status(400).json({ error: 'Available copies cannot exceed total copies.' });
      return;
    }

    const id = `book_${Date.now()}`;
    const { rows } = await query<BookRow>(
      `INSERT INTO books (id, title, author, isbn, category, published_year, total_copies, available_copies, floor, wing, rack, shelf_number, call_number, cover_gradient, description, publisher, tags)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::jsonb)
       RETURNING *`,
      [
        id,
        d.title,
        d.author,
        d.isbn,
        d.category,
        d.publishedYear,
        d.totalCopies,
        availableCopies,
        d.shelfLocation.floor,
        d.shelfLocation.wing,
        d.shelfLocation.rack,
        d.shelfLocation.shelfNumber,
        d.shelfLocation.callNumber,
        d.coverGradient,
        d.description || `Standard college textbook for ${d.category}.`,
        d.publisher,
        JSON.stringify(d.tags),
      ]
    );

    await notifyRole('ADMIN', {
      title: 'Catalog Book Added',
      message: `"${d.title}" (${d.totalCopies} copies) added to ${d.category}.`,
      type: 'success',
      actionTab: 'CATALOG',
    });

    res.status(201).json(mapBook(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, requireRole('ADMIN', 'LIBRARIAN'), async (req, res, next) => {
  try {
    const parsed = bookSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid book update' });
      return;
    }

    const { rows: existingRows } = await query<BookRow>(`SELECT * FROM books WHERE id = $1`, [req.params.id]);
    const existing = existingRows[0];
    if (!existing) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }

    const d = parsed.data;
    const totalCopies = d.totalCopies ?? existing.total_copies;
    const availableCopies = Math.min(totalCopies, d.availableCopies ?? existing.available_copies);

    const { rows } = await query<BookRow>(
      `UPDATE books SET
         title = $1, author = $2, isbn = $3, category = $4, published_year = $5,
         total_copies = $6, available_copies = $7,
         floor = $8, wing = $9, rack = $10, shelf_number = $11, call_number = $12,
         description = $13, publisher = $14
       WHERE id = $15
       RETURNING *`,
      [
        d.title ?? existing.title,
        d.author ?? existing.author,
        d.isbn ?? existing.isbn,
        d.category ?? existing.category,
        d.publishedYear ?? existing.published_year,
        totalCopies,
        availableCopies,
        d.shelfLocation?.floor ?? existing.floor,
        d.shelfLocation?.wing ?? existing.wing,
        d.shelfLocation?.rack ?? existing.rack,
        d.shelfLocation?.shelfNumber ?? existing.shelf_number,
        d.shelfLocation?.callNumber ?? existing.call_number,
        d.description ?? existing.description,
        d.publisher ?? existing.publisher,
        req.params.id,
      ]
    );

    res.json(mapBook(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/shelf', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const parsed = shelfSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid shelf location' });
      return;
    }

    const s = parsed.data;
    const { rows } = await query<BookRow>(
      `UPDATE books SET floor = $1, wing = $2, rack = $3, shelf_number = $4, call_number = $5
       WHERE id = $6 RETURNING *`,
      [s.floor, s.wing, s.rack, s.shelfNumber, s.callNumber, req.params.id]
    );

    if (!rows[0]) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }

    res.json(mapBook(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { rows: activeLoans } = await query<{ id: string }>(
      `SELECT id FROM loans WHERE book_id = $1 AND status <> 'RETURNED' LIMIT 1`,
      [req.params.id]
    );
    if (activeLoans.length > 0) {
      res.status(409).json({ error: 'Cannot delete a book with active checked-out loans.' });
      return;
    }

    const { rowCount } = await query(`DELETE FROM books WHERE id = $1`, [req.params.id]);
    if (!rowCount) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    res.json({ success: true, message: 'Book removed from catalog.' });
  } catch (err) {
    next(err);
  }
});

export default router;
