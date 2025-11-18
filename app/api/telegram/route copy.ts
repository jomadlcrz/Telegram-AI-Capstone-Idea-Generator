import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const TELEGRAM_API_URL = `https://api.telegram.org/bot${TELEGRAM_TOKEN}`;

if (!TELEGRAM_TOKEN || !GEMINI_API_KEY) {
  console.warn("TELEGRAM_TOKEN or GEMINI_API_KEY not set in environment.");
}

/* ============================================
   Static Options
============================================ */
const industries = [
  "Random",
  "Healthcare",
  "Education",
  "Agriculture",
  "Finance",
  "Retail",
  "Manufacturing",
  "Transportation",
  "Energy",
  "Entertainment",
  "Government",
];

const projectTypes = [
  "Random",
  "Mobile App",
  "Web App",
  "Desktop App",
  "IoT App",
  "AI App",
  "Data App",
];

const techStacks = [
  "Random",
  "Python / Django",
  "Python / Flask",
  "JavaScript / Node.js",
  "React / Next.js",
  "Java / Spring",
  "C# / .NET",
  "Mobile (Flutter)",
  "Mobile (React Native)",
  "AI / ML (Python)",
  "Custom",
];

const FOOTER =
  '\n\n— Developed by <a href="https://github.com/jomadlcrz">jomadlcrz</a>';

/* ============================================
   In-memory user store
============================================ */
type UserState = {
  industry?: string;
  project_type?: string;
  tech_stack?: string;
};
const userStore = new Map<number, UserState>();

/* ============================================
   Types for Gemini Response
============================================ */
type GeminiContentPart = {
  text: string;
};

type GeminiCandidate = {
  content: {
    parts: GeminiContentPart[];
  };
};

type GeminiResponse = {
  candidates: GeminiCandidate[];
};

/* ============================================
   Helpers
============================================ */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

