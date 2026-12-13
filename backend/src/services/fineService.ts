export const DAILY_OVERDUE_FINE = 5; // ₹5.00 per day

export function calculateDaysRemaining(dueDateStr: string, referenceDate = new Date()): number {
  const due = new Date(dueDateStr + 'T00:00:00Z');
  const ref = new Date(referenceDate.toISOString().split('T')[0] + 'T00:00:00Z');
  const diffMs = due.getTime() - ref.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function calculateOverdueFine(
  dueDateStr: string,
  returnDateStr?: string | null,
  referenceDate = new Date()
): number {
  const ref = returnDateStr ? new Date(returnDateStr + 'T00:00:00Z') : referenceDate;
  const daysRemaining = calculateDaysRemaining(dueDateStr, ref);
  if (daysRemaining >= 0) return 0;
  return Math.abs(daysRemaining) * DAILY_OVERDUE_FINE;
}

export function computeLoanStatus(
  currentStatus: string,
  dueDateStr: string,
  referenceDate = new Date()
): 'ACTIVE' | 'DUE_SOON' | 'OVERDUE' | 'RETURNED' {
  if (currentStatus === 'RETURNED') return 'RETURNED';
  const daysRemaining = calculateDaysRemaining(dueDateStr, referenceDate);
  if (daysRemaining < 0) return 'OVERDUE';
  if (daysRemaining <= 2) return 'DUE_SOON';
  return 'ACTIVE';
}
