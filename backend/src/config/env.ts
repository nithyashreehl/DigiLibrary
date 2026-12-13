import dotenv from 'dotenv';
import path from 'path';

// Load backend/.env first, then repo-root .env.local (written by `neon init`), without overriding explicit env vars
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env.local') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const hasS3Env = Boolean(
  (process.env.S3_BUCKET || process.env.AWS_ENDPOINT_URL_S3) &&
  (process.env.S3_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID) &&
  (process.env.S3_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY)
);

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || '',
  useInMemoryPg: process.env.USE_IN_MEMORY_PG === 'true' || !process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET || 'digilibrary_dev_secret_change_in_production_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  reminderCronSchedule: process.env.REMINDER_CRON_SCHEDULE || '0 8 * * *',
  ebookStorageProvider: process.env.EBOOK_STORAGE_PROVIDER || (hasS3Env ? 's3' : 'local'),
  ebookLocalDir: path.resolve(process.cwd(), process.env.EBOOK_LOCAL_DIR || './uploads/ebooks'),
  s3Bucket: process.env.S3_BUCKET || (process.env.AWS_ENDPOINT_URL_S3 ? 'uploads' : ''),
  s3Region: process.env.S3_REGION || process.env.AWS_REGION || 'ap-southeast-1',
  s3Endpoint: process.env.S3_ENDPOINT || process.env.AWS_ENDPOINT_URL_S3 || '',
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || '',
  s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY || '',
};
