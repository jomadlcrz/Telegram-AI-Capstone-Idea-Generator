import type { TelegramInlineKeyboardMarkup } from "./capstone-options";
export { escapeHtml } from "./formatters";

interface TelegramForceReplyMarkup {
  force_reply: true;
  input_field_placeholder?: string;
  selective?: boolean;
}

export type TelegramReplyMarkup =
  | TelegramInlineKeyboardMarkup
  | TelegramForceReplyMarkup;

export interface TelegramChat {
  id: number;
  type?: "private" | "group" | "supergroup" | "channel";
}

export interface TelegramMessage {
  message_id: number;
  chat: TelegramChat;
  from?: { id: number; first_name?: string; username?: string };
  text?: string;
  reply_to_message?: {
    message_id: number;
    text?: string;
  };
}

export interface TelegramCallbackQuery {
  id: string;
  from: { id: number; first_name?: string; username?: string };
  message?: {
    chat: TelegramChat;
    message_id: number;
    text?: string;
  };
  data?: string;
}

export interface TelegramUpdate {
  update_id?: number;
  callback_query?: TelegramCallbackQuery;
  message?: TelegramMessage;
}

const FOOTER_HTML =
  '\n\n— Developed by <a href="https://github.com/jomadlcrz">jomadlcrz</a>';

const TELEGRAM_MAX_MESSAGE_LENGTH = 4096;
const TELEGRAM_TIMEOUT_MS = 10_000;

function getTelegramApiUrl(): string {
  const token = process.env.TELEGRAM_TOKEN;
  if (!token) {
    throw new Error("TELEGRAM_TOKEN is not configured");
  }
  return `https://api.telegram.org/bot${token}`;
}

function stripHtmlTags(input: string): string {
  return input
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function clampText(text: string, suffix: string): string {
  const maxBody = TELEGRAM_MAX_MESSAGE_LENGTH - suffix.length - 20;
  if (text.length <= maxBody) {
    return text + suffix;
  }
  return text.slice(0, maxBody) + "…" + suffix;
}

async function callTelegramApi(
  method: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status: number; description?: string }> {
  try {
    const res = await fetch(`${getTelegramApiUrl()}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
    });

    if (res.ok) {
      return { ok: true, status: res.status };
    }

    let description = res.statusText;
    try {
      const errBody = (await res.json()) as { description?: string };
      if (errBody.description) {
        description = errBody.description;
      }
    } catch {
      // Ignore JSON parse failure on non-JSON error responses
    }

    // Ignore harmless Telegram "message is not modified" responses
    if (
      method === "editMessageText" &&
      description.toLowerCase().includes("message is not modified")
    ) {
      return { ok: true, status: res.status };
    }

    console.error(
      `Telegram API ${method} failed (${res.status}): ${description}`
    );
    return { ok: false, status: res.status, description };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (
      errorMessage.includes("Timeout") ||
      errorMessage.includes("timeout") ||
      errorMessage.includes("ConnectTimeout")
    ) {
      console.error(
        `Telegram API ${method} timeout - Telegram API is unreachable`,
        error
      );
    } else {
      console.error(`Telegram API ${method} error:`, error);
    }
    return { ok: false, status: 0, description: errorMessage };
  }
}

export async function sendMessage(
  chatId: number,
  htmlText: string,
  replyMarkup?: TelegramReplyMarkup,
  includeFooter = true
): Promise<void> {
  const suffix = includeFooter ? FOOTER_HTML : "";
  const text = clampText(htmlText, suffix);

  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  };

  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }

  const result = await callTelegramApi("sendMessage", payload);

  // Fallback to plain text if Telegram rejects HTML formatting
  if (!result.ok && result.status === 400) {
    const fallbackPayload: Record<string, unknown> = {
      chat_id: chatId,
      text: clampText(stripHtmlTags(htmlText), includeFooter ? "\n\n— Developed by jomadlcrz" : ""),
      disable_web_page_preview: true,
    };
    if (replyMarkup) {
      fallbackPayload.reply_markup = replyMarkup;
    }
    await callTelegramApi("sendMessage", fallbackPayload);
  }
}

export async function editMessage(
  chatId: number,
  messageId: number,
  htmlText: string,
  replyMarkup?: TelegramInlineKeyboardMarkup,
  includeFooter = true
): Promise<void> {
  const suffix = includeFooter ? FOOTER_HTML : "";
  const text = clampText(htmlText, suffix);

  const payload: Record<string, unknown> = {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  };

  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }

  const result = await callTelegramApi("editMessageText", payload);

  if (!result.ok && result.status === 400) {
    const fallbackPayload: Record<string, unknown> = {
      chat_id: chatId,
      message_id: messageId,
      text: clampText(stripHtmlTags(htmlText), includeFooter ? "\n\n— Developed by jomadlcrz" : ""),
      disable_web_page_preview: true,
    };
    if (replyMarkup) {
      fallbackPayload.reply_markup = replyMarkup;
    }
    await callTelegramApi("editMessageText", fallbackPayload);
  }
}

export async function answerCallbackQuery(
  callbackQueryId: string,
  text?: string,
  showAlert = false
): Promise<void> {
  const payload: Record<string, unknown> = {
    callback_query_id: callbackQueryId,
  };
  if (text) {
    payload.text = text;
  }
  if (showAlert) {
    payload.show_alert = true;
  }
  await callTelegramApi("answerCallbackQuery", payload);
}

export async function sendChatAction(
  chatId: number,
  action: "typing" | "upload_document" = "typing"
): Promise<void> {
  await callTelegramApi("sendChatAction", {
    chat_id: chatId,
    action,
  });
}

export async function sendDocument(
  chatId: number,
  filename: string,
  content: string,
  caption?: string
): Promise<void> {
  try {
    const formData = new FormData();
    formData.append("chat_id", String(chatId));
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    formData.append("document", blob, filename);
    if (caption) {
      formData.append("caption", caption);
      formData.append("parse_mode", "HTML");
    }

    const res = await fetch(`${getTelegramApiUrl()}/sendDocument`, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error(`Telegram sendDocument failed (${res.status}): ${errText}`);
    }
  } catch (error) {
    console.error("Telegram sendDocument error:", error);
  }
}
