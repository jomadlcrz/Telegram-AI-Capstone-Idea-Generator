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
  reply_markup?: TelegramReplyMarkup;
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

function removeColonsFromTitle(mdText: string): string {
  const lines = mdText.split("\n");
  const formattedLines: string[] = [];

  for (const line of lines) {
    let processedLine = line;
    // Remove colons from titles (lines starting with #)
    if (line.trim().startsWith("# ")) {
      processedLine = line.replace(/:/g, "");
    }
    formattedLines.push(processedLine);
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
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes("Timeout") || errorMessage.includes("timeout") || errorMessage.includes("ConnectTimeout")) {
      console.error("Failed to send message: Connection Timeout - Telegram API is unreachable", error);
    } else {
      console.error("Failed to send message:", error);
    }
  }
}

async function editMessage(
  chatId: number,
  messageId: number,
  text: string,
  replyMarkup?: TelegramReplyMarkup,
  parseMode: string = "Markdown"
): Promise<void> {
  const payload: TelegramEditMessagePayload = {
    chat_id: chatId,
    message_id: messageId,
    text: text + FOOTER,
    parse_mode: parseMode,
    disable_web_page_preview: true,
  };

  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }

  try {
    await fetch(`${TELEGRAM_API_URL}/editMessageText`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes("Timeout") || errorMessage.includes("timeout") || errorMessage.includes("ConnectTimeout")) {
      console.error("Failed to edit message: Connection Timeout - Telegram API is unreachable", error);
    } else {
      console.error("Failed to edit message:", error);
    }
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
# Project Title
Do not include any colons ":" in the title.

# Tech Stacks
- Suggest tech stacks for this project. List bullet points.

# Description
Provide 3-5 sentences explaining the project.

# Target Users
- List 3-5 bullet points.

# Key Features
- List 5-8 bullet points.

Do not include instructions. Only output the final structured idea in Markdown.
`;

  try {
    const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    let rawIdea = response.text?.trim() || "Sorry, no idea could be generated.";

    // Remove colons from title as an additional safety measure
    rawIdea = removeColonsFromTitle(rawIdea);

    return formatHeadingsForTelegram(rawIdea);
  } catch (error) {
    console.error("Gemini API error:", error);
    return "⚠️ Sorry, I couldn't generate an idea. Please try again later.";
  }
}

function createKeyboard(
  options: string[],
  prefix: string
): TelegramReplyMarkup {
  return {
    inline_keyboard: options.map((option) => [
      {
        text: option,
        callback_data: `${prefix}_${option}`,
      },
    ]),
  };
}

function getDisplayText(callbackData: string): string {
  return callbackData.split("_").slice(1).join("_");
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

    // Handle callback queries (button clicks)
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
        const industry = getDisplayText(data);
        userData.industry = industry;

        // Edit current message to show selection WITHOUT keyboard
        await editMessage(
          chatId,
          messageId,
          `✅ *Industry Selected:* ${industry}\n\nChoose your project type:`,
          createKeyboard(projectTypes, "type")
        );
      } else if (data.startsWith("type_")) {
        const projectType = getDisplayText(data);
        userData.project_type = projectType;

        // Edit current message to show selection WITHOUT keyboard
        await editMessage(
          chatId,
          messageId,
          `✅ *Project Type Selected:* ${projectType}\n\nChoose your tech stack:`,
          createKeyboard(techStacks, "tech")
        );
      } else if (data.startsWith("tech_")) {
        const techStack = getDisplayText(data);
        userData.tech_stack = techStack;

        if (techStack === "Custom") {
          // Edit current message to show selection and ask for custom input
          await editMessage(
            chatId,
            messageId,
            `✅ *Tech Stack Selected:* Custom\n\nPlease enter your custom tech stack:`
          );
        } else {
          // Edit current message to show final selection and remove keyboard
          await editMessage(
            chatId,
            messageId,
            `🎯 *All Selections Complete!*\n\n• *Industry:* ${
              userData.industry || "Random"
            }\n• *Project Type:* ${
              userData.project_type || "Random"
            }\n• *Tech Stack:* ${techStack}\n\nGenerating your capstone idea...`
          );

          const industry = userData.industry || "Random";
          const projectType = userData.project_type || "Random";

          const idea = await generateCapstoneIdea(
            industry,
            projectType,
            techStack
          );

          // Send final idea in a new message - WITHOUT the "Based on your selections" section
          await sendMessage(chatId, `💡 *Capstone Project Idea*\n\n${idea}`);

          userDataStore.delete(userId);
        }
      }

      // Handle regular messages
    } else if (update.message) {
      const message = update.message;
      const chatId = message.chat.id;
      const userId = message.from.id;
      const text = message.text || "";

      if (text === "/start") {
        await sendMessage(
          chatId,
          "🚀 *Welcome to Capstone Idea Generator!*\n\nLet's create an amazing project idea. Start by selecting an industry:",
          createKeyboard(industries, "industry")
        );
      } else if (userDataStore.has(userId)) {
        const userData = userDataStore.get(userId)!;

        // Handle custom tech stack input
        if (userData.tech_stack === "Custom" && text && text !== "/start") {
          const customTechStack = text.trim();
          const industry = userData.industry || "Random";
          const projectType = userData.project_type || "Random";

          await sendMessage(
            chatId,
            `🎯 *All Selections Complete!*\n\n• *Industry:* ${industry}\n• *Project Type:* ${projectType}\n• *Tech Stack:* ${customTechStack}\n\nGenerating your capstone idea...`
          );

          const idea = await generateCapstoneIdea(
            industry,
            projectType,
            customTechStack
          );

          // Send final idea - WITHOUT the "Based on your selections" section
          await sendMessage(chatId, `💡 *Capstone Project Idea*\n\n${idea}`);

          userDataStore.delete(userId);
        } else if (text === "/start") {
          // Restart process
          await sendMessage(
            chatId,
            "Let's start over! Select an industry:",
            createKeyboard(industries, "industry")
          );
          userDataStore.delete(userId);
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
