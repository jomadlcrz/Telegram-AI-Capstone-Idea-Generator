import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const TELEGRAM_API_URL = `https://api.telegram.org/bot${TELEGRAM_TOKEN}`;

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

const FOOTER = "\n\n— Developed by [jomadlcrz](https://github.com/jomadlcrz)";

// Define proper TypeScript interfaces
interface UserData {
  industry?: string;
  project_type?: string;
  tech_stack?: string;
}

interface TelegramButton {
  text: string;
  callback_data: string;
}

interface TelegramReplyMarkup {
  inline_keyboard: TelegramButton[][];
}

interface TelegramMessagePayload {
  chat_id: number;
  text: string;
  parse_mode: string;
  disable_web_page_preview: boolean;
  reply_markup?: TelegramReplyMarkup;
}

interface TelegramEditMessagePayload {
  chat_id: number;
  message_id: number;
  text: string;
  parse_mode: string;
  disable_web_page_preview: boolean;
  reply_markup?: TelegramReplyMarkup | null;
}

interface TelegramCallbackQuery {
  message: {
    chat: { id: number };
    message_id: number;
  };
  data: string;
  from: { id: number };
}

interface TelegramMessage {
  chat: { id: number };
  from: { id: number };
  text?: string;
}

interface TelegramUpdate {
  callback_query?: TelegramCallbackQuery;
  message?: TelegramMessage;
}

// In-memory store (in production, use Redis or database)
const userDataStore = new Map<number, UserData>();

function formatHeadingsForTelegram(mdText: string): string {
  const lines = mdText.split("\n");
  const formattedLines: string[] = [];

  for (const line of lines) {
    const stripped = line.trim();
    if (stripped.startsWith("### ")) {
      formattedLines.push(`- *${stripped.slice(4).trim()}*`);
    } else if (stripped.startsWith("## ")) {
      formattedLines.push(`• *${stripped.slice(3).trim()}*`);
    } else if (stripped.startsWith("# ")) {
      formattedLines.push(`*${stripped.slice(2).trim()}*`);
    } else {
      formattedLines.push(stripped);
    }
  }

  return formattedLines.join("\n");
}

