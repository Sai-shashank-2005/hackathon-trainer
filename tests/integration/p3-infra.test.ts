// @vitest-environment node
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getHealthHandler } from "@/app/api/v1/health/route";
import { GET as getStreamHandler } from "@/app/api/v1/notifications/stream/route";
import { closeDbPool } from "@/lib/db";
import {
  NOTIFICATION_PG_CHANNEL,
  closeNotificationListener,
  subscribeUserNotifications,
  type NotificationPushEvent,
} from "@/lib/realtime";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const REQUIRE_DB_TESTS = process.env.REQUIRE_DB_TESTS === "true";

if (REQUIRE_DB_TESTS && !TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL is required when REQUIRE_DB_TESTS=true.");
}

const describeIfDb = TEST_DATABASE_URL ? describe : describe.skip;

describeIfDb("P3 Supporting Infrastructure (Health & PG LISTEN/NOTIFY SSE)", () => {
  let appPool: Pool;
  const prevDbUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DATABASE_URL;
    await closeDbPool();
    appPool = new Pool({ connectionString: TEST_DATABASE_URL, max: 3 });
  });

  afterAll(async () => {
    await closeNotificationListener();
    await closeDbPool();
    await appPool?.end();
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
  });

  it("returns healthy status on GET /api/v1/health", async () => {
    const res = await getHealthHandler();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data).toMatchObject({
      status: "ok",
      database: "connected",
      workers: { maintenance: expect.any(String), notifications: expect.any(String) },
    });
  });

  it("rejects unauthenticated SSE stream connections", async () => {
    const prevAuthUrl = process.env.AUTH_DATABASE_URL;
    const prevSecret = process.env.AUTH_SECRET;
    process.env.AUTH_DATABASE_URL =
      process.env.TEST_AUTH_DATABASE_URL ??
      "postgres://auth_service:devquest_auth_local@127.0.0.1:5433/devquest_test";
    process.env.AUTH_SECRET = "devquest-p3-integration-test-secret-key-min-32-chars";

    try {
      const res = await getStreamHandler(
        new Request("http://localhost:3000/api/v1/notifications/stream")
      );
      expect(res.status).toBe(401);
    } finally {
      if (prevAuthUrl === undefined) delete process.env.AUTH_DATABASE_URL;
      else process.env.AUTH_DATABASE_URL = prevAuthUrl;
      if (prevSecret === undefined) delete process.env.AUTH_SECRET;
      else process.env.AUTH_SECRET = prevSecret;
    }
  });

  it("delivers PostgreSQL LISTEN/NOTIFY events strictly to the target user subscriber", async () => {
    const userA = randomUUID();
    const userB = randomUUID();
    const receivedA: NotificationPushEvent[] = [];
    const receivedB: NotificationPushEvent[] = [];

    const unsubA = await subscribeUserNotifications(
      userA,
      (ev) => receivedA.push(ev),
      TEST_DATABASE_URL
    );
    const unsubB = await subscribeUserNotifications(
      userB,
      (ev) => receivedB.push(ev),
      TEST_DATABASE_URL
    );

    try {
      const payload = JSON.stringify({
        user_id: userA,
        notification_id: randomUUID(),
        event_type: "submission_approved",
        title: "Task approved!",
        created_at: new Date().toISOString(),
      });

      await appPool.query(`SELECT pg_notify($1, $2)`, [NOTIFICATION_PG_CHANNEL, payload]);

      await new Promise((resolve) => setTimeout(resolve, 150));

      expect(receivedA).toHaveLength(1);
      expect(receivedA[0]?.event_type).toBe("submission_approved");
      expect(receivedB).toHaveLength(0);
    } finally {
      unsubA();
      unsubB();
    }
  });
});
