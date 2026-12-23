import { S3Client, PutObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

// CRITICAL: This module must only run on the server
if (typeof window !== 'undefined') {
   throw new Error('[R2] This module can only be used on the server side');
}

// Get R2 credentials from environment
const accountId = process.env.R2_ACCOUNT_ID ?? (import.meta.env.DEV ? import.meta.env.R2_ACCOUNT_ID : undefined);
const accessKeyId = process.env.R2_ACCESS_KEY_ID ?? (import.meta.env.DEV ? import.meta.env.R2_ACCESS_KEY_ID : undefined);
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY ?? (import.meta.env.DEV ? import.meta.env.R2_SECRET_ACCESS_KEY : undefined);
const bucketName = process.env.R2_BUCKET_NAME ?? (import.meta.env.DEV ? import.meta.env.R2_BUCKET_NAME : undefined);
const publicUrl = process.env.R2_PUBLIC_URL ?? (import.meta.env.DEV ? import.meta.env.R2_PUBLIC_URL : undefined);

// Validate environment variables
if (!accountId || !accessKeyId || !secretAccessKey || !bucketName || !publicUrl) {
   console.error('[R2] Missing required environment variables. Please check your .env file.');
   console.error('[R2] Required: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL');
}

// Create R2 client (S3-compatible) - disable checksums for browser compatibility
export const r2Client =
   accountId && accessKeyId && secretAccessKey
      ? new S3Client({
           region: 'auto',
           endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
           credentials: {
              accessKeyId,
              secretAccessKey,
           },
           // Disable checksums - R2 doesn't support them and they break pre-signed URLs for browser uploads
           requestChecksumCalculation: 'WHEN_REQUIRED',
           responseChecksumValidation: 'WHEN_REQUIRED',
        })
      : null;

/**
 * Upload file to R2
 * @param file - File buffer
 * @param filePath - Path in bucket (e.g., 'thumbnails/image.jpg')
 * @param contentType - MIME type (e.g., 'image/jpeg')
 * @returns Public URL of uploaded file
 */
export async function uploadToR2(file: Buffer, filePath: string, contentType: string = 'application/octet-stream'): Promise<string> {
   if (!r2Client) {
      throw new Error('[R2] Client not initialized. Check environment variables.');
   }

   if (!bucketName) {
      throw new Error('[R2] Bucket name not configured.');
   }

   try {
      const command = new PutObjectCommand({
         Bucket: bucketName,
         Key: filePath,
         Body: file,
         ContentType: contentType,
      });

      await r2Client.send(command);

      // Return public URL
      const publicFileUrl = `${publicUrl}/${filePath}`;
      console.log('[R2] File uploaded successfully:', publicFileUrl);

      return publicFileUrl;
   } catch (error) {
      console.error('[R2] Upload failed:', error);
      throw error;
   }
}

/**
 * Delete file from R2
 * @param filePath - Path in bucket (e.g., 'thumbnails/image.jpg')
 */
export async function deleteFromR2(filePath: string): Promise<void> {
   if (!r2Client) {
      throw new Error('[R2] Client not initialized. Check environment variables.');
   }

   if (!bucketName) {
      throw new Error('[R2] Bucket name not configured.');
   }

   try {
      const command = new DeleteObjectCommand({
         Bucket: bucketName,
         Key: filePath,
      });

      await r2Client.send(command);
      console.log('[R2] File deleted successfully:', filePath);
   } catch (error) {
      console.error('[R2] Delete failed:', error);
      throw error;
   }
}

/**
 * Check if file exists in R2
 * @param filePath - Path in bucket
 * @returns true if file exists, false otherwise
 */
export async function fileExistsInR2(filePath: string): Promise<boolean> {
   if (!r2Client) {
      throw new Error('[R2] Client not initialized. Check environment variables.');
   }

   if (!bucketName) {
      throw new Error('[R2] Bucket name not configured.');
   }

   try {
      const command = new HeadObjectCommand({
         Bucket: bucketName,
         Key: filePath,
      });

      await r2Client.send(command);
      return true;
   } catch (error: any) {
      if (error.name === 'NotFound' || error.$metadata?.httpStatusCode === 404) {
         return false;
      }
      throw error;
   }
}

/**
 * Get R2 bucket name
 */
export function getR2BucketName(): string {
   return bucketName || '';
}

/**
 * Get R2 public URL base
 */
export function getR2PublicUrl(): string {
   return publicUrl || '';
}

/**
 * Generate a pre-signed URL for direct browser upload to R2
 * @param key - Object key (file path in bucket)
 * @param contentType - MIME type of the file
 * @param expiresIn - URL expiration time in seconds (default: 300 = 5 minutes)
 * @returns Pre-signed URL for PUT request
 */
export async function getPresignedUploadUrl(key: string, contentType: string, expiresIn: number = 300): Promise<{ uploadUrl: string; publicUrl: string }> {
   if (!r2Client) {
      throw new Error('[R2] Client not initialized. Check environment variables.');
   }

   if (!bucketName) {
      throw new Error('[R2] Bucket name not configured.');
   }

   const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      ContentType: contentType,
   });

   // Include content-type in signed headers so browser can send it
   const uploadUrl = await getSignedUrl(r2Client, command, {
      expiresIn,
      signableHeaders: new Set(['content-type']),
   });
   const filePublicUrl = `${publicUrl}/${key}`;

   console.log('[R2] Generated pre-signed URL for:', key);

   return { uploadUrl, publicUrl: filePublicUrl };
}
