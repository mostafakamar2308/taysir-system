import path from "node:path";
import dotenv from "dotenv";

let loaded = false;

function getDatabaseName(connectionString: string): string {
  const url = new URL(connectionString);
  const name = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!name) throw new Error("Database URL is missing a database name");
  return name;
}

export function assertSafeTestDatabase(connectionString: string): string {
  const name = getDatabaseName(connectionString);
  if (name === "postgres" || !(name.endsWith("_test") || name === "taysir_ci")) {
    throw new Error(
      `Refusing to run tests against unsafe database "${name}". Use a dedicated "*_test" database or "taysir_ci".`
    );
  }
  return name;
}

export function loadTestEnv(): string {
  if (!loaded) {
    dotenv.config({
      path: path.resolve(process.cwd(), ".env.test"),
      quiet: true,
    });
    dotenv.config({
      path: path.resolve(process.cwd(), ".env"),
      quiet: true,
    });
    loaded = true;
  }

  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) {
    throw new Error(
      "TEST_DATABASE_URL is not set. Configure it in .env.test or the test environment."
    );
  }

  assertSafeTestDatabase(testUrl);
  process.env.DATABASE_URL = testUrl;
  return testUrl;
}
