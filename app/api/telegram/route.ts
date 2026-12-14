import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  INDUSTRIES,
  PROJECT_TYPES,
  TECH_STACKS,
  createExportKeyboard,
  createIdeaActionsKeyboard,
  createIndustryKeyboard,
  createProjectTypeKeyboard,
  createTechStackKeyboard,
  getOptionValue,
} from "@/lib/capstone-options";
import {
  buildExportMarkdown,
  expandCapstoneProposal,
  extractTitleFromMessage,
  formatArchitectureHtml,
  formatCapstoneIdeaHtml,
  formatExpandedProposalHtml,
  generateArchitectureAndSchema,
  generateCapstoneIdea,
  refineCapstoneIdea,
  sanitizeCustomTech,
  sanitizeRefinementPrompt,
} from "@/lib/gemini";
import {
  type TelegramCallbackQuery,
  type TelegramMessage,
  type TelegramUpdate,
  answerCallbackQuery,
  editMessage,
  escapeHtml,
  sendChatAction,
  sendDocument,
  sendMessage,
} from "@/lib/telegram";

export const maxDuration = 30;

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

/**
 * Lightweight fallback map for users who type a custom tech stack directly
 * without using Telegram's reply-to prompt. Primary state is stateless via
 * callback_data and force_reply message text so serverless cold starts never lose it.
 */
const CUSTOM_TECH_TTL_MS = 10 * 60_000;
const pendingCustomTech = new Map<
  number,
  { indIdx: number; typeIdx: number; createdAt: number }
>();

const pendingRefinement = new Map<
  number,
  { ideaText: string; createdAt: number }
>();

const MAX_WEBHOOK_BODY_BYTES = 256 * 1024;

function setPendingRefinement(userId: number, ideaText: string): void {
  const now = Date.now();
  pendingRefinement.set(userId, {
    ideaText: ideaText.slice(0, 3500),
    createdAt: now,
  });

  if (pendingRefinement.size > 500) {
    for (const [uid, entry] of pendingRefinement) {
      if (now - entry.createdAt >= CUSTOM_TECH_TTL_MS) {
        pendingRefinement.delete(uid);
      }
    }
  }
}

function getPendingRefinement(userId: number): string | undefined {
  const entry = pendingRefinement.get(userId);
  if (!entry) return undefined;
  if (Date.now() - entry.createdAt >= CUSTOM_TECH_TTL_MS) {
    pendingRefinement.delete(userId);
    return undefined;
  }
  return entry.ideaText;
}

function clearPendingInputs(userId: number): boolean {
  const hadCustom = pendingCustomTech.delete(userId);
  const hadRefine = pendingRefinement.delete(userId);
  return hadCustom || hadRefine;
}

function setPendingCustomTech(
  userId: number,
  indIdx: number,
  typeIdx: number
): void {
  const now = Date.now();
  pendingCustomTech.set(userId, { indIdx, typeIdx, createdAt: now });

  if (pendingCustomTech.size > 500) {
    for (const [uid, entry] of pendingCustomTech) {
      if (now - entry.createdAt >= CUSTOM_TECH_TTL_MS) {
        pendingCustomTech.delete(uid);
      }
    }
  }
}

function getPendingCustomTech(
  userId: number
): { indIdx: number; typeIdx: number } | undefined {
  const entry = pendingCustomTech.get(userId);
  if (!entry) return undefined;
  if (Date.now() - entry.createdAt >= CUSTOM_TECH_TTL_MS) {
    pendingCustomTech.delete(userId);
    return undefined;
  }
  return { indIdx: entry.indIdx, typeIdx: entry.typeIdx };
}

const AI_COOLDOWN_MS = 15_000;
const lastGenerationAt = new Map<number, number>();

const UPDATE_DEDUP_TTL_MS = 5 * 60_000;
const processedUpdates = new Map<number, number>();

const MAX_RECENT_TITLES_PER_USER = 8;
const recentTitlesByUser = new Map<number, string[]>();

const CUSTOM_PROMPT_MARKER = "Custom Tech Stack";
const REFINE_PROMPT_MARKER = "Refine Capstone Idea";
const TYPING_REFRESH_MS = 4_500;

