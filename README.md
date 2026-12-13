# Telegram AI Capstone Idea Generator

A serverless Next.js Telegram bot powered by **Google Gemini (`gemini-2.5-flash`)** that helps IT & CS students generate thesis-ready capstone project ideas, complete with Chapter 1 proposal starters, 3NF database schemas, and Markdown export.

## Features

- **Stateless 3-Step Guided Wizard:** Select Industry, Project Type, and Tech Stack (or enter a custom stack) using compact 2-column inline keyboards with Back navigation—safe across serverless cold starts.
- **Structured AI Output:** Uses Gemini JSON schema output + escaped Telegram HTML formatting (with plain-text fallback) so messages never break on special characters.
- **Rich Capstone Details:** Every generated idea includes a Problem Statement, Overview, UN SDG alignment, Feasibility & Timeline, Recommended Tech Stack, Target Users, Key Features, and Suggested APIs/Datasets/Hardware.
- **Post-Generation Actions:**
  - `Regenerate` — Generate another idea with the same filters
  - `Expand Proposal` — Draft Statement of the Problem, Objectives, Scope & Limitations, and Significance of the Study
  - `Architecture & DB` — Generate system architecture components, 3NF database tables, and core endpoints
  - `Export as .md` — Download the idea as a Markdown file directly in Telegram
- **Quick Commands:** `/start`, `/random`, `/help`, `/cancel`.
- **Reliability & Security:** Verifies `x-telegram-bot-api-secret-token`, enforces a 15-second per-user AI cooldown, retries transient Gemini errors, and exposes a `GET /api/telegram` health check.

## Tech Stack

- [Next.js 16 (App Router)](https://nextjs.org/) & TypeScript
- [Tailwind CSS v4](https://tailwindcss.com/)
- [`@google/genai`](https://www.npmjs.com/package/@google/genai) (`gemini-2.5-flash`)
- Telegram Bot API (Webhooks)

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your values:

```env
TELEGRAM_TOKEN=your_telegram_bot_token
GEMINI_API_KEY=your_gemini_api_key
TELEGRAM_WEBHOOK_SECRET=your_random_webhook_secret
NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=your_bot_username
```

### 3. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the landing page.

## Telegram Webhook Setup

Deploy the project (e.g., on Vercel), then register the webhook, secret token, and bot commands with a single command:

```bash
npm run bot:setup -- https://<your-domain>
```

Inspect your live bot and webhook status anytime:

```bash
npm run bot:info
```

Verify your deployment health endpoint:

```bash
curl https://<your-domain>/api/telegram
```

## Testing

Run the unit test suite:

```bash
npm test
```

## Project Structure

- `app/api/telegram/route.ts` — Telegram webhook (`POST`) and health check (`GET`) handler
- `lib/capstone-options.ts` — Options lists, 2-column inline keyboards, and stateless `callback_data` helpers
- `lib/telegram.ts` — Telegram Bot API client (`HTML` mode, fallback, timeouts, `answerCallbackQuery`, `sendChatAction`, `sendDocument`)
- `lib/gemini.ts` — Structured Gemini generators with retry for ideas, Chapter 1 proposals, architecture/DB schemas, and `.md` export
- `scripts/setup-webhook.mjs` — One-command Telegram webhook and command menu setup
- `tests/bot.test.ts` — Unit tests for keyboards, HTML escaping, and Markdown export
- `app/page.tsx` — Landing page with Telegram preview and command reference
