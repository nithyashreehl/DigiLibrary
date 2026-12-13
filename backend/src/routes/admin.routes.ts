import { Router } from 'express';
import { query } from '../config/db';
import { requireAuth, requireRole } from '../middleware/auth';
import { runScheduledNotifications } from '../services/notificationService';
import { computeLoanStatus } from '../services/fineService';
import { formatDateStr } from '../utils/mappers';

const router = Router();

router.get('/stats', requireAuth, requireRole('LIBRARIAN', 'ADMIN'), async (_req, res, next) => {
  try {
    const { rows: books } = await query<{ total_copies: number; available_copies: number }>(
      `SELECT total_copies, available_copies FROM books`
    );
    const { rows: loans } = await query<{
      status: string;
      due_date: string | Date;
      fine_amount: string | number;
      fine_paid: boolean;
      fine_paid_amount: string | number;
    }>(`SELECT status, due_date, fine_amount, fine_paid, fine_paid_amount FROM loans`);
    const { rows: resRows } = await query<{ id: string }>(
      `SELECT id FROM reservations WHERE status IN ('WAITING', 'READY_FOR_PICKUP')`
    );
    const { rows: userCounts } = await query<{ role: string; count: string }>(
      `SELECT role, COUNT(*)::text AS count FROM users GROUP BY role`
    );

    const totalTitles = books.length;
    const totalCopies = books.reduce((a, b) => a + b.total_copies, 0);
    const availableCopies = books.reduce((a, b) => a + b.available_copies, 0);

    let activeLoansCount = 0;
    let overdueLoansCount = 0;
    let totalFines = 0;
    let unpaidFines = 0;

    for (const l of loans) {
      const st = computeLoanStatus(l.status, formatDateStr(l.due_date));
      if (st !== 'RETURNED') activeLoansCount++;
      if (st === 'OVERDUE') overdueLoansCount++;
      const fine = Number(l.fine_amount || 0);
      totalFines += fine;
      if (!l.fine_paid) {
        unpaidFines += Math.max(0, fine - Number(l.fine_paid_amount || 0));
      }
    }

    const studentRow = userCounts.find((u) => u.role === 'STUDENT');
    const libRow = userCounts.find((u) => u.role === 'LIBRARIAN');

    res.json({
      totalTitles,
      totalCopies,
      availableCopies,
      issuedCopies: totalCopies - availableCopies,
      activeLoansCount,
      overdueLoansCount,
      totalStudents: Number(studentRow?.count || 0),
      totalLibrarians: Number(libRow?.count || 0),
      totalFines,
      unpaidFines,
      collectedFines: Math.max(0, totalFines - unpaidFines),
      activeReservationsCount: resRows.length,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/notifications/run', requireAuth, requireRole('ADMIN'), async (_req, res, next) => {
  try {
    const summary = await runScheduledNotifications();
    res.json({ success: true, summary });
  } catch (err) {
    next(err);
  }
});

export default router;
