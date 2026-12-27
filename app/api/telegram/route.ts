import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  type QuotaResult,
  checkAndMarkDuplicateUpdate,
  checkAndReserveQuota,
  clearPendingInputs,
  deleteSavedIdea,
  getExcludedTitles,
  getPendingCustomTech,
  getPendingRefinement,
  getRecentIndustries,
  getSavedIdea,
  listSavedIdeas,
  recordGeneratedIdea,
  refundQuota,
  saveIdea,
  saveIdeaFromMessage,
  setPendingCustomTech,
  setPendingRefinement,
} from "@/lib/bot-store";
import {
  INDUSTRIES,
  PROJECT_TYPES,
  TECH_STACKS,
  createExportKeyboard,
  createIdeaActionsKeyboard,
  createIndustryKeyboard,
  createProjectTypeKeyboard,
  createSavedIdeaViewKeyboard,
  createSavedIdeasKeyboard,
  createTechStackKeyboard,
  getOptionValue,
} from "@/lib/capstone-options";
import { isDatabaseConfigured, pingDatabase } from "@/lib/db";
import {
  buildExportMarkdown,
  expandCapstoneProposal,
  extractTitleFromMessage,
  formatArchitectureHtml,
  formatCapstoneIdeaHtml,
  formatExpandedProposalHtml,
  generateArchitectureAndSchema,
  generateCapstoneIdea,
  isGroqConfigured,
  refineCapstoneIdea,
  sanitizeCustomTech,
  sanitizeRefinementPrompt,
} from "@/lib/ai";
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
const MAX_WEBHOOK_BODY_BYTES = 256 * 1024;
const CUSTOM_PROMPT_MARKER = "Custom Tech Stack";
const REFINE_PROMPT_MARKER = "Refine Capstone Idea";
const TYPING_REFRESH_MS = 4_500;

function formatQuotaDeniedMessage(quota: Extract<QuotaResult, { allowed: false }>): string {
  if (quota.reason === "daily_limit") {
    return `You reached today's limit of ${quota.dailyLimit ?? 25} AI requests. Your quota resets at 00:00 UTC.`;
  }
  return `Please wait ${quota.retryAfterSeconds ?? 15}s before making another AI request.`;
}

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

const COMPATIBLE_STACKS_BY_TYPE: Record<string, string[]> = {
  "Web App": [
    "React / Next.js",
    "JavaScript / Node.js",
    "Python / Django",
    "Python / FastAPI",
    "Python / Flask",
    "PHP / Laravel",
    "Java / Spring",
    "C# / .NET",
  ],
  "Mobile App": ["Mobile (Flutter)", "Mobile (React Native)"],
  "Web + Mobile System": [
    "React / Next.js",
    "Mobile (Flutter)",
    "Mobile (React Native)",
    "JavaScript / Node.js",
    "Python / FastAPI",
    "PHP / Laravel",
  ],
  "Desktop App": ["C# / .NET", "Java / Spring", "Python / FastAPI", "JavaScript / Node.js"],
  "IoT App": ["Arduino / ESP32 (IoT)", "Python / FastAPI", "JavaScript / Node.js"],
  "AI App": ["AI / ML (Python)", "Python / FastAPI", "Python / Flask"],
  "Data App": ["AI / ML (Python)", "Python / FastAPI", "Python / Django", "React / Next.js"],
  "Game / Gamified App": ["Unity / C# (Game / AR)", "React / Next.js", "Mobile (Flutter)"],
  "Chatbot / Automation": ["JavaScript / Node.js", "Python / FastAPI", "Python / Flask"],
  "AR / VR App": ["Unity / C# (Game / AR)"],
};

function pickCompatibleTechStack(projectType: string): string {
  const compatible = COMPATIBLE_STACKS_BY_TYPE[projectType];
  if (compatible && compatible.length > 0) {
    return compatible[Math.floor(Math.random() * compatible.length)];
  }
  return pickConcreteOption(TECH_STACKS);
}

