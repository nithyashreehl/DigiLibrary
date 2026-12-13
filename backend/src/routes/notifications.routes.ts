import { Router } from 'express';
import { query } from '../config/db';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { formatDateStr } from '../utils/mappers';

const router = Router();

router.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { rows } = await query<{
      id: string;
      user_id: string;
      title: string;
      message: string;
      type: 'info' | 'warning' | 'success';
      action_tab: string | null;
      date: string | Date;
      read: boolean;
    }>(`SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC`, [req.auth!.userId]);

    res.json(
      rows.map((r) => ({
        id: r.id,
        studentId: r.user_id,
        title: r.title,
        message: r.message,
        type: r.type,
        actionTab: r.action_tab || undefined,
        date: formatDateStr(r.date),
        read: r.read,
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.patch('/read-all', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    await query(`UPDATE notifications SET read = TRUE WHERE user_id = $1 AND read = FALSE`, [
      req.auth!.userId,
    ]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    await query(`UPDATE notifications SET read = TRUE WHERE id = $1 AND user_id = $2`, [
      req.params.id,
      req.auth!.userId,
    ]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
