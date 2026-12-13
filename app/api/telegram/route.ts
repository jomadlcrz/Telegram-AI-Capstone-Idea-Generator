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
  formatArchitectureHtml,
  formatCapstoneIdeaHtml,
  formatExpandedProposalHtml,
  generateArchitectureAndSchema,
  generateCapstoneIdea,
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

/**
 * Lightweight fallback map for users who type a custom tech stack directly
 * without using Telegram's reply-to prompt. Primary state is stateless via
 * callback_data and force_reply message text so serverless cold starts never lose it.
 */
const pendingCustomTech = new Map<number, { indIdx: number; typeIdx: number }>();

const AI_COOLDOWN_MS = 15_000;
const lastGenerationAt = new Map<number, number>();

const CUSTOM_PROMPT_MARKER = "Custom Tech Stack";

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

  // Periodically prune expired entries to prevent unbounded memory growth
  if (lastGenerationAt.size > 1000) {
    for (const [uid, ts] of lastGenerationAt) {
      if (now - ts >= AI_COOLDOWN_MS) {
        lastGenerationAt.delete(uid);
      }
    }
  }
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

async function generateAndSendIdea(
  chatId: number,
  indIdx: number,
  typeIdx: number,
  techIdx: number,
  customTech?: string
): Promise<void> {
  const industry = getOptionValue(INDUSTRIES, indIdx);
  const projectType = getOptionValue(PROJECT_TYPES, typeIdx);
  const techStack = customTech || getOptionValue(TECH_STACKS, techIdx);

  await sendChatAction(chatId, "typing");

  const idea = await generateCapstoneIdea(industry, projectType, techStack);

  if (!idea) {
    await sendMessage(
      chatId,
      "Sorry, I couldn't generate an idea right now. Please try again in a moment."
    );
    return;
  }

  await sendMessage(
    chatId,
    formatCapstoneIdeaHtml(idea),
    createIdeaActionsKeyboard(indIdx, typeIdx, techIdx, customTech)
  );
}