async function withTypingIndicator<T>(
  chatId: number,
  fn: () => Promise<T>
): Promise<T> {
  await sendChatAction(chatId, "typing");
  const timer = setInterval(() => {
    void sendChatAction(chatId, "typing");
  }, TYPING_REFRESH_MS);

  try {
    return await fn();
  } finally {
    clearInterval(timer);
  }
}

function isSecretValid(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function isDuplicateUpdate(updateId?: number): boolean {
  if (typeof updateId !== "number") return false;
  const now = Date.now();
  const seenAt = processedUpdates.get(updateId);
  if (seenAt !== undefined && now - seenAt < UPDATE_DEDUP_TTL_MS) {
    return true;
  }

  processedUpdates.set(updateId, now);
  if (processedUpdates.size > 2000) {
    for (const [id, ts] of processedUpdates) {
      if (now - ts >= UPDATE_DEDUP_TTL_MS) {
        processedUpdates.delete(id);
      }
    }
  }
  return false;
}

function getCooldownRemainingSeconds(userId: number): number {
  const now = Date.now();
  const last = lastGenerationAt.get(userId);
  if (last !== undefined) {
    const elapsed = now - last;
    if (elapsed < AI_COOLDOWN_MS) {
      return Math.ceil((AI_COOLDOWN_MS - elapsed) / 1000);
    }
  }
  return 0;
}

function recordGeneration(userId: number): void {
  const now = Date.now();
  lastGenerationAt.set(userId, now);

  if (lastGenerationAt.size > 1000) {
    for (const [uid, ts] of lastGenerationAt) {
      if (now - ts >= AI_COOLDOWN_MS) {
        lastGenerationAt.delete(uid);
      }
    }
  }
}

function clearCooldown(userId: number): void {
  lastGenerationAt.delete(userId);
}

function getExcludedTitles(userId: number, extraTitle?: string | null): string[] {
  const recent = recentTitlesByUser.get(userId) || [];
  const combined = new Set<string>(recent);
  if (extraTitle) combined.add(extraTitle);
  return [...combined].slice(-MAX_RECENT_TITLES_PER_USER);
}

function rememberTitle(userId: number, title: string): void {
  const clean = title.trim();
  if (!clean) return;

  const existing = recentTitlesByUser.get(userId) || [];
  const updated = [...existing.filter((t) => t !== clean), clean].slice(
    -MAX_RECENT_TITLES_PER_USER
  );
  recentTitlesByUser.set(userId, updated);

  if (recentTitlesByUser.size > 500) {
    const oldestKey = recentTitlesByUser.keys().next().value;
    if (oldestKey !== undefined) {
      recentTitlesByUser.delete(oldestKey);
    }
  }
}

function logAiMetric(
  action: string,
  durationMs: number,
  ok: boolean,
  updateId?: number
): void {
  console.info(
    JSON.stringify({
      event: "ai_request",
      updateId: updateId ?? null,
      action,
      durationMs,
      ok,
    })
  );
}

function parseCommand(text: string): string {
  const firstToken = text.trim().split(/\s+/)[0] || "";
  return firstToken.split("@")[0].toLowerCase();
}

function parseCustomPromptContext(
  replyText?: string
): { indIdx: number; typeIdx: number } | null {
  if (!replyText || !replyText.includes(CUSTOM_PROMPT_MARKER)) {
    return null;
  }

  const indMatch = replyText.match(/Industry:\s*(.+)/i);
  const typeMatch = replyText.match(/Project Type:\s*(.+)/i);

  const indVal = indMatch?.[1]?.trim();
  const typeVal = typeMatch?.[1]?.trim();

  const indIdx = Math.max(
    0,
    INDUSTRIES.findIndex((i) => i.value === indVal)
  );
  const typeIdx = Math.max(
    0,
    PROJECT_TYPES.findIndex((p) => p.value === typeVal)
  );

  return { indIdx, typeIdx };
}

function parseRefinePromptContext(replyText?: string): string | null {
  if (!replyText || !replyText.includes(REFINE_PROMPT_MARKER)) {
    return null;
  }

  const markerIdx = replyText.indexOf("Current idea:");
  if (markerIdx === -1) return null;
  const extracted = replyText.slice(markerIdx + "Current idea:".length).trim();
  return extracted || null;
}

async function generateAndSendIdea(
  chatId: number,
  userId: number,
  indIdx: number,
  typeIdx: number,
  techIdx: number,
  options?: {
    customTech?: string;
    previousTitle?: string | null;
    updateId?: number;
    action?: string;
  }
): Promise<void> {
  const industry = getOptionValue(INDUSTRIES, indIdx);
  const projectType = getOptionValue(PROJECT_TYPES, typeIdx);
  const techStack = options?.customTech || getOptionValue(TECH_STACKS, techIdx);
  const excludeTitles = getExcludedTitles(userId, options?.previousTitle);

  const startedAt = Date.now();
  const idea = await withTypingIndicator(chatId, () =>
    generateCapstoneIdea(industry, projectType, techStack, {
      excludeTitles,
    })
  );
  logAiMetric(
    options?.action || "generate_idea",
    Date.now() - startedAt,
    Boolean(idea),
    options?.updateId
  );

  if (!idea) {
    clearCooldown(userId);
    await sendMessage(
      chatId,
      "Could not generate an idea right now. Please try again."
    );
    return;
  }

  rememberTitle(userId, idea.title);

  await sendMessage(
    chatId,
    formatCapstoneIdeaHtml(idea),
    createIdeaActionsKeyboard(indIdx, typeIdx, techIdx, options?.customTech)
  );
}

async function handleCallbackQuery(
  callback: TelegramCallbackQuery,
  updateId?: number
): Promise<void> {
  const data = callback.data || "";
  const message = callback.message;

  if (!message) {
    await answerCallbackQuery(callback.id);
    return;
  }

  const chatId = message.chat.id;
  const messageId = message.message_id;
  const userId = callback.from.id;

  // Back to Industry selection
  if (data === "b:i") {
    clearPendingInputs(userId);
    await answerCallbackQuery(callback.id);
    await editMessage(
      chatId,
      messageId,
      "<b>Capstone Idea Generator</b>\n\nStep 1 of 3: Select an <b>industry</b>.",
      createIndustryKeyboard()
    );
    return;
  }

  // Start Over (send a fresh message so previous ideas stay visible)
  if (data === "s") {
    clearPendingInputs(userId);
    await answerCallbackQuery(callback.id);
    await sendMessage(
      chatId,
      "<b>New capstone idea</b>\n\nStep 1 of 3: Select an <b>industry</b>.",
      createIndustryKeyboard()
    );
    return;
  }

  // Back to Project Type selection: b:p:<indIdx>
  if (data.startsWith("b:p:")) {
    clearPendingInputs(userId);
    const indIdx = Number(data.split(":")[2]);
    const industry = getOptionValue(INDUSTRIES, indIdx);
    await answerCallbackQuery(callback.id);
    await editMessage(
      chatId,
      messageId,
      `<b>Industry:</b> ${escapeHtml(industry)}\n\nStep 2 of 3: Choose a <b>project type</b>.`,
      createProjectTypeKeyboard(indIdx)
    );
    return;
  }

  // Step 1 selected: i:<indIdx>
  if (data.startsWith("i:")) {
    clearPendingInputs(userId);
    const indIdx = Number(data.split(":")[1]);
    const industry = getOptionValue(INDUSTRIES, indIdx);
    await answerCallbackQuery(callback.id);
    await editMessage(
      chatId,
      messageId,
      `<b>Industry:</b> ${escapeHtml(industry)}\n\nStep 2 of 3: Choose a <b>project type</b>.`,
      createProjectTypeKeyboard(indIdx)
    );
    return;
  }

  // Step 2 selected: p:<indIdx>:<typeIdx>
  if (data.startsWith("p:")) {
    clearPendingInputs(userId);
    const [, indRaw, typeRaw] = data.split(":");
    const indIdx = Number(indRaw);
    const typeIdx = Number(typeRaw);
    const industry = getOptionValue(INDUSTRIES, indIdx);
    const projectType = getOptionValue(PROJECT_TYPES, typeIdx);

    await answerCallbackQuery(callback.id);
    await editMessage(
      chatId,
      messageId,
      `<b>Industry:</b> ${escapeHtml(industry)}\n<b>Project Type:</b> ${escapeHtml(projectType)}\n\nStep 3 of 3: Choose a <b>tech stack</b>.`,
      createTechStackKeyboard(indIdx, typeIdx)
    );
    return;
  }

  // Step 3 selected: t:<indIdx>:<typeIdx>:<techIdx>
  if (data.startsWith("t:")) {
    const [, indRaw, typeRaw, techRaw] = data.split(":");
    const indIdx = Number(indRaw);
    const typeIdx = Number(typeRaw);
    const techIdx = Number(techRaw);

    const industry = getOptionValue(INDUSTRIES, indIdx);
    const projectType = getOptionValue(PROJECT_TYPES, typeIdx);
    const techStack = getOptionValue(TECH_STACKS, techIdx);

    if (techStack === "Custom") {
      pendingRefinement.delete(userId);
      setPendingCustomTech(userId, indIdx, typeIdx);
      await answerCallbackQuery(callback.id, "Enter your custom tech stack");

      await editMessage(
        chatId,
        messageId,
        `<b>Industry:</b> ${escapeHtml(industry)}\n<b>Project Type:</b> ${escapeHtml(projectType)}\n<b>Tech Stack:</b> Custom`
      );

      await sendMessage(
        chatId,
        `<b>${CUSTOM_PROMPT_MARKER}</b>\n\n• <b>Industry:</b> ${escapeHtml(industry)}\n• <b>Project Type:</b> ${escapeHtml(projectType)}\n\nReply to this message with your preferred tech stack (for example, <i>Next.js, Supabase, ESP32</i>), or send /cancel.`,
        {
          force_reply: true,
          input_field_placeholder: "e.g., Next.js, Supabase, Python",
          selective: true,
        },
        false
      );
      return;
    }

    const remaining = getCooldownRemainingSeconds(userId);
    if (remaining > 0) {
      await answerCallbackQuery(
        callback.id,
        `Please wait ${remaining}s before generating another request.`,
        true
      );
      return;
    }

    recordGeneration(userId);
    await answerCallbackQuery(callback.id, "Generating your capstone idea...");
    await editMessage(
      chatId,
      messageId,
      `<b>Selections Complete</b>\n\n• <b>Industry:</b> ${escapeHtml(industry)}\n• <b>Project Type:</b> ${escapeHtml(projectType)}\n• <b>Tech Stack:</b> ${escapeHtml(techStack)}\n\nGenerating your capstone idea...`
    );

    await generateAndSendIdea(chatId, userId, indIdx, typeIdx, techIdx, {
      updateId,
      action: "wizard_generate",
    });
    return;
  }

  // Regenerate with preset tech stack: r:<indIdx>:<typeIdx>:<techIdx>
  if (data.startsWith("r:")) {
    const remaining = getCooldownRemainingSeconds(userId);
    if (remaining > 0) {
      await answerCallbackQuery(
        callback.id,
        `Please wait ${remaining}s before generating another idea.`,
        true
      );
      return;
    }

    const [, indRaw, typeRaw, techRaw] = data.split(":");
    const indIdx = Number(indRaw);
    const typeIdx = Number(typeRaw);
    const techIdx = Number(techRaw);
    const previousTitle = extractTitleFromMessage(message.text);

    recordGeneration(userId);
    await answerCallbackQuery(callback.id, "Generating a fresh idea...");
    await generateAndSendIdea(chatId, userId, indIdx, typeIdx, techIdx, {
      previousTitle,
      updateId,
      action: "regenerate",
    });
    return;
  }

  // Regenerate with custom tech stack: rc:<indIdx>:<typeIdx>:<customTech>
  if (data.startsWith("rc:")) {
    const remaining = getCooldownRemainingSeconds(userId);
    if (remaining > 0) {
      await answerCallbackQuery(
        callback.id,
        `Please wait ${remaining}s before generating another idea.`,
        true
      );
      return;
    }

    const parts = data.split(":");
    const indIdx = Number(parts[1]);
    const typeIdx = Number(parts[2]);
    const customTech =
      sanitizeCustomTech(parts.slice(3).join(":")) || "Random";
    const customIdx = TECH_STACKS.findIndex((t) => t.value === "Custom");
    const previousTitle = extractTitleFromMessage(message.text);

    recordGeneration(userId);
    await answerCallbackQuery(callback.id, "Generating a fresh idea...");
    await generateAndSendIdea(chatId, userId, indIdx, typeIdx, customIdx, {
      customTech,
      previousTitle,
      updateId,
      action: "regenerate_custom",
    });
    return;
  }

  // Expand into Chapter 1 Proposal Starter
  if (data === "x") {
    const ideaText = message.text?.trim();
    if (!ideaText) {
      await answerCallbackQuery(
        callback.id,
        "Could not read the idea text from this message.",
        true
      );
      return;
    }

    const remaining = getCooldownRemainingSeconds(userId);
    if (remaining > 0) {
      await answerCallbackQuery(
        callback.id,
        `Please wait ${remaining}s before making another AI request.`,
        true
      );
      return;
    }

    recordGeneration(userId);
    await answerCallbackQuery(callback.id, "Drafting Chapter 1 starter...");

    const startedAt = Date.now();
    const proposal = await withTypingIndicator(chatId, () =>
      expandCapstoneProposal(ideaText)
    );
    logAiMetric(
      "expand_proposal",
      Date.now() - startedAt,
      Boolean(proposal),
      updateId
    );

    if (!proposal) {
      clearCooldown(userId);
      await sendMessage(
        chatId,
        "Could not expand this proposal right now. Please try again."
      );
      return;
    }

    await sendMessage(
      chatId,
      formatExpandedProposalHtml(proposal),
      createExportKeyboard()
    );
    return;
  }

  // Generate System Architecture & DB Schema
  if (data === "a") {
    const ideaText = message.text?.trim();
    if (!ideaText) {
      await answerCallbackQuery(
        callback.id,
        "Could not read the idea text from this message.",
        true
      );
      return;
    }

    const remaining = getCooldownRemainingSeconds(userId);
    if (remaining > 0) {
      await answerCallbackQuery(
        callback.id,
        `Please wait ${remaining}s before making another AI request.`,
        true
      );
      return;
    }

    recordGeneration(userId);
    await answerCallbackQuery(callback.id, "Designing architecture & schema...");

    const startedAt = Date.now();
    const arch = await withTypingIndicator(chatId, () =>
      generateArchitectureAndSchema(ideaText)
    );
    logAiMetric(
      "architecture_schema",
      Date.now() - startedAt,
      Boolean(arch),
      updateId
    );

    if (!arch) {
      clearCooldown(userId);
      await sendMessage(
        chatId,
        "Could not generate the architecture right now. Please try again."
      );
      return;
    }

    await sendMessage(
      chatId,
      formatArchitectureHtml(arch),
      createExportKeyboard()
    );
    return;
  }

  // Refine existing idea with student feedback
  if (data === "f") {
    const ideaText = message.text?.trim();
    if (!ideaText) {
      await answerCallbackQuery(
        callback.id,
        "Could not read the idea text to refine.",
        true
      );
      return;
    }

    pendingCustomTech.delete(userId);
    setPendingRefinement(userId, ideaText);
    await answerCallbackQuery(callback.id, "Reply with what you want to change");

    const title = extractTitleFromMessage(ideaText) || "Selected capstone idea";
    const summarySnippet = ideaText
      .replace(/\n*— Developed by jomadlcrz\s*$/i, "")
      .trim()
      .slice(0, 600);

    await sendMessage(
      chatId,
      `<b>${REFINE_PROMPT_MARKER}</b>\n\nReply with how you want to adjust <b>${escapeHtml(title)}</b> (for example, <i>make it simpler for 2 students</i> or <i>focus on barangay clinics</i>), or send /cancel.\n\nCurrent idea:\n${escapeHtml(summarySnippet)}`,
      {
        force_reply: true,
        input_field_placeholder: "e.g., Make it simpler for 2 students",
        selective: true,
      },
      false
    );
    return;
  }

  // Export idea as a .md file
  if (data === "e") {
    const ideaText = message.text?.trim();
    if (!ideaText) {
      await answerCallbackQuery(
        callback.id,
        "Could not read the idea text to export.",
        true
      );
      return;
    }

    await answerCallbackQuery(callback.id, "Preparing Markdown file...");
    await sendChatAction(chatId, "upload_document");

    const { filename, markdown } = buildExportMarkdown(ideaText);
    await sendDocument(
      chatId,
      filename,
      markdown,
      `Exported as <code>${escapeHtml(filename)}</code>.`
    );
    return;
  }

  await answerCallbackQuery(callback.id);
}

async function handleMessage(
  message: TelegramMessage,
  updateId?: number
): Promise<void> {
  const chatId = message.chat.id;
  const chatType = message.chat.type;
  const userId = message.from?.id ?? chatId;
  const text = (message.text || "").trim();

  if (!text) return;

  const command = parseCommand(text);

  if (command === "/start") {
    clearPendingInputs(userId);
    await sendMessage(
      chatId,
      "<b>Welcome to Capstone Idea Generator</b>\n\nGenerate BSIT and BSCS capstone project ideas with problem statements, UN SDG matches, Chapter 1 starters, and 3NF database schemas.\n\nStep 1 of 3: Select an <b>industry</b>, or send /random for an immediate idea.",
      createIndustryKeyboard()
    );
    return;
  }

  if (command === "/random") {
    const remaining = getCooldownRemainingSeconds(userId);
    if (remaining > 0) {
      await sendMessage(
        chatId,
        `Please wait ${remaining}s before generating another capstone idea.`
      );
      return;
    }

    clearPendingInputs(userId);
    recordGeneration(userId);
    await sendMessage(
      chatId,
      "Generating a random capstone idea...",
      undefined,
      false
    );
    await generateAndSendIdea(chatId, userId, 0, 0, 0, {
      updateId,
      action: "random",
    });
    return;
  }

  if (command === "/help") {
    await sendMessage(
      chatId,
      [
        "<b>Capstone Idea Generator Help</b>",
        "",
        "<b>Commands</b>",
        "• /start: Pick an industry, project type, and tech stack",
        "• /random: Get a random capstone idea right away",
        "• /cancel: Cancel pending custom stack or refinement input",
        "• /help: Show commands and available actions",
        "",
        "<b>Buttons under each generated idea</b>",
        "• <b>Regenerate</b>: Get a new idea with the same filters",
        "• <b>Expand Proposal</b>: Generate Statement of the Problem, Objectives, Scope, and Limitations",
        "• <b>Architecture &amp; DB</b>: Generate system components, 3NF tables, and API endpoints",
        "• <b>Refine Idea</b>: Adjust the current idea with your own feedback",
        "• <b>Export as .md</b>: Download the output as a Markdown file",
      ].join("\n")
    );
    return;
  }

  if (command === "/cancel") {
    const hadPending = clearPendingInputs(userId);
    await sendMessage(
      chatId,
      hadPending
        ? "Cancelled pending input. Send /start to begin again."
        : "Nothing to cancel right now. Send /start to pick your options or /random for an immediate idea."
    );
    return;
  }

  // Check refinement context (in-memory full idea or stateless force_reply snippet)
  const replyRefineContext = parseRefinePromptContext(
    message.reply_to_message?.text
  );
  const fallbackRefineContext = getPendingRefinement(userId);
  const refineIdeaContext = fallbackRefineContext || replyRefineContext;

  if (refineIdeaContext && !text.startsWith("/")) {
    const remaining = getCooldownRemainingSeconds(userId);
    if (remaining > 0) {
      await sendMessage(
        chatId,
        `Please wait ${remaining}s before making another AI request, then send your refinement again.`
      );
      return;
    }

    const refinement = sanitizeRefinementPrompt(text);
    if (!refinement) {
      await sendMessage(
        chatId,
        "Please describe what you want to change (for example, make it simpler for 2 students), or send /cancel."
      );
      return;
    }

    pendingRefinement.delete(userId);
    recordGeneration(userId);

    await sendMessage(
      chatId,
      `Refining idea with your feedback: <i>${escapeHtml(refinement)}</i>...`,
      undefined,
      false
    );

    const startedAt = Date.now();
    const refined = await withTypingIndicator(chatId, () =>
      refineCapstoneIdea(refineIdeaContext, refinement)
    );
    logAiMetric("refine_idea", Date.now() - startedAt, Boolean(refined), updateId);

    if (!refined) {
      clearCooldown(userId);
      await sendMessage(
        chatId,
        "Could not refine this idea right now. Please try again."
      );
      return;
    }

    rememberTitle(userId, refined.title);
    await sendMessage(
      chatId,
      formatCapstoneIdeaHtml(refined),
      createIdeaActionsKeyboard(0, 0, 0)
    );
    return;
  }

  // Check stateless force_reply context first, then fallback map
  const replyContext = parseCustomPromptContext(message.reply_to_message?.text);
  const fallbackContext = getPendingCustomTech(userId);
  const customContext = replyContext || fallbackContext;

  if (customContext && !text.startsWith("/")) {
    const remaining = getCooldownRemainingSeconds(userId);
    if (remaining > 0) {
      await sendMessage(
        chatId,
        `Please wait ${remaining}s before generating another capstone idea, then send your custom tech stack again.`
      );
      return;
    }

    const customTech = sanitizeCustomTech(text);
    if (!customTech) {
      await sendMessage(
        chatId,
        "Please enter a valid tech stack (for example, Next.js, Supabase, ESP32), or send /cancel."
      );
      return;
    }

    clearPendingInputs(userId);
    recordGeneration(userId);

    const { indIdx, typeIdx } = customContext;
    const industry = getOptionValue(INDUSTRIES, indIdx);
    const projectType = getOptionValue(PROJECT_TYPES, typeIdx);
    const customIdx = Math.max(
      0,
      TECH_STACKS.findIndex((t) => t.value === "Custom")
    );

    await sendMessage(
      chatId,
      `<b>Selections Complete</b>\n\n• <b>Industry:</b> ${escapeHtml(industry)}\n• <b>Project Type:</b> ${escapeHtml(projectType)}\n• <b>Tech Stack:</b> ${escapeHtml(customTech)}\n\nGenerating your capstone idea...`
    );

    await generateAndSendIdea(chatId, userId, indIdx, typeIdx, customIdx, {
      customTech,
      updateId,
      action: "custom_generate",
    });
    return;
  }

  // Only reply to unrecognized plain messages in private chats so group chats stay quiet
  if (!chatType || chatType === "private") {
    await sendMessage(
      chatId,
      "Send /start to pick your industry, project type, and tech stack, or send /random for an immediate idea. Send /help to see all commands."
    );
  }
}

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      service: "telegram-ai-capstone-idea-generator",
      configured: {
        telegram: Boolean(process.env.TELEGRAM_TOKEN),
        gemini: Boolean(process.env.GEMINI_API_KEY),
        webhookSecret: Boolean(process.env.TELEGRAM_WEBHOOK_SECRET),
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  if (!process.env.TELEGRAM_TOKEN || !process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      { error: "Server configuration error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (webhookSecret) {
    const headerSecret = req.headers.get("x-telegram-bot-api-secret-token");
    if (!isSecretValid(headerSecret, webhookSecret)) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }
  } else if (process.env.NODE_ENV === "production") {
    console.error(
      "TELEGRAM_WEBHOOK_SECRET is required in production. Rejecting webhook request."
    );
    return NextResponse.json(
      { error: "Webhook secret not configured" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BODY_BYTES) {
    return NextResponse.json(
      { error: "Payload too large" },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const update = (await req.json()) as TelegramUpdate;
    if (!update || typeof update !== "object") {
      return NextResponse.json({ status: "ignored" }, { headers: NO_STORE_HEADERS });
    }

    if (isDuplicateUpdate(update.update_id)) {
      return NextResponse.json(
        { status: "duplicate" },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (update.callback_query) {
      await handleCallbackQuery(update.callback_query, update.update_id);
    } else if (update.message) {
      await handleMessage(update.message, update.update_id);
    }
  } catch (error) {
    // Log but still return 200 so Telegram does not infinitely retry bad updates
    console.error("Webhook processing error:", error);
  }

  return NextResponse.json({ status: "ok" }, { headers: NO_STORE_HEADERS });
}