async function sendMessage(
  chatId: number,
  text: string,
  replyMarkup?: TelegramReplyMarkup,
  parseMode: string = "Markdown"
): Promise<void> {
  const payload: TelegramMessagePayload = {
    chat_id: chatId,
    text: text + FOOTER,
    parse_mode: parseMode,
    disable_web_page_preview: true,
  };

  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }

  try {
    await fetch(`${TELEGRAM_API_URL}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    console.error("Failed to send message:", error);
  }
}

async function editMessage(
  chatId: number,
  messageId: number,
  text: string,
  replyMarkup?: TelegramReplyMarkup | null,
  parseMode: string = "Markdown"
): Promise<void> {
  const payload: TelegramEditMessagePayload = {
    chat_id: chatId,
    message_id: messageId,
    text: text + FOOTER,
    parse_mode: parseMode,
    disable_web_page_preview: true,
  };

  if (replyMarkup !== undefined) {
    payload.reply_markup = replyMarkup;
  }

  try {
    await fetch(`${TELEGRAM_API_URL}/editMessageText`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    console.error("Failed to edit message:", error);
  }
}

async function generateCapstoneIdea(
  industry: string,
  projectType: string,
  techStack: string
): Promise<string> {
  const prompt = `
Generate a creative capstone project idea in Markdown format.

- Industry: ${industry}
- Project Type: ${projectType}
- Tech Stack: ${techStack}

Output format:
# PROJECT TITLE

## Description
Provide 3-5 sentences explaining the project.

## Target Users
- List 3-5 bullet points.

## Key Features
- List 5-8 bullet points.

Do not include instructions or extra labels. Only output the final structured idea in Markdown.
`;

  try {
    const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    const rawIdea =
      response.text?.trim() || "Sorry, no idea could be generated.";
    return formatHeadingsForTelegram(rawIdea);
  } catch (error) {
    console.error("Gemini API error:", error);
    return "⚠️ Sorry, I couldn't generate an idea. Please try again later.";
  }
}

export async function POST(req: NextRequest) {
  if (!TELEGRAM_TOKEN || !GEMINI_API_KEY) {
    return NextResponse.json(
      { error: "Server configuration error" },
      { status: 500 }
    );
  }

  try {
    const update: TelegramUpdate = await req.json();

    // Callback query handler
    if (update.callback_query) {
      const callback = update.callback_query;
      const chatId = callback.message.chat.id;
      const messageId = callback.message.message_id;
      const data = callback.data;
      const userId = callback.from.id;

      if (!userDataStore.has(userId)) {
        userDataStore.set(userId, {});
      }

      const userData = userDataStore.get(userId)!;

      if (data.startsWith("industry_")) {
        const industry = data.split("_")[1];
        userData.industry = industry;

        const keyboard: TelegramButton[][] = projectTypes.map((pt) => [
          {
            text: pt,
            callback_data: `type_${pt.toLowerCase().replace(/ /g, "_")}`,
          },
        ]);

        await editMessage(
          chatId,
          messageId,
          `Selected industry: *${industry}*\nNow select a project type:`,
          { inline_keyboard: keyboard }
        );
      } else if (data.startsWith("type_")) {
        const projectType = data
          .split("_")
          .slice(1)
          .join("_")
          .replace(/_/g, " ");
        userData.project_type = projectType;

        const keyboard: TelegramButton[][] = techStacks.map((ts) => [
          {
            text: ts,
            callback_data: `tech_${ts.toLowerCase().replace(/ /g, "_")}`,
          },
        ]);

        await editMessage(
          chatId,
          messageId,
          `Selected project type: *${projectType}*\nNow select a tech stack (or choose 'Custom'):`,
          { inline_keyboard: keyboard }
        );
      } else if (data.startsWith("tech_")) {
        const techStack = data.split("_").slice(1).join("_").replace(/_/g, " ");
        userData.tech_stack = techStack;

        if (techStack.toLowerCase() === "custom") {
          await editMessage(
            chatId,
            messageId,
            `Selected tech stack: *${techStack}*`,
            null
          );
          await sendMessage(chatId, "Please type your custom tech stack:");
        } else {
          await editMessage(
            chatId,
            messageId,
            `Selected tech stack: *${techStack}*\nGenerating capstone idea...`,
            null
          );

          const industry = userData.industry || "Random";
          const projectType = userData.project_type || "Random";
          const idea = await generateCapstoneIdea(
            industry,
            projectType,
            techStack
          );

          await sendMessage(chatId, `💡 Capstone Project Idea\n\n${idea}`);
        }
      }

      // Regular message handler
    } else if (update.message) {
      const message = update.message;
      const chatId = message.chat.id;
      const userId = message.from.id;
      const text = message.text || "";

      if (text === "/start") {
        const keyboard: TelegramButton[][] = industries.map((ind) => [
          { text: ind, callback_data: `industry_${ind.toLowerCase()}` },
        ]);

        await sendMessage(chatId, "Select an industry:", {
          inline_keyboard: keyboard,
        });
      } else if (userDataStore.has(userId)) {
        const userData = userDataStore.get(userId)!;

        if (userData.tech_stack?.toLowerCase() === "custom") {
          userData.tech_stack = text;
          const industry = userData.industry || "Random";
          const projectType = userData.project_type || "Random";

          await sendMessage(
            chatId,
            `Selected tech stack: *${text}*\nGenerating capstone idea...`
          );

          const idea = await generateCapstoneIdea(industry, projectType, text);
          await sendMessage(chatId, `💡 Capstone Project Idea\n\n${idea}`);
        }
      }
    }

    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("Webhook error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
