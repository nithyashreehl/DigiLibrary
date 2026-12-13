import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../config/db';
import { requireAuth, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { calculateDaysRemaining, calculateOverdueFine, computeLoanStatus } from '../services/fineService';
import { createNotification } from '../services/notificationService';
import { formatDateStr } from '../utils/mappers';

const router = Router();

interface LoanJoinedRow {
  id: string;
  book_id: string;
  book_title: string;
  book_author: string;
  book_isbn: string;
  student_id: string;
  student_name: string;
  student_usn: string;
  student_library_id: string;
  issue_date: string | Date;
  due_date: string | Date;
  return_date: string | Date | null;
  status: string;
  fine_amount: string | number;
  fine_paid: boolean;
  fine_paid_amount: string | number;
  fine_due_date: string | Date | null;
  fine_waived: boolean;
}

function mapLoanRow(r: LoanJoinedRow) {
  const dueDate = formatDateStr(r.due_date);
  const issueDate = formatDateStr(r.issue_date);
  const returnDate = r.return_date ? formatDateStr(r.return_date) : undefined;
  const status = computeLoanStatus(r.status, dueDate);
  const daysRemaining = status === 'RETURNED' ? 0 : calculateDaysRemaining(dueDate);
  const calculatedFine =
    status === 'RETURNED' || r.fine_waived
      ? Number(r.fine_amount || 0)
      : Math.max(Number(r.fine_amount || 0), calculateOverdueFine(dueDate));

  return {
    id: r.id,
    bookId: r.book_id,
    bookTitle: r.book_title,
    bookAuthor: r.book_author,
    bookIsbn: r.book_isbn,
    studentId: r.student_id,
    studentName: r.student_name,
    studentUsn: r.student_usn,
    studentLibraryId: r.student_library_id,
    issueDate,
    dueDate,
    returnDate,
    status,
    daysRemaining,
    fineAmount: calculatedFine,
    finePaid: r.fine_paid,
    finePaidAmount: Number(r.fine_paid_amount || 0),
  };
}

router.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const isStaff = req.auth!.role === 'LIBRARIAN' || req.auth!.role === 'ADMIN';
    const sql = `
      SELECT l.*, b.title AS book_title, b.author AS book_author, b.isbn AS book_isbn,
             u.name AS student_name, u.usn AS student_usn, u.library_id AS student_library_id
      FROM loans l
      JOIN books b ON b.id = l.book_id
      JOIN users u ON u.id = l.student_id
      ${isStaff ? '' : 'WHERE l.student_id = $1'}
      ORDER BY l.created_at DESC
    `;
    const { rows } = await query<LoanJoinedRow>(sql, isStaff ? [] : [req.auth!.userId]);
    res.json(rows.map(mapLoanRow));
  } catch (err) {
    next(err);
  }
});

const issueSchema = z.object({
  bookId: z.string().trim().min(1),
  studentId: z.string().trim().optional(),
});

