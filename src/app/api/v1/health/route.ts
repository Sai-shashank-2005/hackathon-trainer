import { HeadBucketCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { getDbPool, checkDbHealth } from "@/lib/db";
import { createS3Client, getStorageConfig } from "@/lib/storage";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function storageHealth() {
  if (!process.env.S3_ENDPOINT || !process.env.S3_ACCESS_KEY || !process.env.S3_SECRET_KEY)
    return "unconfigured";
  const config = getStorageConfig();
  const client = createS3Client({ ...config, publicEndpoint: undefined });
  try {
    await Promise.all(
      [config.evidenceBucket, config.assetsBucket].map((Bucket) =>
        client.send(new HeadBucketCommand({ Bucket }), { abortSignal: AbortSignal.timeout(2000) })
      )
    );
    return "connected";
  } catch {
    return "degraded";
  } finally {
    client.destroy();
  }
}
export async function GET() {
  try {
    const [database, storage, heartbeat] = await Promise.all([
      checkDbHealth(),
      storageHealth(),
      getDbPool().query<{ service: string; healthy: boolean }>(
        "SELECT * FROM public.service_readiness()"
      ),
    ]);
    const workers = Object.fromEntries(
      ["maintenance", "notifications"].map((service) => [
        service,
        heartbeat.rows.some((row) => row.service === service && row.healthy) ? "up" : "down",
      ])
    );
    const ready =
      database &&
      (process.env.HEALTH_REQUIRE_STORAGE !== "true" || storage === "connected") &&
      (process.env.HEALTH_REQUIRE_WORKERS !== "true" ||
        Object.values(workers).every((value) => value === "up"));
    return NextResponse.json(
      {
        data: {
          status: ready ? "ok" : "degraded",
          database: database ? "connected" : "down",
          storage,
          workers,
        },
      },
      { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Service unavailable." } },
      { status: 503 }
    );
  }
}
