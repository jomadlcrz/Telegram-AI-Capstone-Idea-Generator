import { type Client, createClient } from "@libsql/client";

let cachedClient: Client | null = null;
let cachedKey: string | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL?.trim());
}

/**
 * Returns a module-level singleton Turso/libSQL client when TURSO_DATABASE_URL
 * is configured, or null to allow graceful in-memory fallback.
 */
export function getDbClient(): Client | null {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  if (!url) return null;

  const authToken = process.env.TURSO_AUTH_TOKEN?.trim() || undefined;
  const key = `${url}|${authToken ?? ""}`;

  if (!cachedClient || cachedKey !== key) {
    cachedClient = createClient({ url, authToken });
    cachedKey = key;
  }

  return cachedClient;
}

/**
 * Performs a lightweight connectivity check against Turso with a 3s timeout.
 */
export async function pingDatabase(): Promise<boolean> {
  const db = getDbClient();
  if (!db) return false;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      db.execute("SELECT 1"),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("DB ping timeout")), 3_000);
      }),
    ]);
    return true;
  } catch (error) {
    console.error("Turso pingDatabase error:", error);
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