router.post('/issue', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = issueSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'bookId is required.' });
      return;
    }

    const targetStudentId =
      req.auth!.role === 'STUDENT' ? req.auth!.userId : parsed.data.studentId || req.auth!.userId;

    const result = await withTransaction(async (client) => {
      const { rows: bookRows } = await client.query<{
        id: string;
        title: string;
        author: string;
        isbn: string;
        available_copies: number;
      }>(`SELECT id, title, author, isbn, available_copies FROM books WHERE id = $1`, [parsed.data.bookId]);

      const book = bookRows[0];
      if (!book) {
        return { status: 404, body: { error: 'Book record not found in college catalog.' } };
      }
      if (book.available_copies <= 0) {
        return {
          status: 409,
          body: { error: `All copies of "${book.title}" are currently borrowed. Please place a reservation instead.` },
        };
      }

      const { rows: studentRows } = await client.query<{
        id: string;
        name: string;
        usn: string;
        library_id: string;
        max_borrow_limit: number;
      }>(`SELECT id, name, usn, library_id, max_borrow_limit FROM users WHERE id = $1 AND role = 'STUDENT'`, [
        targetStudentId,
      ]);

      const student = studentRows[0];
      if (!student) {
        return { status: 404, body: { error: 'Student account not found.' } };
      }

      const { rows: activeLoans } = await client.query<{ id: string; book_id: string }>(
        `SELECT id, book_id FROM loans WHERE student_id = $1 AND status <> 'RETURNED'`,
        [student.id]
      );

      if (activeLoans.length >= student.max_borrow_limit) {
        return {
          status: 409,
          body: { error: `Maximum borrow limit of ${student.max_borrow_limit} books reached. Please return a book first.` },
        };
      }

      if (activeLoans.some((l) => l.book_id === book.id)) {
        return { status: 409, body: { error: 'Student already has an active loan for this book.' } };
      }

      // Atomic decrement
      await client.query(`UPDATE books SET available_copies = available_copies - 1 WHERE id = $1`, [book.id]);

      const today = new Date();
      const due = new Date(today);
      due.setDate(today.getDate() + 14);
      const issueDateStr = today.toISOString().split('T')[0];
      const dueDateStr = due.toISOString().split('T')[0];
      const loanId = `loan_${Date.now()}`;

      await client.query(
        `INSERT INTO loans (id, book_id, student_id, issue_date, due_date, status, fine_amount, fine_paid)
         VALUES ($1, $2, $3, $4, $5, 'ACTIVE', 0, FALSE)`,
        [loanId, book.id, student.id, issueDateStr, dueDateStr]
      );

      // Fulfill any matching reservation
      await client.query(
        `UPDATE reservations SET status = 'FULFILLED'
         WHERE book_id = $1 AND student_id = $2 AND status IN ('WAITING', 'READY_FOR_PICKUP')`,
        [book.id, student.id]
      );

      // Create notification
      await createNotification(
        {
          userId: student.id,
          title: 'Book Issued',
          message: `You checked out "${book.title}". Due date: ${dueDateStr}.`,
          type: 'info',
          actionTab: 'MY_LOANS',
        },
        client
      );

      return {
        status: 201,
        body: {
          success: true,
          message: `Successfully issued "${book.title}"! Due date: ${dueDateStr}.`,
          loan: {
            id: loanId,
            bookId: book.id,
            bookTitle: book.title,
            bookAuthor: book.author,
            bookIsbn: book.isbn,
            studentId: student.id,
            studentName: student.name,
            studentUsn: student.usn,
            studentLibraryId: student.library_id,
            issueDate: issueDateStr,
            dueDate: dueDateStr,
            status: 'ACTIVE',
            daysRemaining: 14,
            fineAmount: 0,
            finePaid: false,
          },
        },
      };
    });

    res.status(result.status).json(result.body);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/return', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await withTransaction(async (client) => {
      const { rows: loanRows } = await client.query<{
        id: string;
        book_id: string;
        student_id: string;
        due_date: string | Date;
        status: string;
        fine_amount: string | number;
        fine_paid: boolean;
        fine_waived: boolean;
        book_title: string;
      }>(
        `SELECT l.*, b.title AS book_title FROM loans l JOIN books b ON b.id = l.book_id WHERE l.id = $1`,
        [req.params.id]
      );

      const loan = loanRows[0];
      if (!loan) {
        return { status: 404, body: { error: 'Loan record not found.' } };
      }
      if (req.auth!.role === 'STUDENT' && loan.student_id !== req.auth!.userId) {
        return { status: 403, body: { error: 'You can only return your own borrowed books.' } };
      }
      if (loan.status === 'RETURNED') {
        return { status: 409, body: { error: 'Book is already recorded as returned.' } };
      }

      const todayStr = new Date().toISOString().split('T')[0];
      const dueStr = formatDateStr(loan.due_date);
      const computedFine = loan.fine_waived ? 0 : Math.max(Number(loan.fine_amount || 0), calculateOverdueFine(dueStr, todayStr));
      const fineDueDate = computedFine > 0 && !loan.fine_paid ? (() => {
        const d = new Date();
        d.setDate(d.getDate() + 7);
        return d.toISOString().split('T')[0];
      })() : null;

      // Update book inventory exactly once
      await client.query(
        `UPDATE books SET available_copies = LEAST(total_copies, available_copies + 1) WHERE id = $1`,
        [loan.book_id]
      );

      await client.query(
        `UPDATE loans SET status = 'RETURNED', return_date = $1, fine_amount = $2, fine_due_date = COALESCE(fine_due_date, $3) WHERE id = $4`,
        [todayStr, computedFine, fineDueDate, loan.id]
      );

      // Promote next waiting reservation if any
      const { rows: waitingRes } = await client.query<{ id: string; student_id: string }>(
        `SELECT id, student_id FROM reservations WHERE book_id = $1 AND status = 'WAITING' ORDER BY queue_position ASC LIMIT 1`,
        [loan.book_id]
      );

      await createNotification(
        {
          userId: loan.student_id,
          title: 'Book Returned',
          message: `"${loan.book_title}" was returned on ${todayStr}.${
            computedFine > 0 && !loan.fine_paid ? ` Overdue fine: ₹${computedFine}.` : ''
          }`,
          type: computedFine > 0 && !loan.fine_paid ? 'warning' : 'success',
          actionTab: 'MY_LOANS',
        },
        client
      );

      if (waitingRes[0]) {
        const deadline = new Date();
        deadline.setDate(deadline.getDate() + 3);
        const deadlineStr = deadline.toISOString().split('T')[0];
        await client.query(
          `UPDATE reservations SET status = 'READY_FOR_PICKUP', pickup_deadline = $1 WHERE id = $2`,
          [deadlineStr, waitingRes[0].id]
        );
        await createNotification(
          {
            userId: waitingRes[0].student_id,
            title: 'Held Book Ready for Pickup',
            message: `Your reservation for "${loan.book_title}" is now held at the circulation desk until ${deadlineStr}.`,
            type: 'success',
            actionTab: 'RESERVATIONS',
          },
          client
        );
      }

      const pendingFine = loan.fine_paid ? 0 : computedFine;
      const fineMsg = pendingFine > 0 ? ` Note: ₹${pendingFine} overdue fine pending.` : '';

      return {
        status: 200,
        body: {
          success: true,
          message: `"${loan.book_title}" successfully returned to circulation.${fineMsg}`,
          fineAmount: pendingFine,
        },
      };
    });

    res.status(result.status).json(result.body);
  } catch (err) {
    next(err);
  }
});

