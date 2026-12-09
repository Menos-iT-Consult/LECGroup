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

export async function getUploadUrl(key: string, contentType: string): Promise<{ uploadUrl: string; publicUrl: string }> {
  const command = new PutObjectCommand({
    Bucket: requiredEnv('R2_BUCKET_NAME'),
    Key: key,
    ContentType: contentType
  });
  const r2Client = getR2Client();
  const presignerClient = r2Client as Parameters<typeof getSignedUrl>[0];
  const presignerCommand = command as Parameters<typeof getSignedUrl>[1];
  const uploadUrl = await getSignedUrl(presignerClient, presignerCommand, { expiresIn: 600 });
  const publicUrl = `${process.env.R2_PUBLIC_URL?.replace(/\/$/, '')}/${key}`;
  return { uploadUrl, publicUrl };
}
