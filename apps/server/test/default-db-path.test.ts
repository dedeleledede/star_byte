import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";

test("local server opens the database in data by default", async () => {
  const previousDirectory = process.cwd();
  const previousDbPath = process.env.DB_PATH;
  const directory = mkdtempSync(join(tmpdir(), "starbyte-default-db-"));
  try {
    delete process.env.DB_PATH;
    process.chdir(directory);
    const app = await buildApp();
    try {
      assert.equal(existsSync(join(directory, "data", "starbyte.db")), true);
      assert.equal(existsSync(join(directory, "starbyte.db")), false);
    } finally {
      await app.close();
    }
  } finally {
    process.chdir(previousDirectory);
    if (previousDbPath === undefined) delete process.env.DB_PATH;
    else process.env.DB_PATH = previousDbPath;
    rmSync(directory, { recursive: true, force: true });
  }
});