const payFineSchema = z.object({
  amount: z.coerce.number().positive().optional(),
});

router.post('/:id/pay-fine', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = payFineSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payment amount.' });
      return;
    }

    const { rows: loanRows } = await query<{
      id: string;
      student_id: string;
      due_date: string | Date;
      fine_amount: string | number;
      fine_paid: boolean;
      fine_paid_amount: string | number;
      book_title: string;
    }>(
      `SELECT l.*, b.title AS book_title FROM loans l JOIN books b ON b.id = l.book_id WHERE l.id = $1`,
      [req.params.id]
    );

    const loan = loanRows[0];
    if (!loan) {
      res.status(404).json({ error: 'Loan not found.' });
      return;
    }
    if (req.auth!.role === 'STUDENT' && loan.student_id !== req.auth!.userId) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const totalFine = Math.max(Number(loan.fine_amount || 0), calculateOverdueFine(formatDateStr(loan.due_date)));
    const alreadyPaid = Number(loan.fine_paid_amount || 0);
    const remaining = Math.max(0, totalFine - alreadyPaid);
    const payAmount = parsed.data.amount ? Math.min(remaining, parsed.data.amount) : remaining;
    const newPaidAmount = alreadyPaid + payAmount;
    const isFullyPaid = newPaidAmount >= totalFine;

    await query(
      `UPDATE loans SET fine_amount = $1, fine_paid_amount = $2, fine_paid = $3 WHERE id = $4`,
      [totalFine, newPaidAmount, isFullyPaid, loan.id]
    );

    await createNotification({
      userId: loan.student_id,
      title: 'Fine Settled',
      message: `Receipt generated: Payment of ₹${payAmount} for "${loan.book_title}" recorded.`,
      type: 'success',
      actionTab: 'MY_LOANS',
    });

    res.json({
      success: true,
      message: isFullyPaid
        ? `Receipt generated! ₹${totalFine} marked as paid.`
        : `Partial payment of ₹${payAmount} recorded. Remaining balance: ₹${(totalFine - newPaidAmount).toFixed(2)}.`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/waive-fine', requireAuth, requireRole('LIBRARIAN', 'ADMIN'), async (req, res, next) => {
  try {
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim() ? req.body.reason.trim() : 'Librarian Discretion';
    const { rows: loanRows } = await query<{ id: string; student_id: string; book_title: string }>(
      `SELECT l.id, l.student_id, b.title AS book_title FROM loans l JOIN books b ON b.id = l.book_id WHERE l.id = $1`,
      [req.params.id]
    );
    const loan = loanRows[0];
    if (!loan) {
      res.status(404).json({ error: 'Loan not found.' });
      return;
    }

    await query(
      `UPDATE loans SET fine_amount = 0, fine_paid = TRUE, fine_waived = TRUE, waive_reason = $1 WHERE id = $2`,
      [reason, loan.id]
    );

    await createNotification({
      userId: loan.student_id,
      title: 'Fine Waived',
      message: `Your overdue fine for "${loan.book_title}" was waived by library administration (${reason}).`,
      type: 'info',
      actionTab: 'MY_LOANS',
    });

    res.json({ success: true, message: 'Fine waived successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
