import { readFile } from "node:fs/promises";
import path from "node:path";
import { seedCurriculum } from "./seed-curriculum.mjs";
import { Client } from "pg";

async function main() {
  const connectionString = process.env.MIGRATOR_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("MIGRATOR_DATABASE_URL or DATABASE_URL is required to run seed.");
  }

  const seedPath = path.resolve(process.cwd(), "db/seed.sql");
  const sql = await readFile(seedPath, "utf8");

  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query(sql);
    await client.query("BEGIN");
    try {
      await seedCurriculum(client);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
    console.info("DEVQUEST seed completed cleanly.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
