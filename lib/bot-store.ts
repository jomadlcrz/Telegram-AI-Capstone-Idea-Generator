import { getDbClient } from "./db.ts";

const AI_COOLDOWN_MS = 15_000;
const DEFAULT_DAILY_AI_LIMIT = 25;
const UPDATE_DEDUP_TTL_MS = 5 * 60_000;
const PENDING_INPUT_TTL_MS = 10 * 60_000;
const MAX_RECENT_TITLES_PER_USER = 25;
const USER_RECENT_TITLES_LIMIT = 15;
const GLOBAL_RECENT_TITLES_LIMIT = 10;
const MAX_SAVED_IDEAS_PER_USER = 20;
const UNSAVED_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

export type SaveIdeaStatus =
  | "saved"
  | "already_saved"
  | "limit_reached"
  | "not_found";

export type QuotaResult =
  | { allowed: true }
  | {
      allowed: false;
      reason: "cooldown" | "daily_limit";
      retryAfterSeconds?: number;
      dailyLimit?: number;
    };

export interface SavedIdeaSummary {
  id: number;
  title: string;
  createdAt: number;
}

export interface SavedIdeaRecord extends SavedIdeaSummary {
  bodyText: string;
  industry: string;
  projectType: string;
  techStack: string;
}

function getDailyAiLimit(): number {
  const raw = Number(process.env.DAILY_AI_LIMIT);
  if (Number.isInteger(raw) && raw > 0 && raw <= 1000) {
    return raw;
  }
  return DEFAULT_DAILY_AI_LIMIT;
}