async function telegramApiCall(method: string, body: Record<string, unknown>) {
  const res = await fetch(`${TELEGRAM_API_URL}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) console.error(`Telegram API ${method} failed`, res.status, json);
  return { ok: res.ok, status: res.status, json };
}

async function sendMessage(
  chatId: number,
  text: string,
  replyMarkup?: Record<string, unknown>,
  parseMode: "HTML" | "Markdown" = "HTML",
  disablePreview = true
) {
  const body: Record<string, unknown> = {
    chat_id: chatId,
    text: text + FOOTER,
    parse_mode: parseMode,
    disable_web_page_preview: disablePreview,
  };
  if (replyMarkup) body.reply_markup = replyMarkup;
  return telegramApiCall("sendMessage", body);
}

async function editMessage(
  chatId: number,
  messageId: number,
  text: string,
  replyMarkup?: Record<string, unknown>,
  parseMode: "HTML" | "Markdown" = "HTML"
) {
  const body: Record<string, unknown> = {
    chat_id: chatId,
    message_id: messageId,
    text: text + FOOTER,
    parse_mode: parseMode,
    disable_web_page_preview: true,
    reply_markup: replyMarkup ?? { inline_keyboard: [] },
  };
  return telegramApiCall("editMessageText", body);
}

function buildInlineKeyboardFromArray(items: string[], prefix: string) {
  return items.map((i) => [
    { text: i, callback_data: `${prefix}${i.replace(/ /g, "_")}` },
  ]);
}

/* ============================================
   Markdown → Telegram HTML formatting
============================================ */
function formatGeminiToTelegram(md: string): string {
  const lines = md.split("\n");
  const htmlLines: string[] = [];

  for (const lineRaw of lines) {
    const line = lineRaw.trim();
    if (!line) continue;

    // Headers
    if (line.startsWith("# ")) {
      htmlLines.push(`<b>${escapeHtml(line.slice(2))}</b>`);
    } else if (line.startsWith("## ")) {
      htmlLines.push(`<b>${escapeHtml(line.slice(3))}</b>`);
    } else if (line.startsWith("### ")) {
      htmlLines.push(`<i>${escapeHtml(line.slice(4))}</i>`);
    }
    // Bullet points
    else if (line.startsWith("- ")) {
      htmlLines.push(`• ${escapeHtml(line.slice(2))}`);
    }
    // Inline formatting for bold (*) and italic (_)
    else {
      const formatted = escapeHtml(line)
        .replace(/\*(.*?)\*/g, "<b>$1</b>")
        .replace(/_(.*?)_/g, "<i>$1</i>");
      htmlLines.push(formatted);
    }
  }

  return htmlLines.join("\n");
}

function extractGeminiText(result: unknown): string | null {
  try {
    const res = result as GeminiResponse;
    if (res.candidates?.[0]?.content?.parts?.[0]?.text) {
      return res.candidates[0].content.parts[0].text.trim();
    }
    return null;
  } catch (err) {
    console.error("Failed to extract Gemini text:", err);
    return null;
  }
}

/* ============================================
   Gemini wrapper with recommended tech stacks
============================================ */
async function generateCapstoneIdea(
  industry: string,
  projectType: string,
  techStack: string
): Promise<{ title: string; recommendations: string; body: string }> {
  const prompt = `
Generate a creative capstone project idea in Markdown format.

- Industry: ${industry}
- Project Type: ${projectType}
- Tech Stack: ${techStack}

Output format:
# PROJECT TITLE (do NOT include any colons ":" in the title)

## Recommended Tech Stacks
- Suggest 3-5 tech stacks for this project

## Description
Provide 3-5 sentences explaining the project.

## Target Users
- List 3-5 bullet points.

## Key Features
- List 5-8 bullet points.

Do not include instructions. Only output the final structured idea in Markdown.
`;

  try {
    const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ text: prompt }],
    });

    const raw = extractGeminiText(response);
    if (!raw) {
      return {
        title: "⚠️ No title",
        recommendations: "",
        body: "⚠️ Gemini returned no content.",
      };
    }

    const lines = raw.split("\n").map((l) => l.trim());
    let title = "";
    let recommendations = "";
    let body = "";

    for (let i = 0; i < lines.length; i++) {
      if (lines[i].startsWith("# ")) {
        title = formatGeminiToTelegram(lines[i].slice(2)).replace(/:/g, "");
      } else if (lines[i].startsWith("## Recommended Tech Stacks")) {
        const recs: string[] = [];
        i++;
        while (i < lines.length && lines[i].startsWith("- ")) {
          recs.push(formatGeminiToTelegram(lines[i].slice(2)));
          i++;
        }
        recommendations = recs.map((r) => `• ${r}`).join("\n");
      } else {
        body += formatGeminiToTelegram(lines[i]) + "\n";
      }
    }

    return { title, recommendations, body: body.trim() };
  } catch (err) {
    console.error("Gemini generation error:", err);
    return {
      title: "⚠️ Failed",
      recommendations: "",
      body: "⚠️ Failed to generate idea from Gemini.",
    };
  }
}

/* ============================================
   Webhook Handler
============================================ */
export async function POST(req: NextRequest) {
  try {
    if (!TELEGRAM_TOKEN || !GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "server not configured" },
        { status: 500 }
      );
    }

    const update = await req.json().catch(() => null);
    if (!update) return NextResponse.json({ ok: false }, { status: 400 });

    // Callback query
    if ("callback_query" in update) {
      const cb = update.callback_query;
      const chatId = cb.message.chat.id;
      const messageId = cb.message.message_id;
      const userId = cb.from.id;
      const data: string = cb.data;

      if (!userStore.has(userId)) userStore.set(userId, {});
      const user = userStore.get(userId)!;

      if (data.startsWith("industry_")) {
        const val = data.replace("industry_", "");
        user.industry = val;

        const keyboard = buildInlineKeyboardFromArray(projectTypes, "ptype_");
        await editMessage(
          chatId,
          messageId,
          `Industry selected: <b>${escapeHtml(val)}</b>\nChoose project type:`,
          { inline_keyboard: keyboard }
        );
        return NextResponse.json({ ok: true });
      }

      if (data.startsWith("ptype_")) {
        const val = data.replace("ptype_", "").replace(/_/g, " ");
        user.project_type = val;

        const keyboard = buildInlineKeyboardFromArray(techStacks, "tech_");
        await editMessage(
          chatId,
          messageId,
          `Project type selected: <b>${escapeHtml(
            val
          )}</b>\nChoose a tech stack:`,
          { inline_keyboard: keyboard }
        );
        return NextResponse.json({ ok: true });
      }

      if (data.startsWith("tech_")) {
        const val = data.replace("tech_", "").replace(/_/g, " ");
        user.tech_stack = val;

        await editMessage(
          chatId,
          messageId,
          `Tech stack selected: <b>${escapeHtml(
            val
          )}</b>\nGenerating capstone idea...`,
          { inline_keyboard: [] }
        );

        if (val === "Custom") {
          await sendMessage(
            chatId,
            `<b>Please type your custom tech stack (e.g. "Go + Fiber + Postgres")</b>`
          );
          return NextResponse.json({ ok: true });
        }

        const industry = user.industry ?? "Random";
        const projectType = user.project_type ?? "Random";
        const idea = await generateCapstoneIdea(industry, projectType, val);

        const payload = `<b>💡 Capstone Project Idea</b>\n\n<b>${idea.title}</b>\n\n<b>Recommended Tech Stacks:</b>\n${idea.recommendations}\n\n${idea.body}`;

        await sendMessage(chatId, payload);
        return NextResponse.json({ ok: true });
      }

      return NextResponse.json({ ok: true });
    }

    // Regular message
    if ("message" in update) {
      const msg = update.message;
      const chatId = msg.chat.id;
      const userId = msg.from.id;
      const text: string = (msg.text || "").trim();

      if (text === "/start") {
        const keyboard = buildInlineKeyboardFromArray(industries, "industry_");
        await sendMessage(chatId, `<b>Welcome!</b>\nSelect an industry:`, {
          inline_keyboard: keyboard,
        });
        return NextResponse.json({ ok: true });
      }

      if (userStore.has(userId)) {
        const user = userStore.get(userId)!;
        if (user.tech_stack === "Custom") {
          user.tech_stack = text;

          await sendMessage(
            chatId,
            `<b>Custom tech stack received:</b>\n${escapeHtml(
              text
            )}\nGenerating idea...`
          );

          const industry = user.industry ?? "Random";
          const projectType = user.project_type ?? "Random";
          const idea = await generateCapstoneIdea(industry, projectType, text);

          const payload = `<b>💡 Capstone Project Idea</b>\n\n<b>${idea.title}</b>\n\n<b>Recommended Tech Stacks:</b>\n${idea.recommendations}\n\n${idea.body}`;

          await sendMessage(chatId, payload);
          return NextResponse.json({ ok: true });
        }
      }

      await sendMessage(
        chatId,
        `<b>I didn't understand that. Send /start to choose options.</b>`
      );
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Webhook handler error:", err);
    return NextResponse.json({ error: "internal error" }, { status: 500 });
  }
}
