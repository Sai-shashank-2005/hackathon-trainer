// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  MAX_EVIDENCE_FILE_BYTES,
  assertEvidenceKeyOwnership,
  buildEvidenceObjectKey,
  createPresignedEvidenceDownload,
  createPresignedEvidenceUpload,
  sanitizeStorageFilename,
  type StorageConfig,
} from "@/lib/storage";

const MOCK_CONFIG: StorageConfig = {
  endpoint: "http://127.0.0.1:9000",
  region: "us-east-1",
  accessKey: "minio-test-key",
  secretKey: "minio-test-secret",
  evidenceBucket: "submission-evidence",
  assetsBucket: "domain-assets",
  forcePathStyle: true,
};

describe("P3 Storage Presigner & Security Guards", () => {
  it("sanitizes filenames and strips traversal segments", () => {
    expect(sanitizeStorageFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeStorageFilename("my screenshot (1).png")).toBe("my_screenshot__1_.png");
    expect(() => sanitizeStorageFilename("..")).toThrowError(/Invalid file name/);
  });

  it("builds user/task-scoped keys and rejects cross-user or traversal keys", () => {
    const userId = "00000000-0000-0000-0000-000000000001";
    const taskId = "00000000-0000-0000-0000-000000000002";
    const key = buildEvidenceObjectKey(userId, taskId, "proof.pdf");
    expect(key.startsWith(`${userId}/${taskId}/`)).toBe(true);
    expect(key.endsWith("-proof.pdf")).toBe(true);

    expect(() => assertEvidenceKeyOwnership(userId, key)).not.toThrow();
    expect(() =>
      assertEvidenceKeyOwnership("00000000-0000-0000-0000-000000000099", key)
    ).toThrowError(/does not belong/);
    expect(() => assertEvidenceKeyOwnership(userId, `${userId}/../other/file.pdf`)).toThrowError(
      /does not belong/
    );
  });

  it("generates presigned PUT and GET URLs and rejects invalid MIME types and oversized files", async () => {
    const userId = "00000000-0000-0000-0000-000000000001";
    const taskId = "00000000-0000-0000-0000-000000000002";

    const upload = await createPresignedEvidenceUpload(
      {
        userId,
        taskId,
        fileName: "architecture.png",
        mimeType: "image/png",
        fileSizeBytes: 1024,
      },
      { config: MOCK_CONFIG }
    );

    expect(upload.upload_url).toContain("http://127.0.0.1:9000/submission-evidence/");
    expect(upload.upload_url).toContain("X-Amz-Signature=");
    expect(upload.storage_path.startsWith(`${userId}/${taskId}/`)).toBe(true);
    expect(upload.expires_in).toBe(300);

    const downloadUrl = await createPresignedEvidenceDownload(upload.storage_path, 120, {
      config: MOCK_CONFIG,
    });
    expect(downloadUrl).toContain("X-Amz-Signature=");

    await expect(
      createPresignedEvidenceUpload(
        {
          userId,
          taskId,
          fileName: "malware.exe",
          mimeType: "application/x-msdownload",
          fileSizeBytes: 512,
        },
        { config: MOCK_CONFIG }
      )
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    await expect(
      createPresignedEvidenceUpload(
        {
          userId,
          taskId,
          fileName: "huge.zip",
          mimeType: "application/zip",
          fileSizeBytes: MAX_EVIDENCE_FILE_BYTES + 1,
        },
        { config: MOCK_CONFIG }
      )
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});
