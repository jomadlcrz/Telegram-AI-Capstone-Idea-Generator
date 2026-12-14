import fs from "node:fs";
import path from "node:path";

function loadEnvFile(filename) {
  const fullPath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;

  const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const token = process.env.TELEGRAM_TOKEN;
const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
const mode = process.argv[2] || "setup";

if (!token) {
  console.error("Missing TELEGRAM_TOKEN in environment or .env.local");
  process.exit(1);
}

const API_BASE = `https://api.telegram.org/bot${token}`;

const BOT_COMMANDS = [
  { command: "start", description: "Pick an industry, project type, and tech stack" },
  { command: "random", description: "Get a random capstone idea right away" },
  { command: "saved", description: "View your saved capstone ideas" },
  { command: "help", description: "Show commands and available actions" },
  { command: "cancel", description: "Cancel pending custom stack or refinement input" },
];

async function callTelegram(method, payload) {
  const res = await fetch(`${API_BASE}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload ?? {}),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(
      `Telegram ${method} failed: ${data.description || res.statusText}`
    );
  }
  return data.result;
}

async function runInfo() {
  const [me, webhook, commands] = await Promise.all([
    callTelegram("getMe"),
    callTelegram("getWebhookInfo"),
    callTelegram("getMyCommands"),
  ]);

  console.log("Bot:", `@${me.username} (id: ${me.id})`);
  console.log("Webhook URL:", webhook.url || "(not set)");
  console.log("Pending updates:", webhook.pending_update_count ?? 0);
  if (webhook.last_error_message) {
    console.log("Last webhook error:", webhook.last_error_message);
  }
  console.log(
    "Commands:",
    commands.length > 0
      ? commands.map((c) => `/${c.command}`).join(", ")
      : "(none)"
  );
}

async function runSetup() {
  const rawUrl = process.argv[3] || process.env.WEBHOOK_URL;
  if (!rawUrl) {
    console.error(
      "Provide your deployment URL via argument or WEBHOOK_URL env var.\n" +
        "Example: npm run bot:setup -- https://your-app.vercel.app"
    );
    process.exit(1);
  }

  const normalized = rawUrl.replace(/\/+$/, "");
  const webhookUrl = normalized.endsWith("/api/telegram")
    ? normalized
    : `${normalized}/api/telegram`;

  const payload = {
    url: webhookUrl,
    allowed_updates: ["message", "callback_query"],
  };

  if (webhookSecret) {
    payload.secret_token = webhookSecret;
  } else {
    console.warn(
      "Warning: TELEGRAM_WEBHOOK_SECRET is not set. Set it for production webhook verification."
    );
  }

  await callTelegram("setWebhook", payload);
  console.log(`Webhook registered: ${webhookUrl}`);

  await callTelegram("setMyCommands", { commands: BOT_COMMANDS });
  console.log("Bot commands registered.");

  await runInfo();
}

try {
  if (mode === "info") {
    await runInfo();
  } else if (mode === "setup") {
    await runSetup();
  } else {
    console.error(`Unknown mode "${mode}". Use "setup" or "info".`);
    process.exit(1);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
