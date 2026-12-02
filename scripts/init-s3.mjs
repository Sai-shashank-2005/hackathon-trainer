import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketCorsCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const region = process.env.S3_REGION || "us-east-1";
if (!process.env.S3_ACCESS_KEY || !process.env.S3_SECRET_KEY)
  throw new Error("S3 credentials are required.");
const origins = [
  ...new Set(
    (process.env.S3_CORS_ORIGINS || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000")
      .split(",")
      .map((value) => {
        const url = new URL(value.trim());
        if (
          !["http:", "https:"].includes(url.protocol) ||
          url.username ||
          url.password ||
          (process.env.NODE_ENV === "production" && url.protocol !== "https:")
        )
          throw new Error("Invalid S3 CORS origin.");
        return url.origin;
      })
  ),
];
const client = new S3Client({
  endpoint: process.env.S3_ENDPOINT || undefined,
  region,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY,
    secretAccessKey: process.env.S3_SECRET_KEY,
  },
  maxAttempts: 5,
});
try {
  for (const bucket of [
    process.env.S3_BUCKET_EVIDENCE || "submission-evidence",
    process.env.S3_BUCKET_ASSETS || "domain-assets",
  ]) {
    try {
      await client.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch (error) {
      if (error.$metadata?.httpStatusCode !== 404) throw error;
      try {
        await client.send(
          new CreateBucketCommand({
            Bucket: bucket,
            ...(region !== "us-east-1"
              ? { CreateBucketConfiguration: { LocationConstraint: region } }
              : {}),
          })
        );
      } catch (createError) {
        if (createError.name !== "BucketAlreadyOwnedByYou") throw createError;
      }
    }
    await client.send(
      new PutBucketCorsCommand({
        Bucket: bucket,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: origins,
              AllowedMethods: ["GET", "PUT", "HEAD"],
              AllowedHeaders: ["*"],
              ExposeHeaders: ["ETag"],
              MaxAgeSeconds: 3600,
            },
          ],
        },
      })
    );
    console.info(`Bucket ready: ${bucket}`);
  }
} finally {
  client.destroy();
}
