import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { env } from '../config/env';

/**
 * Object Storage Abstraction for E-Book PDFs.
 * Supports:
 * - 's3': Private S3-compatible bucket (AWS S3, Cloudflare R2, Supabase S3) streamed via authenticated API
 * - 'local': Local / persistent disk directory (e.g., Render Disk at /var/data/ebooks)
 */
export function isS3Configured(): boolean {
  return (
    env.ebookStorageProvider === 's3' &&
    Boolean(env.s3Bucket && env.s3AccessKeyId && env.s3SecretAccessKey)
  );
}

function getS3Client(): S3Client {
  return new S3Client({
    region: env.s3Region,
    endpoint: env.s3Endpoint || undefined,
    forcePathStyle: Boolean(env.s3Endpoint),
    credentials: {
      accessKeyId: env.s3AccessKeyId,
      secretAccessKey: env.s3SecretAccessKey,
    },
  });
}

export function ensureLocalStorageDir(): void {
  if (!fs.existsSync(env.ebookLocalDir)) {
    fs.mkdirSync(env.ebookLocalDir, { recursive: true });
  }
}

export function getLocalEbookPath(storageKey: string): string {
  const safeKey = path.basename(storageKey);
  return path.join(env.ebookLocalDir, safeKey);
}

export async function saveEbookFile(
  storageKey: string,
  buffer: Buffer,
  contentType = 'application/pdf'
): Promise<void> {
  if (isS3Configured()) {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: env.s3Bucket,
        Key: `ebooks/${storageKey}`,
        Body: buffer,
        ContentType: contentType,
      })
    );
    return;
  }

  ensureLocalStorageDir();
  fs.writeFileSync(getLocalEbookPath(storageKey), buffer);
}

export async function getEbookStream(storageKey: string): Promise<Readable | null> {
  if (isS3Configured()) {
    const client = getS3Client();
    const response = await client.send(
      new GetObjectCommand({
        Bucket: env.s3Bucket,
        Key: `ebooks/${storageKey}`,
      })
    );
    if (!response.Body) return null;
    return response.Body as Readable;
  }

  const fullPath = getLocalEbookPath(storageKey);
  if (!fs.existsSync(fullPath)) return null;
  return fs.createReadStream(fullPath);
}

export async function deleteStoredEbook(storageKey?: string | null): Promise<void> {
  if (!storageKey) return;
  if (isS3Configured()) {
    const client = getS3Client();
    await client
      .send(
        new DeleteObjectCommand({
          Bucket: env.s3Bucket,
          Key: `ebooks/${storageKey}`,
        })
      )
      .catch(() => {});
  }

  const fullPath = getLocalEbookPath(storageKey);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}
