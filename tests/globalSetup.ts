import { execFileSync } from "node:child_process";
import path from "node:path";
import { Client } from "pg";
import { assertSafeTestDatabase, loadTestEnv } from "./helpers/testEnv";

const MIGRATIONS_TABLE = "_prisma_migrations";

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function getMaintenanceUrl(connectionString: string): string {
  const url = new URL(connectionString);
  url.pathname = "/postgres";
  url.search = "";
  url.hash = "";
  return url.toString();
}

async function ensureDatabase(testUrl: string): Promise<void> {
  const databaseName = assertSafeTestDatabase(testUrl);
  const client = new Client({ connectionString: getMaintenanceUrl(testUrl) });
  await client.connect();
  try {
    const existing = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [databaseName]
    );
    if (existing.rowCount === 0) {
      await client.query(
        `CREATE DATABASE ${quoteIdentifier(databaseName)}`
      );
    }
  } finally {
    await client.end();
  }
}

async function resetPublicSchema(testUrl: string): Promise<void> {
  const client = new Client({ connectionString: testUrl });
  await client.connect();
  try {
    await client.query("DROP SCHEMA IF EXISTS public CASCADE");
    await client.query("CREATE SCHEMA public");
  } finally {
    await client.end();
  }
}

function runMigrations(testUrl: string): void {
  const prismaBin = path.join(
    process.cwd(),
    "node_modules",
    ".bin",
    process.platform === "win32" ? "prisma.cmd" : "prisma"
  );
  execFileSync(prismaBin, ["migrate", "deploy"], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: "inherit",
  });
}

async function truncateAllTables(client: Client): Promise<void> {
  const tables = await client.query<{ tablename: string }>(
    `SELECT tablename
       FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename <> $1`,
    [MIGRATIONS_TABLE]
  );
  if (tables.rowCount === 0) return;

  const target = tables.rows
    .map(({ tablename }) => `"public".${quoteIdentifier(tablename)}`)
    .join(", ");
  await client.query(`TRUNCATE TABLE ${target} RESTART IDENTITY CASCADE`);
}

async function connectAndTruncate(testUrl: string): Promise<void> {
  const client = new Client({ connectionString: testUrl });
  await client.connect();
  try {
    await truncateAllTables(client);
  } finally {
    await client.end();
  }
}

export default async function setup() {
  const testUrl = loadTestEnv();
  await ensureDatabase(testUrl);
  await resetPublicSchema(testUrl);
  runMigrations(testUrl);
  await connectAndTruncate(testUrl);

  return async () => {
    await connectAndTruncate(testUrl);
  };
}