async function handleCallbackQuery(callback: TelegramCallbackQuery): Promise<void> {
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
    pendingCustomTech.delete(userId);
    await answerCallbackQuery(callback.id);
    await editMessage(
      chatId,
      messageId,
      "<b>Capstone Idea Generator</b>\n\nStep 1 of 3 — Select an <b>industry</b>:",
      createIndustryKeyboard()
    );
    return;
  }

  // Start Over (send a fresh message so previous ideas stay visible)
  if (data === "s") {
    pendingCustomTech.delete(userId);
    await answerCallbackQuery(callback.id);
    await sendMessage(
      chatId,
      "<b>Let's create a new capstone idea!</b>\n\nStep 1 of 3 — Select an <b>industry</b>:",
      createIndustryKeyboard()
    );
    return;
  }

  // Back to Project Type selection: b:p:<indIdx>
  if (data.startsWith("b:p:")) {
    pendingCustomTech.delete(userId);
    const indIdx = Number(data.split(":")[2]);
    const industry = getOptionValue(INDUSTRIES, indIdx);
    await answerCallbackQuery(callback.id);
    await editMessage(
      chatId,
      messageId,
      `<b>Industry:</b> ${escapeHtml(industry)}\n\nStep 2 of 3 — Choose your <b>project type</b>:`,
      createProjectTypeKeyboard(indIdx)
    );
    return;
  }

  // Step 1 selected: i:<indIdx>
  if (data.startsWith("i:")) {
    pendingCustomTech.delete(userId);
    const indIdx = Number(data.split(":")[1]);
    const industry = getOptionValue(INDUSTRIES, indIdx);
    await answerCallbackQuery(callback.id);
    await editMessage(
      chatId,
      messageId,
      `<b>Industry:</b> ${escapeHtml(industry)}\n\nStep 2 of 3 — Choose your <b>project type</b>:`,
      createProjectTypeKeyboard(indIdx)
    );
    return;
  }

  // Step 2 selected: p:<indIdx>:<typeIdx>
  if (data.startsWith("p:")) {
    pendingCustomTech.delete(userId);
    const [, indRaw, typeRaw] = data.split(":");
    const indIdx = Number(indRaw);
    const typeIdx = Number(typeRaw);
    const industry = getOptionValue(INDUSTRIES, indIdx);
    const projectType = getOptionValue(PROJECT_TYPES, typeIdx);

    await answerCallbackQuery(callback.id);
    await editMessage(
      chatId,
      messageId,
      `<b>Industry:</b> ${escapeHtml(industry)}\n<b>Project Type:</b> ${escapeHtml(projectType)}\n\nStep 3 of 3 — Choose your <b>tech stack</b>:`,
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
      pendingCustomTech.set(userId, { indIdx, typeIdx });
      await answerCallbackQuery(callback.id, "Enter your custom tech stack");

      await editMessage(
        chatId,
        messageId,
        `<b>Industry:</b> ${escapeHtml(industry)}\n<b>Project Type:</b> ${escapeHtml(projectType)}\n<b>Tech Stack:</b> Custom`
      );

      await sendMessage(
        chatId,
        `<b>${CUSTOM_PROMPT_MARKER}</b>\n\n• <b>Industry:</b> ${escapeHtml(industry)}\n• <b>Project Type:</b> ${escapeHtml(projectType)}\n\nReply to this message with your preferred tech stack (e.g., <i>Next.js, Supabase, ESP32</i>), or send /cancel.`,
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

    await generateAndSendIdea(chatId, indIdx, typeIdx, techIdx);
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

    recordGeneration(userId);
    await answerCallbackQuery(callback.id, "Generating another idea...");
    await generateAndSendIdea(chatId, indIdx, typeIdx, techIdx);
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
    const customTech = parts.slice(3).join(":").trim() || "Random";
    const customIdx = TECH_STACKS.findIndex((t) => t.value === "Custom");

    recordGeneration(userId);
    await answerCallbackQuery(callback.id, "Generating another idea...");
    await generateAndSendIdea(chatId, indIdx, typeIdx, customIdx, customTech);
    return;
  }

  // Expand into Chapter 1 Proposal Starter
  if (data === "x") {
    const ideaText = message.text?.trim();
    if (!ideaText) {
      await answerCallbackQuery(
        callback.id,
        "Couldn't read the idea text from this message.",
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
    await answerCallbackQuery(callback.id, "Drafting Chapter 1 proposal...");
    await sendChatAction(chatId, "typing");

    const proposal = await expandCapstoneProposal(ideaText);
    if (!proposal) {
      await sendMessage(
        chatId,
        "Sorry, I couldn't expand this proposal right now. Please try again."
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
        "Couldn't read the idea text from this message.",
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
    await sendChatAction(chatId, "typing");

    const arch = await generateArchitectureAndSchema(ideaText);
    if (!arch) {
      await sendMessage(
        chatId,
        "Sorry, I couldn't generate the architecture right now. Please try again."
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

  // Export idea as a .md file
  if (data === "e") {
    const ideaText = message.text?.trim();
    if (!ideaText) {
      await answerCallbackQuery(
        callback.id,
        "Couldn't read the idea text to export.",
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
      `Here is your capstone idea exported as <code>${escapeHtml(filename)}</code>.`
    );
    return;
  }

  await answerCallbackQuery(callback.id);
}

async function handleMessage(message: TelegramMessage): Promise<void> {
  const chatId = message.chat.id;
  const userId = message.from?.id ?? chatId;
  const text = (message.text || "").trim();

  if (!text) return;

  const command = parseCommand(text);

  if (command === "/start") {
    pendingCustomTech.delete(userId);
    await sendMessage(
      chatId,
      "<b>Welcome to Capstone Idea Generator</b>\n\nI'll help you brainstorm thesis-ready IT/CS capstone ideas complete with problem statements, UN SDG alignment, tech stacks, Chapter 1 starters, and DB schemas.\n\nStep 1 of 3 — Select an <b>industry</b> (or send /random for an instant idea):",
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

    pendingCustomTech.delete(userId);
    recordGeneration(userId);
    await sendMessage(
      chatId,
      "Generating a surprise capstone idea for you...",
      undefined,
      false
    );
    await generateAndSendIdea(chatId, 0, 0, 0);
    return;
  }

  if (command === "/help") {
    await sendMessage(
      chatId,
      [
        "<b>Capstone Idea Generator — Help</b>",
        "",
        "<b>Commands</b>",
        "• /start — Start the guided 3-step idea wizard",
        "• /random — Generate an instant random capstone idea",
        "• /cancel — Cancel custom tech stack input",
        "• /help — Show this help message",
        "",
        "<b>After an idea is generated, tap:</b>",
        "• <b>Regenerate</b> — Get a fresh idea with the same filters",
        "• <b>Expand Proposal</b> — Generate SOP, Objectives, Scope &amp; Limitations",
        "• <b>Architecture &amp; DB</b> — Get system components, 3NF tables &amp; endpoints",
        "• <b>Export as .md</b> — Download the idea as a Markdown file",
      ].join("\n")
    );
    return;
  }

  if (command === "/cancel") {
    const hadPending = pendingCustomTech.delete(userId);
    await sendMessage(
      chatId,
      hadPending
        ? "Cancelled custom tech stack input. Send /start to begin again."
        : "Nothing to cancel right now. Send /start to generate a capstone idea or /random for a quick pick."
    );
    return;
  }

  // Check stateless force_reply context first, then fallback map
  const replyContext = parseCustomPromptContext(message.reply_to_message?.text);
  const fallbackContext = pendingCustomTech.get(userId);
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

    pendingCustomTech.delete(userId);
    recordGeneration(userId);

    const { indIdx, typeIdx } = customContext;
    const industry = getOptionValue(INDUSTRIES, indIdx);
    const projectType = getOptionValue(PROJECT_TYPES, typeIdx);
    const customTech = text.slice(0, 120);
    const customIdx = Math.max(
      0,
      TECH_STACKS.findIndex((t) => t.value === "Custom")
    );

    await sendMessage(
      chatId,
      `<b>Selections Complete</b>\n\n• <b>Industry:</b> ${escapeHtml(industry)}\n• <b>Project Type:</b> ${escapeHtml(projectType)}\n• <b>Tech Stack:</b> ${escapeHtml(customTech)}\n\nGenerating your capstone idea...`
    );

    await generateAndSendIdea(chatId, indIdx, typeIdx, customIdx, customTech);
    return;
  }

  // Friendly fallback for unrecognized messages
  await sendMessage(
    chatId,
    "Send /start to pick your industry, project type, and tech stack—or send /random for an instant capstone idea. Use /help to see all commands."
  );
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "telegram-ai-capstone-idea-generator",
    configured: {
      telegram: Boolean(process.env.TELEGRAM_TOKEN),
      gemini: Boolean(process.env.GEMINI_API_KEY),
      webhookSecret: Boolean(process.env.TELEGRAM_WEBHOOK_SECRET),
    },
  });
}

export async function POST(req: NextRequest) {
  if (!process.env.TELEGRAM_TOKEN || !process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      { error: "Server configuration error" },
      { status: 500 }
    );
  }

  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (webhookSecret) {
    const headerSecret = req.headers.get("x-telegram-bot-api-secret-token");
    if (headerSecret !== webhookSecret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const update = (await req.json()) as TelegramUpdate;

    if (update.callback_query) {
      await handleCallbackQuery(update.callback_query);
    } else if (update.message) {
      await handleMessage(update.message);
    }
  } catch (error) {
    // Log but still return 200 so Telegram doesn't infinitely retry bad updates
    console.error("Webhook processing error:", error);
  }

  return NextResponse.json({ status: "ok" });
}