function pickConcreteOption(
  list: Array<{ value: string }>,
  excludeValues: string[] = []
): string {
  const excluded = new Set(["Random", "Custom", ...excludeValues]);
  const preferred = list
    .map((item) => item.value)
    .filter((v) => !excluded.has(v));
  const pool =
    preferred.length > 0
      ? preferred
      : list.map((i) => i.value).filter((v) => v !== "Random" && v !== "Custom");
  return pool[Math.floor(Math.random() * pool.length)] || "Education";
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
  const rawIndustry = getOptionValue(INDUSTRIES, indIdx);
  const rawProjectType = getOptionValue(PROJECT_TYPES, typeIdx);
  const rawTechStack =
    options?.customTech || getOptionValue(TECH_STACKS, techIdx);

  const [excludeTitles, recentIndustries] = await Promise.all([
    getExcludedTitles(userId, options?.previousTitle),
    rawIndustry === "Random" ? getRecentIndustries(userId, 5) : Promise.resolve([]),
  ]);

  const industry =
    rawIndustry === "Random"
      ? pickConcreteOption(INDUSTRIES, recentIndustries)
      : rawIndustry;
  const projectType =
    rawProjectType === "Random"
      ? pickConcreteOption(PROJECT_TYPES)
      : rawProjectType;
  const techStack =
    rawTechStack === "Random"
      ? pickCompatibleTechStack(projectType)
      : rawTechStack;
  const action = options?.action || "generate_idea";

  const startedAt = Date.now();
  const idea = await withTypingIndicator(chatId, () =>
    generateCapstoneIdea(industry, projectType, techStack, {
      excludeTitles,
    })
  );
  logAiMetric(
    action,
    Date.now() - startedAt,
    Boolean(idea),
    options?.updateId
  );

  if (!idea) {
    await refundQuota(userId);
    await sendMessage(
      chatId,
      "Could not generate an idea right now. Please try again."
    );
    return;
  }

  const html = formatCapstoneIdeaHtml(idea);
  const ideaId = await recordGeneratedIdea({
    userId,
    action,
    industry,
    projectType,
    techStack,
    title: idea.title,
    bodyText: html,
  });

  await sendMessage(
    chatId,
    html,
    createIdeaActionsKeyboard(
      indIdx,
      typeIdx,
      techIdx,
      options?.customTech,
      ideaId
    )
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
    await clearPendingInputs(userId);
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
    await clearPendingInputs(userId);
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
    await clearPendingInputs(userId);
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
    await clearPendingInputs(userId);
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
    await clearPendingInputs(userId);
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
      await setPendingCustomTech(userId, indIdx, typeIdx);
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

    const quota = await checkAndReserveQuota(userId);
    if (!quota.allowed) {
      await answerCallbackQuery(callback.id, formatQuotaDeniedMessage(quota), true);
      return;
    }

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
    const quota = await checkAndReserveQuota(userId);
    if (!quota.allowed) {
      await answerCallbackQuery(callback.id, formatQuotaDeniedMessage(quota), true);
      return;
    }

    const [, indRaw, typeRaw, techRaw] = data.split(":");
    const indIdx = Number(indRaw);
    const typeIdx = Number(typeRaw);
    const techIdx = Number(techRaw);
    const previousTitle = extractTitleFromMessage(message.text);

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
    const quota = await checkAndReserveQuota(userId);
    if (!quota.allowed) {
      await answerCallbackQuery(callback.id, formatQuotaDeniedMessage(quota), true);
      return;
    }

    const parts = data.split(":");
    const indIdx = Number(parts[1]);
    const typeIdx = Number(parts[2]);
    const customTech =
      sanitizeCustomTech(parts.slice(3).join(":")) || "Random";
    const customIdx = TECH_STACKS.findIndex((t) => t.value === "Custom");
    const previousTitle = extractTitleFromMessage(message.text);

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

    const quota = await checkAndReserveQuota(userId);
    if (!quota.allowed) {
      await answerCallbackQuery(callback.id, formatQuotaDeniedMessage(quota), true);
      return;
    }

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
      await refundQuota(userId);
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

    const quota = await checkAndReserveQuota(userId);
    if (!quota.allowed) {
      await answerCallbackQuery(callback.id, formatQuotaDeniedMessage(quota), true);
      return;
    }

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
      await refundQuota(userId);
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

    await setPendingRefinement(userId, ideaText);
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

  // Save idea bookmark: sv:<ideaId>
  if (data.startsWith("sv:")) {
    const ideaId = Number(data.split(":")[1]);
    let status: "saved" | "already_saved" | "limit_reached" | "not_found" =
      "not_found";

    if (Number.isInteger(ideaId) && ideaId > 0) {
      const res = await saveIdea(userId, ideaId);
      status = res.status;
    }

    if (status === "not_found" && message.text?.trim()) {
      const title =
        extractTitleFromMessage(message.text) || "Capstone Project Idea";
      const cleanedBody = escapeHtml(
        message.text.replace(/\n*— Developed by jomadlcrz\s*$/i, "").trim()
      );
      const fallback = await saveIdeaFromMessage(userId, title, cleanedBody);
      status = fallback.status;
    }

    const alertText =
      status === "saved"
        ? "Saved! Send /saved anytime to view your bookmarked ideas."
        : status === "already_saved"
          ? "Already saved! Send /saved to open your bookmarked ideas."
          : status === "limit_reached"
            ? "You reached the limit of 20 saved ideas. Remove one in /saved first."
            : "Could not save this idea right now.";

    await answerCallbackQuery(callback.id, alertText, true);
    return;
  }

  // List saved ideas: ls
  if (data === "ls") {
    const items = await listSavedIdeas(userId);
    await answerCallbackQuery(callback.id);
    if (items.length === 0) {
      await editMessage(
        chatId,
        messageId,
        "<b>Saved Capstone Ideas</b>\n\nYou have no saved ideas yet. Tap <b>Save Idea</b> under any generated brief to bookmark it."
      );
      return;
    }
    await editMessage(
      chatId,
      messageId,
      `<b>Saved Capstone Ideas</b> (${items.length})\n\nSelect a saved idea to view, expand, refine, or export it.`,
      createSavedIdeasKeyboard(items)
    );
    return;
  }

  // View saved idea: vs:<ideaId>
  if (data.startsWith("vs:")) {
    const ideaId = Number(data.split(":")[1]);
    const saved = Number.isInteger(ideaId)
      ? await getSavedIdea(userId, ideaId)
      : null;

    if (!saved) {
      await answerCallbackQuery(
        callback.id,
        "That saved idea is no longer available.",
        true
      );
      return;
    }

    await answerCallbackQuery(callback.id);
    await editMessage(
      chatId,
      messageId,
      saved.bodyText,
      createSavedIdeaViewKeyboard(saved.id)
    );
    return;
  }

  // Remove saved idea: ds:<ideaId>
  if (data.startsWith("ds:")) {
    const ideaId = Number(data.split(":")[1]);
    const removed = Number.isInteger(ideaId)
      ? await deleteSavedIdea(userId, ideaId)
      : false;
    await answerCallbackQuery(
      callback.id,
      removed ? "Removed from saved ideas." : "Could not remove this idea."
    );

    const items = await listSavedIdeas(userId);
    if (items.length === 0) {
      await editMessage(
        chatId,
        messageId,
        "<b>Saved Capstone Ideas</b>\n\nNo saved ideas left. Send /start or /random to generate a new brief."
      );
      return;
    }
    await editMessage(
      chatId,
      messageId,
      `<b>Saved Capstone Ideas</b> (${items.length})\n\nSelect a saved idea to view, expand, refine, or export it.`,
      createSavedIdeasKeyboard(items)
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
    await clearPendingInputs(userId);
    await sendMessage(
      chatId,
      "<b>Welcome to Capstone Idea Generator</b>\n\nGenerate BSIT and BSCS capstone project ideas with problem statements, UN SDG matches, Chapter 1 starters, and 3NF database schemas.\n\nStep 1 of 3: Select an <b>industry</b>, or send /random for an immediate idea.",
      createIndustryKeyboard()
    );
    return;
  }

  if (command === "/random") {
    const quota = await checkAndReserveQuota(userId);
    if (!quota.allowed) {
      await sendMessage(chatId, formatQuotaDeniedMessage(quota));
      return;
    }

    await clearPendingInputs(userId);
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

  if (command === "/saved") {
    await clearPendingInputs(userId);
    const items = await listSavedIdeas(userId);
    if (items.length === 0) {
      await sendMessage(
        chatId,
        "<b>Saved Capstone Ideas</b>\n\nYou have no saved ideas yet. Tap <b>Save Idea</b> under any generated brief to bookmark it."
      );
      return;
    }
    await sendMessage(
      chatId,
      `<b>Saved Capstone Ideas</b> (${items.length})\n\nSelect a saved idea to view, expand, refine, or export it.`,
      createSavedIdeasKeyboard(items)
    );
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
        "• /saved: View your bookmarked capstone ideas",
        "• /cancel: Cancel pending custom stack or refinement input",
        "• /help: Show commands and available actions",
        "",
        "<b>Buttons under each generated idea</b>",
        "• <b>Regenerate</b>: Get a new idea with the same filters",
        "• <b>Expand Proposal</b>: Generate Statement of the Problem, Objectives, Scope, and Limitations",
        "• <b>Architecture &amp; DB</b>: Generate system components, 3NF tables, and API endpoints",
        "• <b>Refine Idea</b>: Adjust the current idea with your own feedback",
        "• <b>Save Idea</b>: Bookmark the idea so you can open it later with /saved",
        "• <b>Export as .md</b>: Download the output as a Markdown file",
      ].join("\n")
    );
    return;
  }

  if (command === "/cancel") {
    const hadPending = await clearPendingInputs(userId);
    await sendMessage(
      chatId,
      hadPending
        ? "Cancelled pending input. Send /start to begin again."
        : "Nothing to cancel right now. Send /start to pick your options or /random for an immediate idea."
    );
    return;
  }

  // Check refinement context (persistent store or stateless force_reply snippet)
  const replyRefineContext = parseRefinePromptContext(
    message.reply_to_message?.text
  );
  const fallbackRefineContext = await getPendingRefinement(userId);
  const refineIdeaContext = fallbackRefineContext || replyRefineContext;

  if (refineIdeaContext && !text.startsWith("/")) {
    const refinement = sanitizeRefinementPrompt(text);
    if (!refinement) {
      await sendMessage(
        chatId,
        "Please describe what you want to change (for example, make it simpler for 2 students), or send /cancel."
      );
      return;
    }

    const quota = await checkAndReserveQuota(userId);
    if (!quota.allowed) {
      await sendMessage(chatId, formatQuotaDeniedMessage(quota));
      return;
    }

    await clearPendingInputs(userId);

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
      await refundQuota(userId);
      await sendMessage(
        chatId,
        "Could not refine this idea right now. Please try again."
      );
      return;
    }

    const html = formatCapstoneIdeaHtml(refined);
    const ideaId = await recordGeneratedIdea({
      userId,
      action: "refine_idea",
      industry: "Refined",
      projectType: "Refined",
      techStack: refined.techStack.join(", ") || "Refined",
      title: refined.title,
      bodyText: html,
    });
    await sendMessage(
      chatId,
      html,
      createIdeaActionsKeyboard(0, 0, 0, undefined, ideaId)
    );
    return;
  }

  // Check stateless force_reply context first, then persistent store
  const replyContext = parseCustomPromptContext(message.reply_to_message?.text);
  const fallbackContext = await getPendingCustomTech(userId);
  const customContext = replyContext || fallbackContext;

  if (customContext && !text.startsWith("/")) {
    const customTech = sanitizeCustomTech(text);
    if (!customTech) {
      await sendMessage(
        chatId,
        "Please enter a valid tech stack (for example, Next.js, Supabase, ESP32), or send /cancel."
      );
      return;
    }

    const quota = await checkAndReserveQuota(userId);
    if (!quota.allowed) {
      await sendMessage(chatId, formatQuotaDeniedMessage(quota));
      return;
    }

    await clearPendingInputs(userId);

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
  const databaseConfigured = isDatabaseConfigured();
  const databaseConnected = databaseConfigured ? await pingDatabase() : false;

  return NextResponse.json(
    {
      ok: true,
      service: "telegram-ai-capstone-idea-generator",
      configured: {
        telegram: Boolean(process.env.TELEGRAM_TOKEN),
        gemini: Boolean(process.env.GEMINI_API_KEY),
        groq: isGroqConfigured(),
        webhookSecret: Boolean(process.env.TELEGRAM_WEBHOOK_SECRET),
        database: databaseConfigured,
        databaseConnected,
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  if (
    !process.env.TELEGRAM_TOKEN ||
    (!process.env.GEMINI_API_KEY && !isGroqConfigured())
  ) {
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

    if (await checkAndMarkDuplicateUpdate(update.update_id)) {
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