function getUtcDateString(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// In-memory fallback state (used when TURSO_DATABASE_URL is not configured)
// ---------------------------------------------------------------------------
interface MemUser {
  lastGenerationAt: number | null;
  dailyCount: number;
  dailyResetDate: string;
}

interface MemPending {
  kind: "custom_tech" | "refine";
  indIdx?: number;
  typeIdx?: number;
  ideaText?: string;
  createdAt: number;
}

interface MemIdea {
  id: number;
  userId: number;
  action: string;
  industry: string;
  projectType: string;
  techStack: string;
  title: string;
  bodyText: string;
  isSaved: boolean;
  createdAt: number;
}

const memUsers = new Map<number, MemUser>();
const memProcessedUpdates = new Map<number, number>();
const memPendingInputs = new Map<number, MemPending>();
const memIdeas: MemIdea[] = [];
let memIdeaSeq = 1;

export function resetInMemoryStoreForTests(): void {
  memUsers.clear();
  memProcessedUpdates.clear();
  memPendingInputs.clear();
  memIdeas.length = 0;
  memIdeaSeq = 1;
}

async function ensureUserRow(userId: number, now: number): Promise<void> {
  const db = getDbClient();
  if (!db) return;
  const today = getUtcDateString(now);
  await db.execute({
    sql: `INSERT OR IGNORE INTO telegram_users
          (user_id, last_generation_at, daily_count, daily_reset_date, created_at, updated_at)
          VALUES (?, NULL, 0, ?, ?, ?)`,
    args: [userId, today, now, now],
  });
}

// ---------------------------------------------------------------------------
// 1. Webhook Update Deduplication
// ---------------------------------------------------------------------------
export async function checkAndMarkDuplicateUpdate(
  updateId?: number
): Promise<boolean> {
  if (typeof updateId !== "number") return false;
  const now = Date.now();
  const db = getDbClient();

  if (db) {
    try {
      const result = await db.execute({
        sql: `INSERT OR IGNORE INTO processed_updates (update_id, created_at) VALUES (?, ?)`,
        args: [updateId, now],
      });

      // Periodically prune old dedup entries (~5% of requests)
      if (Math.random() < 0.05) {
        void db.execute({
          sql: `DELETE FROM processed_updates WHERE created_at < ?`,
          args: [now - UPDATE_DEDUP_TTL_MS * 2],
        });
      }

      return result.rowsAffected === 0;
    } catch (error) {
      console.error("Turso checkAndMarkDuplicateUpdate error:", error);
    }
  }

  const seenAt = memProcessedUpdates.get(updateId);
  if (seenAt !== undefined && now - seenAt < UPDATE_DEDUP_TTL_MS) {
    return true;
  }
  memProcessedUpdates.set(updateId, now);
  if (memProcessedUpdates.size > 2000) {
    for (const [id, ts] of memProcessedUpdates) {
      if (now - ts >= UPDATE_DEDUP_TTL_MS) {
        memProcessedUpdates.delete(id);
      }
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// 2. Global Cooldown + Daily Per-User Quota (with refund on failure)
// ---------------------------------------------------------------------------
export async function checkAndReserveQuota(
  userId: number
): Promise<QuotaResult> {
  const now = Date.now();
  const today = getUtcDateString(now);
  const dailyLimit = getDailyAiLimit();
  const db = getDbClient();

  if (db) {
    try {
      await ensureUserRow(userId, now);

      // Atomic single-statement reservation prevents double-tap race conditions
      const reserve = await db.execute({
        sql: `UPDATE telegram_users
              SET last_generation_at = ?,
                  daily_count = CASE WHEN daily_reset_date = ? THEN daily_count + 1 ELSE 1 END,
                  daily_reset_date = ?,
                  updated_at = ?
              WHERE user_id = ?
                AND (last_generation_at IS NULL OR (? - last_generation_at) >= ?)
                AND (CASE WHEN daily_reset_date = ? THEN daily_count ELSE 0 END) < ?`,
        args: [
          now,
          today,
          today,
          now,
          userId,
          now,
          AI_COOLDOWN_MS,
          today,
          dailyLimit,
        ],
      });

      if (reserve.rowsAffected > 0) {
        return { allowed: true };
      }

      // Reservation denied: inspect exact reason to inform the user
      const res = await db.execute({
        sql: `SELECT last_generation_at, daily_count, daily_reset_date
              FROM telegram_users WHERE user_id = ?`,
        args: [userId],
      });

      const row = res.rows[0];
      const lastGen =
        row?.last_generation_at !== null && row?.last_generation_at !== undefined
          ? Number(row.last_generation_at)
          : null;
      const resetDate = String(row?.daily_reset_date ?? today);
      const currentDailyCount =
        resetDate === today ? Number(row?.daily_count ?? 0) : 0;

      if (lastGen !== null) {
        const elapsed = now - lastGen;
        if (elapsed < AI_COOLDOWN_MS) {
          return {
            allowed: false,
            reason: "cooldown",
            retryAfterSeconds: Math.ceil((AI_COOLDOWN_MS - elapsed) / 1000),
          };
        }
      }

      if (currentDailyCount >= dailyLimit) {
        return {
          allowed: false,
          reason: "daily_limit",
          dailyLimit,
        };
      }

      return {
        allowed: false,
        reason: "cooldown",
        retryAfterSeconds: Math.ceil(AI_COOLDOWN_MS / 1000),
      };
    } catch (error) {
      console.error("Turso checkAndReserveQuota error:", error);
    }
  }

  const existing = memUsers.get(userId);
  const currentDailyCount =
    existing && existing.dailyResetDate === today ? existing.dailyCount : 0;

  if (existing?.lastGenerationAt !== null && existing?.lastGenerationAt !== undefined) {
    const elapsed = now - existing.lastGenerationAt;
    if (elapsed < AI_COOLDOWN_MS) {
      return {
        allowed: false,
        reason: "cooldown",
        retryAfterSeconds: Math.ceil((AI_COOLDOWN_MS - elapsed) / 1000),
      };
    }
  }

  if (currentDailyCount >= dailyLimit) {
    return {
      allowed: false,
      reason: "daily_limit",
      dailyLimit,
    };
  }

  memUsers.set(userId, {
    lastGenerationAt: now,
    dailyCount: currentDailyCount + 1,
    dailyResetDate: today,
  });

  if (memUsers.size > 1000) {
    for (const [uid, u] of memUsers) {
      if (u.dailyResetDate !== today && (!u.lastGenerationAt || now - u.lastGenerationAt >= AI_COOLDOWN_MS)) {
        memUsers.delete(uid);
      }
    }
  }

  return { allowed: true };
}

export async function refundQuota(userId: number): Promise<void> {
  const now = Date.now();
  const db = getDbClient();

  if (db) {
    try {
      await db.execute({
        sql: `UPDATE telegram_users
              SET last_generation_at = NULL,
                  daily_count = CASE WHEN daily_count > 0 THEN daily_count - 1 ELSE 0 END,
                  updated_at = ?
              WHERE user_id = ?`,
        args: [now, userId],
      });
      return;
    } catch (error) {
      console.error("Turso refundQuota error:", error);
    }
  }

  const existing = memUsers.get(userId);
  if (existing) {
    existing.lastGenerationAt = null;
    existing.dailyCount = Math.max(0, existing.dailyCount - 1);
  }
}

// ---------------------------------------------------------------------------
// 3. Persistent Multi-Step Pending Inputs (Custom Tech & Refine Idea)
// ---------------------------------------------------------------------------
export async function setPendingCustomTech(
  userId: number,
  indIdx: number,
  typeIdx: number
): Promise<void> {
  const now = Date.now();
  const db = getDbClient();

  if (db) {
    try {
      await ensureUserRow(userId, now);
      await db.execute({
        sql: `INSERT INTO pending_inputs (user_id, kind, ind_idx, type_idx, idea_text, created_at)
              VALUES (?, 'custom_tech', ?, ?, NULL, ?)
              ON CONFLICT(user_id) DO UPDATE SET
                kind = 'custom_tech',
                ind_idx = excluded.ind_idx,
                type_idx = excluded.type_idx,
                idea_text = NULL,
                created_at = excluded.created_at`,
        args: [userId, indIdx, typeIdx, now],
      });
      return;
    } catch (error) {
      console.error("Turso setPendingCustomTech error:", error);
    }
  }

  memPendingInputs.set(userId, {
    kind: "custom_tech",
    indIdx,
    typeIdx,
    createdAt: now,
  });
}

export async function getPendingCustomTech(
  userId: number
): Promise<{ indIdx: number; typeIdx: number } | undefined> {
  const now = Date.now();
  const db = getDbClient();

  if (db) {
    try {
      const res = await db.execute({
        sql: `SELECT ind_idx, type_idx, created_at FROM pending_inputs
              WHERE user_id = ? AND kind = 'custom_tech'`,
        args: [userId],
      });
      const row = res.rows[0];
      if (!row) return undefined;
      if (now - Number(row.created_at) >= PENDING_INPUT_TTL_MS) {
        await clearPendingInputs(userId);
        return undefined;
      }
      return {
        indIdx: Number(row.ind_idx ?? 0),
        typeIdx: Number(row.type_idx ?? 0),
      };
    } catch (error) {
      console.error("Turso getPendingCustomTech error:", error);
    }
  }

  const entry = memPendingInputs.get(userId);
  if (!entry || entry.kind !== "custom_tech") return undefined;
  if (now - entry.createdAt >= PENDING_INPUT_TTL_MS) {
    memPendingInputs.delete(userId);
    return undefined;
  }
  return { indIdx: entry.indIdx ?? 0, typeIdx: entry.typeIdx ?? 0 };
}

export async function setPendingRefinement(
  userId: number,
  ideaText: string
): Promise<void> {
  const now = Date.now();
  const safeText = ideaText.slice(0, 3500);
  const db = getDbClient();

  if (db) {
    try {
      await ensureUserRow(userId, now);
      await db.execute({
        sql: `INSERT INTO pending_inputs (user_id, kind, ind_idx, type_idx, idea_text, created_at)
              VALUES (?, 'refine', NULL, NULL, ?, ?)
              ON CONFLICT(user_id) DO UPDATE SET
                kind = 'refine',
                ind_idx = NULL,
                type_idx = NULL,
                idea_text = excluded.idea_text,
                created_at = excluded.created_at`,
        args: [userId, safeText, now],
      });
      return;
    } catch (error) {
      console.error("Turso setPendingRefinement error:", error);
    }
  }

  memPendingInputs.set(userId, {
    kind: "refine",
    ideaText: safeText,
    createdAt: now,
  });
}

export async function getPendingRefinement(
  userId: number
): Promise<string | undefined> {
  const now = Date.now();
  const db = getDbClient();

  if (db) {
    try {
      const res = await db.execute({
        sql: `SELECT idea_text, created_at FROM pending_inputs
              WHERE user_id = ? AND kind = 'refine'`,
        args: [userId],
      });
      const row = res.rows[0];
      if (!row || !row.idea_text) return undefined;
      if (now - Number(row.created_at) >= PENDING_INPUT_TTL_MS) {
        await clearPendingInputs(userId);
        return undefined;
      }
      return String(row.idea_text);
    } catch (error) {
      console.error("Turso getPendingRefinement error:", error);
    }
  }

  const entry = memPendingInputs.get(userId);
  if (!entry || entry.kind !== "refine" || !entry.ideaText) return undefined;
  if (now - entry.createdAt >= PENDING_INPUT_TTL_MS) {
    memPendingInputs.delete(userId);
    return undefined;
  }
  return entry.ideaText;
}

export async function clearPendingInputs(userId: number): Promise<boolean> {
  const db = getDbClient();
  if (db) {
    try {
      const res = await db.execute({
        sql: `DELETE FROM pending_inputs WHERE user_id = ?`,
        args: [userId],
      });
      return res.rowsAffected > 0;
    } catch (error) {
      console.error("Turso clearPendingInputs error:", error);
    }
  }

  return memPendingInputs.delete(userId);
}

// ---------------------------------------------------------------------------
// 4. Generated Ideas History (Anti-Repetition + /saved Bookmarks)
// ---------------------------------------------------------------------------
export async function recordGeneratedIdea(params: {
  userId: number;
  action: string;
  industry: string;
  projectType: string;
  techStack: string;
  title: string;
  bodyText: string;
}): Promise<number> {
  const now = Date.now();
  const db = getDbClient();

  if (db) {
    try {
      await ensureUserRow(params.userId, now);
      const res = await db.execute({
        sql: `INSERT INTO generated_ideas
              (user_id, action, industry, project_type, tech_stack, title, body_text, is_saved, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        args: [
          params.userId,
          params.action,
          params.industry,
          params.projectType,
          params.techStack,
          params.title.trim().slice(0, 120),
          params.bodyText.slice(0, 4000),
          now,
        ],
      });

      // Periodically prune old unsaved ideas (>90 days) to keep DB lean
      if (Math.random() < 0.02) {
        void db.execute({
          sql: `DELETE FROM generated_ideas WHERE is_saved = 0 AND created_at < ?`,
          args: [now - UNSAVED_RETENTION_MS],
        });
      }

      return Number(res.lastInsertRowid ?? 0);
    } catch (error) {
      console.error("Turso recordGeneratedIdea error:", error);
    }
  }

  const id = memIdeaSeq++;
  memIdeas.push({
    id,
    userId: params.userId,
    action: params.action,
    industry: params.industry,
    projectType: params.projectType,
    techStack: params.techStack,
    title: params.title.trim().slice(0, 120),
    bodyText: params.bodyText.slice(0, 4000),
    isSaved: false,
    createdAt: now,
  });

  if (memIdeas.length > 500) {
    const idx = memIdeas.findIndex((item) => !item.isSaved);
    if (idx !== -1) memIdeas.splice(idx, 1);
  }

  return id;
}

export async function getExcludedTitles(
  userId: number,
  extraTitle?: string | null
): Promise<string[]> {
  const combined = new Set<string>();
  const db = getDbClient();

  if (db) {
    try {
      const [userRes, globalRes] = await Promise.all([
        db.execute({
          sql: `SELECT title FROM generated_ideas
                WHERE user_id = ?
                ORDER BY created_at DESC
                LIMIT ?`,
          args: [userId, USER_RECENT_TITLES_LIMIT],
        }),
        db.execute({
          sql: `SELECT title FROM generated_ideas
                WHERE user_id != ?
                ORDER BY created_at DESC
                LIMIT ?`,
          args: [userId, GLOBAL_RECENT_TITLES_LIMIT],
        }),
      ]);

      for (const row of userRes.rows) {
        const title = String(row.title ?? "").trim();
        if (title) combined.add(title);
      }
      for (const row of globalRes.rows) {
        const title = String(row.title ?? "").trim();
        if (title) combined.add(title);
      }
    } catch (error) {
      console.error("Turso getExcludedTitles error:", error);
    }
  } else {
    const userRecent = memIdeas
      .filter((item) => item.userId === userId)
      .slice(-USER_RECENT_TITLES_LIMIT)
      .reverse();
    const globalRecent = memIdeas
      .filter((item) => item.userId !== userId)
      .slice(-GLOBAL_RECENT_TITLES_LIMIT)
      .reverse();
    for (const item of [...userRecent, ...globalRecent]) {
      if (item.title) combined.add(item.title);
    }
  }

  if (extraTitle?.trim()) {
    combined.add(extraTitle.trim());
  }

  return [...combined].slice(0, MAX_RECENT_TITLES_PER_USER);
}

export async function getRecentIndustries(
  userId: number,
  limit = 5
): Promise<string[]> {
  const db = getDbClient();

  if (db) {
    try {
      const res = await db.execute({
        sql: `SELECT industry FROM generated_ideas
              WHERE user_id = ? AND industry NOT IN ('Random', 'Refined')
              ORDER BY created_at DESC
              LIMIT ?`,
        args: [userId, limit],
      });
      return res.rows.map((r) => String(r.industry ?? "")).filter(Boolean);
    } catch (error) {
      console.error("Turso getRecentIndustries error:", error);
    }
  }

  return memIdeas
    .filter(
      (item) =>
        item.userId === userId &&
        item.industry !== "Random" &&
        item.industry !== "Refined"
    )
    .slice(-limit)
    .reverse()
    .map((item) => item.industry);
}

export async function saveIdea(
  userId: number,
  ideaId: number
): Promise<{ status: SaveIdeaStatus; title?: string }> {
  const db = getDbClient();

  if (db) {
    try {
      const rowRes = await db.execute({
        sql: `SELECT title, is_saved FROM generated_ideas WHERE id = ? AND user_id = ?`,
        args: [ideaId, userId],
      });
      const row = rowRes.rows[0];
      if (!row) return { status: "not_found" };

      const title = row.title ? String(row.title) : undefined;
      if (Number(row.is_saved) === 1) {
        return { status: "already_saved", title };
      }

      const countRes = await db.execute({
        sql: `SELECT COUNT(*) AS cnt FROM generated_ideas WHERE user_id = ? AND is_saved = 1`,
        args: [userId],
      });
      if (Number(countRes.rows[0]?.cnt ?? 0) >= MAX_SAVED_IDEAS_PER_USER) {
        return { status: "limit_reached", title };
      }

      await db.execute({
        sql: `UPDATE generated_ideas
              SET is_saved = 1
              WHERE id = ? AND user_id = ?`,
        args: [ideaId, userId],
      });
      return { status: "saved", title };
    } catch (error) {
      console.error("Turso saveIdea error:", error);
    }
  }

  const found = memIdeas.find(
    (item) => item.id === ideaId && item.userId === userId
  );
  if (!found) return { status: "not_found" };
  if (found.isSaved) return { status: "already_saved", title: found.title };

  const savedCount = memIdeas.filter(
    (item) => item.userId === userId && item.isSaved
  ).length;
  if (savedCount >= MAX_SAVED_IDEAS_PER_USER) {
    return { status: "limit_reached", title: found.title };
  }

  found.isSaved = true;
  return { status: "saved", title: found.title };
}

export async function saveIdeaFromMessage(
  userId: number,
  title: string,
  bodyText: string
): Promise<{ status: SaveIdeaStatus; ideaId: number }> {
  const cleanTitle = title.trim().slice(0, 120);
  const db = getDbClient();

  if (db) {
    try {
      const dupRes = await db.execute({
        sql: `SELECT id FROM generated_ideas
              WHERE user_id = ? AND is_saved = 1 AND LOWER(title) = LOWER(?)
              LIMIT 1`,
        args: [userId, cleanTitle],
      });
      if (dupRes.rows[0]) {
        return {
          status: "already_saved",
          ideaId: Number(dupRes.rows[0].id),
        };
      }

      const countRes = await db.execute({
        sql: `SELECT COUNT(*) AS cnt FROM generated_ideas WHERE user_id = ? AND is_saved = 1`,
        args: [userId],
      });
      if (Number(countRes.rows[0]?.cnt ?? 0) >= MAX_SAVED_IDEAS_PER_USER) {
        return { status: "limit_reached", ideaId: 0 };
      }
    } catch (error) {
      console.error("Turso saveIdeaFromMessage precheck error:", error);
    }
  } else {
    const dup = memIdeas.find(
      (item) =>
        item.userId === userId &&
        item.isSaved &&
        item.title.toLowerCase() === cleanTitle.toLowerCase()
    );
    if (dup) return { status: "already_saved", ideaId: dup.id };

    const savedCount = memIdeas.filter(
      (item) => item.userId === userId && item.isSaved
    ).length;
    if (savedCount >= MAX_SAVED_IDEAS_PER_USER) {
      return { status: "limit_reached", ideaId: 0 };
    }
  }

  const id = await recordGeneratedIdea({
    userId,
    action: "saved_from_message",
    industry: "Random",
    projectType: "Random",
    techStack: "Random",
    title: cleanTitle,
    bodyText,
  });
  if (id > 0) {
    const res = await saveIdea(userId, id);
    return { status: res.status, ideaId: id };
  }
  return { status: "not_found", ideaId: 0 };
}

export async function listSavedIdeas(
  userId: number,
  limit = 10
): Promise<SavedIdeaSummary[]> {
  const db = getDbClient();

  if (db) {
    try {
      const res = await db.execute({
        sql: `SELECT id, title, created_at FROM generated_ideas
              WHERE user_id = ? AND is_saved = 1
              ORDER BY created_at DESC
              LIMIT ?`,
        args: [userId, limit],
      });
      return res.rows.map((row) => ({
        id: Number(row.id),
        title: String(row.title),
        createdAt: Number(row.created_at),
      }));
    } catch (error) {
      console.error("Turso listSavedIdeas error:", error);
    }
  }

  return memIdeas
    .filter((item) => item.userId === userId && item.isSaved)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit)
    .map((item) => ({
      id: item.id,
      title: item.title,
      createdAt: item.createdAt,
    }));
}

export async function getSavedIdea(
  userId: number,
  ideaId: number
): Promise<SavedIdeaRecord | null> {
  const db = getDbClient();

  if (db) {
    try {
      const res = await db.execute({
        sql: `SELECT id, title, body_text, industry, project_type, tech_stack, created_at
              FROM generated_ideas
              WHERE id = ? AND user_id = ? AND is_saved = 1`,
        args: [ideaId, userId],
      });
      const row = res.rows[0];
      if (!row) return null;
      return {
        id: Number(row.id),
        title: String(row.title),
        bodyText: String(row.body_text),
        industry: String(row.industry),
        projectType: String(row.project_type),
        techStack: String(row.tech_stack),
        createdAt: Number(row.created_at),
      };
    } catch (error) {
      console.error("Turso getSavedIdea error:", error);
    }
  }

  const found = memIdeas.find(
    (item) => item.id === ideaId && item.userId === userId && item.isSaved
  );
  if (!found) return null;
  return {
    id: found.id,
    title: found.title,
    bodyText: found.bodyText,
    industry: found.industry,
    projectType: found.projectType,
    techStack: found.techStack,
    createdAt: found.createdAt,
  };
}

export async function deleteSavedIdea(
  userId: number,
  ideaId: number
): Promise<boolean> {
  const db = getDbClient();

  if (db) {
    try {
      const res = await db.execute({
        sql: `UPDATE generated_ideas
              SET is_saved = 0
              WHERE id = ? AND user_id = ? AND is_saved = 1`,
        args: [ideaId, userId],
      });
      return res.rowsAffected > 0;
    } catch (error) {
      console.error("Turso deleteSavedIdea error:", error);
    }
  }

  const found = memIdeas.find(
    (item) => item.id === ideaId && item.userId === userId && item.isSaved
  );
  if (!found) return false;
  found.isSaved = false;
  return true;
}
