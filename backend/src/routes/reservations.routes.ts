import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/db';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { createNotification, notifyRole } from '../services/notificationService';
import { formatDateStr } from '../utils/mappers';

const router = Router();

interface ResJoinedRow {
  id: string;
  book_id: string;
  book_title: string;
  book_author: string;
  student_id: string;
  student_name: string;
  student_usn: string;
  reserved_at: string | Date;
  status: string;
  queue_position: number;
  pickup_deadline: string | Date | null;
}

function mapReservation(r: ResJoinedRow) {
  return {
    id: r.id,
    bookId: r.book_id,
    bookTitle: r.book_title,
    bookAuthor: r.book_author,
    studentId: r.student_id,
    studentName: r.student_name,
    studentUsn: r.student_usn,
    reservedAt: formatDateStr(r.reserved_at),
    status: r.status,
    queuePosition: r.queue_position,
    pickupDeadline: r.pickup_deadline ? formatDateStr(r.pickup_deadline) : undefined,
  };
}

router.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const isStaff = req.auth!.role === 'LIBRARIAN' || req.auth!.role === 'ADMIN';
    const sql = `
      SELECT r.*, b.title AS book_title, b.author AS book_author, u.name AS student_name, u.usn AS student_usn
      FROM reservations r
      JOIN books b ON b.id = r.book_id
      JOIN users u ON u.id = r.student_id
      ${isStaff ? '' : 'WHERE r.student_id = $1'}
      ORDER BY r.created_at DESC
    `;
    const { rows } = await query<ResJoinedRow>(sql, isStaff ? [] : [req.auth!.userId]);
    res.json(rows.map(mapReservation));
  } catch (err) {
    next(err);
  }
});

const reserveSchema = z.object({
  bookId: z.string().trim().min(1),
});

router.post('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = reserveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'bookId is required.' });
      return;
    }

    const studentId = req.auth!.userId;
    const { rows: bookRows } = await query<{ id: string; title: string; author: string; available_copies: number }>(
      `SELECT id, title, author, available_copies FROM books WHERE id = $1`,
      [parsed.data.bookId]
    );
    const book = bookRows[0];
    if (!book) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }

    const { rows: existing } = await query<{ id: string }>(
      `SELECT id FROM reservations WHERE book_id = $1 AND student_id = $2 AND status IN ('WAITING', 'READY_FOR_PICKUP')`,
      [book.id, studentId]
    );
    if (existing.length > 0) {
      res.status(409).json({ error: 'You already have an active hold on this book.' });
      return;
    }

    const { rows: waitlist } = await query<{ id: string }>(
      `SELECT id FROM reservations WHERE book_id = $1 AND status IN ('WAITING', 'READY_FOR_PICKUP')`,
      [book.id]
    );

    const isAvailableNow = book.available_copies > 0;
    const todayStr = new Date().toISOString().split('T')[0];
    const deadline = new Date();
    deadline.setDate(deadline.getDate() + 3);
    const deadlineStr = deadline.toISOString().split('T')[0];

    const resId = `res_${Date.now()}`;
    const status = isAvailableNow ? 'READY_FOR_PICKUP' : 'WAITING';
    const queuePosition = isAvailableNow ? 1 : waitlist.length + 1;

    await query(
      `INSERT INTO reservations (id, book_id, student_id, reserved_at, status, queue_position, pickup_deadline)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [resId, book.id, studentId, todayStr, status, queuePosition, isAvailableNow ? deadlineStr : null]
    );

    await createNotification({
      userId: studentId,
      title: isAvailableNow ? 'Reservation Held for Pickup' : 'Waitlist Joined',
      message: isAvailableNow
        ? `"${book.title}" is held at the desk until ${deadlineStr}.`
        : `You are queued at position #${queuePosition} for "${book.title}".`,
      type: isAvailableNow ? 'success' : 'info',
      actionTab: 'RESERVATIONS',
    });

    await notifyRole('LIBRARIAN', {
      title: 'New Book Reservation',
      message: `A student placed a reservation for "${book.title}" (${isAvailableNow ? 'Ready for Pickup' : `Waitlist #${queuePosition}`}).`,
      type: 'info',
      actionTab: 'RESERVATIONS',
    });

    const message = isAvailableNow
      ? `A copy is currently on shelf! Reserved for 3 days until ${deadlineStr}.`
      : `Reserved! You are position #${queuePosition} in the waitlist.`;

    res.status(201).json({ success: true, message });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const isStaff = req.auth!.role === 'LIBRARIAN' || req.auth!.role === 'ADMIN';
    const { rows } = await query<{ id: string; student_id: string }>(
      `SELECT id, student_id FROM reservations WHERE id = $1`,
      [req.params.id]
    );
    if (!rows[0]) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }
    if (!isStaff && rows[0].student_id !== req.auth!.userId) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    await query(`DELETE FROM reservations WHERE id = $1`, [req.params.id]);
    res.json({ success: true, message: 'Reservation cancelled successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
