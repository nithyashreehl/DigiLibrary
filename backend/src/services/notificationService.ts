import cron from 'node-cron';
import { PoolClient } from 'pg';
import { query } from '../config/db';
import { env } from '../config/env';
import { formatDateStr } from '../utils/mappers';

export interface CreateNotificationInput {
  userId: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success';
  actionTab?: string | null;
  dedupeKey?: string | null;
}

export async function createNotification(
  input: CreateNotificationInput,
  client?: PoolClient
): Promise<boolean> {
  const exec = client ? client.query.bind(client) : query;
  const todayStr = new Date().toISOString().split('T')[0];
  const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  if (input.dedupeKey) {
    const { rows: existing } = await exec(
      `SELECT id FROM notifications WHERE dedupe_key = $1 LIMIT 1`,
      [input.dedupeKey]
    );
    if (existing.length > 0) return false;
  }

  await exec(
    `INSERT INTO notifications (id, user_id, title, message, type, action_tab, dedupe_key, date, read)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE)
     ON CONFLICT (dedupe_key) DO NOTHING`,
    [
      id,
      input.userId,
      input.title,
      input.message,
      input.type,
      input.actionTab || null,
      input.dedupeKey || null,
      todayStr,
    ]
  );
  return true;
}

export async function notifyRole(
  role: 'LIBRARIAN' | 'ADMIN',
  input: Omit<CreateNotificationInput, 'userId'>
): Promise<void> {
  const { rows: users } = await query<{ id: string }>(`SELECT id FROM users WHERE role = $1`, [role]);
  for (const u of users) {
    const dedupe = input.dedupeKey ? `${input.dedupeKey}:${u.id}` : undefined;
    await createNotification({ ...input, userId: u.id, dedupeKey: dedupe });
  }
}

interface ReminderLoanRow {
  loan_id: string;
  student_id: string;
  student_name: string;
  student_usn: string;
  book_title: string;
  due_date: string | Date;
  fine_amount: number;
  fine_paid: boolean;
  fine_paid_amount: number;
  fine_due_date: string | Date | null;
  fine_waived: boolean;
  status: string;
}

export async function runScheduledNotifications(referenceDate = new Date()): Promise<{
  created: number;
  skipped: number;
}> {
  const todayStr = referenceDate.toISOString().split('T')[0];
  const tomorrow = new Date(referenceDate);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split('T')[0];

  let created = 0;
  let skipped = 0;

  // 1. Student 1-day-before book return reminders
  const { rows: returnCandidates } = await query<ReminderLoanRow>(
    `SELECT l.id AS loan_id, l.student_id, u.name AS student_name, u.usn AS student_usn,
            b.title AS book_title, l.due_date, l.fine_amount, l.fine_paid, l.fine_paid_amount,
            l.fine_due_date, l.fine_waived, l.status
     FROM loans l
     JOIN users u ON u.id = l.student_id
     JOIN books b ON b.id = l.book_id
     WHERE l.status <> 'RETURNED' AND l.due_date = $1`,
    [tomorrowStr]
  );

  for (const row of returnCandidates) {
    const dueStr = formatDateStr(row.due_date);
    const inserted = await createNotification({
      userId: row.student_id,
      title: 'Book Due Tomorrow',
      message: `Reminder: "${row.book_title}" is due tomorrow (${dueStr}). Return by 5:00 PM to avoid ₹5/day overdue fines.`,
      type: 'warning',
      actionTab: 'MY_LOANS',
      dedupeKey: `return_1d:${row.loan_id}:${dueStr}`,
    });
    if (inserted) created++;
    else skipped++;
  }

  // 2. Student 1-day-before fine payment reminders
  const { rows: fineCandidates } = await query<ReminderLoanRow>(
    `SELECT l.id AS loan_id, l.student_id, u.name AS student_name, u.usn AS student_usn,
            b.title AS book_title, l.due_date, l.fine_amount, l.fine_paid, l.fine_paid_amount,
            l.fine_due_date, l.fine_waived, l.status
     FROM loans l
     JOIN users u ON u.id = l.student_id
     JOIN books b ON b.id = l.book_id
     WHERE l.fine_paid = FALSE AND l.fine_waived = FALSE AND l.fine_due_date = $1`,
    [tomorrowStr]
  );

  for (const row of fineCandidates) {
    const remainingFine = Math.max(0, Number(row.fine_amount) - Number(row.fine_paid_amount || 0));
    if (remainingFine <= 0) {
      skipped++;
      continue;
    }
    const fineDueStr = formatDateStr(row.fine_due_date);
    const inserted = await createNotification({
      userId: row.student_id,
      title: 'Fine Payment Due Tomorrow',
      message: `Pending fine balance of ₹${remainingFine.toFixed(2)} for "${row.book_title}" is due tomorrow (${fineDueStr}).`,
      type: 'warning',
      actionTab: 'MY_LOANS',
      dedupeKey: `fine_1d:${row.loan_id}:${fineDueStr}`,
    });
    if (inserted) created++;
    else skipped++;
  }

  // 3. Librarian alerts for overdue books
  const { rows: overdueLoans } = await query<ReminderLoanRow>(
    `SELECT l.id AS loan_id, l.student_id, u.name AS student_name, u.usn AS student_usn,
            b.title AS book_title, l.due_date
     FROM loans l
     JOIN users u ON u.id = l.student_id
     JOIN books b ON b.id = l.book_id
     WHERE l.status <> 'RETURNED' AND l.due_date < $1`,
    [todayStr]
  );

  if (overdueLoans.length > 0) {
    const { rows: librarians } = await query<{ id: string }>(`SELECT id FROM users WHERE role = 'LIBRARIAN'`);
    for (const row of overdueLoans) {
      const dueStr = formatDateStr(row.due_date);
      for (const lib of librarians) {
        const inserted = await createNotification({
          userId: lib.id,
          title: 'Overdue Book Alert',
          message: `${row.student_name} (${row.student_usn}) has an overdue loan for "${row.book_title}" (due ${dueStr}).`,
          type: 'warning',
          actionTab: 'FINES',
          dedupeKey: `overdue_lib:${row.loan_id}:${lib.id}`,
        });
        if (inserted) created++;
        else skipped++;
      }
    }
  }

  return { created, skipped };
}

let scheduledTask: cron.ScheduledTask | null = null;

export function startNotificationScheduler(): void {
  if (scheduledTask) return;
  if (!cron.validate(env.reminderCronSchedule)) {
    console.warn(`Invalid REMINDER_CRON_SCHEDULE: ${env.reminderCronSchedule}`);
    return;
  }
  scheduledTask = cron.schedule(env.reminderCronSchedule, () => {
    runScheduledNotifications().catch((err) => {
      console.error('[NotificationScheduler] Run failed:', err);
    });
  });
}
