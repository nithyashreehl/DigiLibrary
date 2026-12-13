import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { z } from 'zod';
import { query } from '../config/db';
import { requireAuth, requireRole, AuthenticatedRequest } from '../middleware/auth';
import {
  saveEbookFile,
  getEbookStream,
  deleteStoredEbook,
} from '../services/storageProvider';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB max
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== 'application/pdf' && !file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(new Error('Only PDF files are allowed for e-books.'));
      return;
    }
    cb(null, true);
  },
});

interface EbookRow {
  id: string;
  title: string;
  author: string;
  subject: string;
  description: string;
  cover_gradient: string;
  file_url: string;
  storage_key: string | null;
  license_type: string;
  allow_download: boolean;
  uploaded_by: string | null;
  created_at: string | Date;
}

function mapEbook(r: EbookRow) {
  return {
    id: r.id,
    title: r.title,
    author: r.author,
    subject: r.subject,
    description: r.description,
    coverGradient: r.cover_gradient,
    fileUrl: r.storage_key ? `/api/ebooks/${r.id}/file` : r.file_url,
    isLocalFile: Boolean(r.storage_key),
    licenseType: r.license_type,
    allowDownload: r.allow_download,
  };
}

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const subject = typeof req.query.subject === 'string' ? req.query.subject.trim() : '';

    const { rows } = await query<EbookRow>(`SELECT * FROM ebooks ORDER BY created_at DESC`);
    let list = rows.map(mapEbook);

    if (search) {
      list = list.filter(
        (e) => e.title.toLowerCase().includes(search) || e.author.toLowerCase().includes(search)
      );
    }
    if (subject && subject !== 'ALL') {
      list = list.filter((e) => e.subject === subject);
    }

    res.json(list);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/file', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await query<EbookRow>(`SELECT * FROM ebooks WHERE id = $1`, [req.params.id]);
    const ebook = rows[0];
    if (!ebook) {
      res.status(404).json({ error: 'E-Book not found.' });
      return;
    }

    const wantDownload = req.query.download === 'true';
    if (wantDownload && !ebook.allow_download) {
      res.status(403).json({ error: 'Downloading is disabled for this licensed e-book. Online reading only.' });
      return;
    }

    if (ebook.storage_key) {
      const stream = await getEbookStream(ebook.storage_key);
      if (!stream) {
        res.status(404).json({ error: 'E-Book PDF file not found in object storage.' });
        return;
      }
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `${wantDownload ? 'attachment' : 'inline'}; filename="${ebook.title.replace(/[^a-zA-Z0-9._-]/g, '_')}.pdf"`
      );
      stream.pipe(res);
      return;
    }

    res.redirect(ebook.file_url);
  } catch (err) {
    next(err);
  }
});

const ebookMetaSchema = z.object({
  title: z.string().trim().min(2),
  author: z.string().trim().min(2),
  subject: z.string().trim().min(2),
  description: z.string().trim().optional().default(''),
  coverGradient: z.string().optional().default('from-indigo-600 to-blue-700'),
  fileUrl: z.string().trim().optional(),
  licenseType: z.string().trim().optional().default('Open Educational Resource'),
  allowDownload: z.union([z.boolean(), z.string()]).transform((v) => v === true || v === 'true'),
});

router.post('/', requireAuth, requireRole('ADMIN'), upload.single('pdf'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = ebookMetaSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid e-book metadata' });
      return;
    }

    const d = parsed.data;
    let storageKey: string | null = null;
    if (req.file) {
      storageKey = `${Date.now()}_${path.basename(req.file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      await saveEbookFile(storageKey, req.file.buffer, req.file.mimetype);
    }

    const fileUrl = storageKey ? `/api/ebooks/file/${storageKey}` : (d.fileUrl || '');

    if (!storageKey && !fileUrl) {
      res.status(400).json({ error: 'Please upload a PDF file or provide a valid OER PDF URL.' });
      return;
    }

    const id = `ebook_${Date.now()}`;
    const { rows } = await query<EbookRow>(
      `INSERT INTO ebooks (id, title, author, subject, description, cover_gradient, file_url, storage_key, license_type, allow_download, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        id,
        d.title,
        d.author,
        d.subject,
        d.description || `${d.subject} digital textbook.`,
        d.coverGradient,
        fileUrl,
        storageKey,
        d.licenseType,
        d.allowDownload,
        req.auth!.userId,
      ]
    );

    res.status(201).json(mapEbook(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { rows } = await query<EbookRow>(`SELECT * FROM ebooks WHERE id = $1`, [req.params.id]);
    if (!rows[0]) {
      res.status(404).json({ error: 'E-Book not found.' });
      return;
    }
    await deleteStoredEbook(rows[0].storage_key);
    await query(`DELETE FROM ebooks WHERE id = $1`, [req.params.id]);
    res.json({ success: true, message: 'E-Book removed from digital library.' });
  } catch (err) {
    next(err);
  }
});

export default router;
