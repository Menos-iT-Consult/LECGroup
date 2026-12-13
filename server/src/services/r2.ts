import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function getR2Client() {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${requiredEnv('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: requiredEnv('R2_ACCESS_KEY_ID'),
      secretAccessKey: requiredEnv('R2_SECRET_ACCESS_KEY')
    }
  });
}

export async function getUploadUrl(key: string, contentType: string): Promise<{
  uploadUrl: string;
  publicUrl: string;
  uploadHeaders: Record<string, string>;
}> {
  const cacheControl = 'public, max-age=31536000, immutable';
  const command = new PutObjectCommand({
    Bucket: requiredEnv('R2_BUCKET_NAME'),
    Key: key,
    ContentType: contentType,
    CacheControl: cacheControl
  });
  const r2Client = getR2Client();
  const presignerClient = r2Client as Parameters<typeof getSignedUrl>[0];
  const presignerCommand = command as Parameters<typeof getSignedUrl>[1];
  const uploadUrl = await getSignedUrl(presignerClient, presignerCommand, { expiresIn: 600 });
  const publicBaseUrl = (process.env.R2_PUBLIC_URL || 'https://media.lecgroup.org').replace(/\/$/, '');
  const publicUrl = new URL(key, `${publicBaseUrl}/`).toString();
  return {
    uploadUrl,
    publicUrl,
    uploadHeaders: {
      'Content-Type': contentType,
      'Cache-Control': cacheControl
    }
  };
}

export async function configureR2Cors(): Promise<void> {
  const origins = [
    process.env.CLIENT_URL,
    'https://lecgroup.org',
    'https://www.lecgroup.org',
    'https://lecgroupsummits.vercel.app',
    'http://localhost:5173'
  ].filter((origin): origin is string => Boolean(origin)).map(origin => origin.replace(/\/$/, ''));
  const { PutBucketCorsCommand } = require('@aws-sdk/client-s3') as {
    PutBucketCorsCommand: new (input: unknown) => unknown;
  };
  const r2Client = getR2Client() as unknown as {
    send(command: unknown): Promise<unknown>;
  };
  await r2Client.send(new PutBucketCorsCommand({
    Bucket: requiredEnv('R2_BUCKET_NAME'),
    CORSConfiguration: {
      CORSRules: [{
        AllowedOrigins: [...new Set(origins)],
        AllowedMethods: ['PUT'],
        AllowedHeaders: ['Content-Type', 'Cache-Control', 'x-amz-checksum-crc32', 'x-amz-sdk-checksum-algorithm'],
        ExposeHeaders: ['ETag'],
        MaxAgeSeconds: 3600
      }]
    }
  }));
}
