import { randomUUID } from "node:crypto";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";

export const MAX_EVIDENCE_FILE_BYTES = 10 * 1024 * 1024; // 10 MiB

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "application/pdf",
  "text/plain",
  "application/zip",
] as const;

export type AllowedEvidenceMimeType = (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number];

const StorageEnvSchema = z.object({
  S3_ENDPOINT: z.string().url("S3_ENDPOINT must be a valid URL"),
  S3_PUBLIC_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().min(1).default("us-east-1"),
  S3_ACCESS_KEY: z.string().min(1, "S3_ACCESS_KEY is required"),
  S3_SECRET_KEY: z.string().min(1, "S3_SECRET_KEY is required"),
  S3_BUCKET_EVIDENCE: z.string().min(1).default("submission-evidence"),
  S3_BUCKET_ASSETS: z.string().min(1).default("domain-assets"),
  S3_FORCE_PATH_STYLE: z
    .string()
    .optional()
    .transform((v) => v !== "false"),
});

export interface StorageConfig {
  endpoint: string;
  publicEndpoint?: string;
  region: string;
  accessKey: string;
  secretKey: string;
  evidenceBucket: string;
  assetsBucket: string;
  forcePathStyle: boolean;
}

/**
 * Loads server-only S3/MinIO storage configuration. Never callable in browser bundles.
 */
export function getStorageConfig(): StorageConfig {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: Storage credentials cannot be accessed in browser.");
  }

  const parsed = StorageEnvSchema.safeParse({
    S3_ENDPOINT: process.env.S3_ENDPOINT,
    S3_PUBLIC_ENDPOINT: process.env.S3_PUBLIC_ENDPOINT || undefined,
    S3_REGION: process.env.S3_REGION || "us-east-1",
    S3_ACCESS_KEY: process.env.S3_ACCESS_KEY,
    S3_SECRET_KEY: process.env.S3_SECRET_KEY,
    S3_BUCKET_EVIDENCE: process.env.S3_BUCKET_EVIDENCE || "submission-evidence",
    S3_BUCKET_ASSETS: process.env.S3_BUCKET_ASSETS || "domain-assets",
    S3_FORCE_PATH_STYLE: process.env.S3_FORCE_PATH_STYLE,
  });

  if (!parsed.success) {
    throw new AppError(
      "INTERNAL_ERROR",
      `Storage configuration invalid: ${parsed.error.issues.map((i) => i.message).join("; ")}`
    );
  }

  return {
    endpoint: parsed.data.S3_ENDPOINT,
    publicEndpoint: parsed.data.S3_PUBLIC_ENDPOINT,
    region: parsed.data.S3_REGION,
    accessKey: parsed.data.S3_ACCESS_KEY,
    secretKey: parsed.data.S3_SECRET_KEY,
    evidenceBucket: parsed.data.S3_BUCKET_EVIDENCE,
    assetsBucket: parsed.data.S3_BUCKET_ASSETS,
    forcePathStyle: parsed.data.S3_FORCE_PATH_STYLE,
  };
}

/**
 * Creates a configured S3Client for MinIO or S3-compatible object storage.
 */
export function createS3Client(config: StorageConfig = getStorageConfig()): S3Client {
  return new S3Client({
    region: config.region,
    endpoint: config.publicEndpoint ?? config.endpoint,
    forcePathStyle: config.forcePathStyle,
    credentials: {
      accessKeyId: config.accessKey,
      secretAccessKey: config.secretKey,
    },
  });
}

/**
 * Sanitizes a user-supplied filename to prevent path traversal and unsafe key characters.
 */
export function sanitizeStorageFilename(fileName: string): string {
  const baseName = fileName.replace(/\\/g, "/").split("/").pop() ?? "";
  const cleaned = baseName
    .replace(/\.\.+/g, ".")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^_+/, "")
    .slice(0, 120);

  if (!cleaned || cleaned === "." || cleaned === "..") {
    throw new AppError("VALIDATION_ERROR", "Invalid file name.");
  }

  return cleaned;
}

/**
 * Builds a deterministic, user-scoped object key: `<userId>/<taskId>/<uuid>-<filename>`.
 */
export function buildEvidenceObjectKey(userId: string, taskId: string, fileName: string): string {
  const safeName = sanitizeStorageFilename(fileName);
  return `${userId}/${taskId}/${randomUUID()}-${safeName}`;
}

/**
 * Ensures an attachment object key is scoped strictly to the submitting user and contains no traversal.
 */
export function assertEvidenceKeyOwnership(userId: string, objectKey: string): void {
  if (
    !objectKey ||
    objectKey.includes("..") ||
    objectKey.includes("\\") ||
    objectKey.startsWith("/") ||
    !objectKey.startsWith(`${userId}/`)
  ) {
    throw new AppError("FORBIDDEN", "Attachment path does not belong to the authenticated user.");
  }
}

export interface PresignedUploadResult {
  upload_url: string;
  storage_path: string;
  expires_in: number;
}

/**
 * Generates a short-lived presigned PUT URL for private submission evidence upload.
 */
export async function createPresignedEvidenceUpload(
  params: {
    userId: string;
    taskId: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    expiresInSeconds?: number;
  },
  deps?: { config?: StorageConfig; client?: S3Client }
): Promise<PresignedUploadResult> {
  if (!(ALLOWED_EVIDENCE_MIME_TYPES as readonly string[]).includes(params.mimeType)) {
    throw new AppError("VALIDATION_ERROR", "Unsupported evidence file MIME type.");
  }

  if (params.fileSizeBytes < 1 || params.fileSizeBytes > MAX_EVIDENCE_FILE_BYTES) {
    throw new AppError(
      "VALIDATION_ERROR",
      `File size must be between 1 byte and ${MAX_EVIDENCE_FILE_BYTES} bytes.`
    );
  }

  const config = deps?.config ?? getStorageConfig();
  const client = deps?.client ?? createS3Client(config);
  const expiresIn = params.expiresInSeconds ?? 300;
  const storagePath = buildEvidenceObjectKey(params.userId, params.taskId, params.fileName);

  const command = new PutObjectCommand({
    Bucket: config.evidenceBucket,
    Key: storagePath,
    ContentType: params.mimeType,
    ContentLength: params.fileSizeBytes,
  });

  const uploadUrl = await getSignedUrl(client, command, { expiresIn });
  return {
    upload_url: uploadUrl,
    storage_path: storagePath,
    expires_in: expiresIn,
  };
}

/**
 * Generates a short-lived presigned GET URL for reviewers or the owning student.
 */
export async function createPresignedEvidenceDownload(
  storagePath: string,
  expiresInSeconds = 300,
  deps?: { config?: StorageConfig; client?: S3Client }
): Promise<string> {
  if (!storagePath || storagePath.includes("..") || storagePath.startsWith("/")) {
    throw new AppError("VALIDATION_ERROR", "Invalid storage object key.");
  }

  const config = deps?.config ?? getStorageConfig();
  const client = deps?.client ?? createS3Client(config);

  const command = new GetObjectCommand({
    Bucket: config.evidenceBucket,
    Key: storagePath,
  });

  return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
}
