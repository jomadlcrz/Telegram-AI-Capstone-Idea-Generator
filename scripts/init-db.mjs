#!/usr/bin/env node
/**
 * Initializes the Turso (libSQL / SQLite) database schema from db/schema.sql.
 *
 * Usage:
 *   npm run db:init
 *
 * Required env vars (loaded automatically from .env.local or .env):
 *   TURSO_DATABASE_URL
 *   TURSO_AUTH_TOKEN (optional for local file: URLs)
 */

import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";

function loadEnvFile(filename) {
  const fullPath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const content = fs.readFileSync(fullPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url) {
  console.error("Error: TURSO_DATABASE_URL is not set in .env.local or environment.");
  process.exit(1);
}

const schemaPath = path.resolve(process.cwd(), "db", "schema.sql");
const sql = fs.readFileSync(schemaPath, "utf8");

const statements = sql
  .split(";")
  .map((stmt) => stmt.trim())
  .filter(Boolean);

const client = createClient({
  url,
  authToken: authToken || undefined,
});

try {
  for (const stmt of statements) {
    await client.execute(stmt);
  }

  const tables = await client.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  );
  console.log(
    "Turso schema initialized successfully. Tables:",
    tables.rows.map((r) => r.name).join(", ")
  );
} catch (error) {
  console.error("Failed to initialize Turso schema:", error);
  process.exit(1);
} finally {
  client.close();
}
