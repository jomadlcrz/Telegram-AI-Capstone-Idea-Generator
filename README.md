# Telegram AI Capstone Idea Generator

A serverless Next.js Telegram bot powered by **Google Gemini (`gemini-2.5-flash`)** for BSIT and BSCS students. Generate capstone project ideas, Chapter 1 Statement of the Problem starters, normalized 3NF database schemas, and Markdown files directly inside Telegram.

## Features

- **Stateless 3-Step Flow:** Pick from 14 industries, 10 project types, and 13 tech stacks (or type a custom stack) using 2-column inline buttons with Back navigation. State lives in `callback_data` and `force_reply` prompts so serverless cold starts do not break the flow.
- **Anti-Repetition Engine:** Combines stateless previous-title exclusion on Regenerate, a per-user recent-titles ring buffer, 12 rotating problem-focus angles, and anti-cliché system rules to prevent repeated ideas.
- **Structured AI Output:** Uses Gemini JSON schema output and escaped Telegram HTML formatting (with automatic plain-text fallback) so special characters never break messages.
- **Post-Generation Actions:**
  - `Regenerate`: Get a fresh idea with the same filters
  - `Refine Idea`: Adjust the current idea using your own feedback (for example, simplifying scope or changing the target setting)
  - `Save Idea`: Bookmark any brief so you can revisit, expand, refine, or export it later with `/saved`
  - `Expand Proposal`: Draft Statement of the Problem, General and Specific Objectives, Scope and Limitations, and Significance of the Study
  - `Architecture & DB`: Generate system components, 3NF database tables, and core API endpoints
  - `Export as .md`: Download any brief, proposal, or schema as a Markdown file in Telegram
- **Quick Commands:** `/start`, `/random`, `/saved`, `/help`, `/cancel`.
- **Reliability, Database & Security:** Optional **Turso (libSQL / SQLite)** persistence (`@libsql/client`) with automatic in-memory fallback for global 15-second cooldowns, daily per-user AI quotas (`DAILY_AI_LIMIT`, refunded on AI failure), `update_id` deduplication, persistent multi-step state, cross-session anti-repetition, and `/saved` bookmarks. Also includes optional **GroqCloud** automatic fallback (`openai/gpt-oss-120b` -> `qwen/qwen3.8-27b` -> `openai/gpt-oss-20b`) when Gemini rate-limits or fails, constant-time (`timingSafeEqual`) webhook auth, fail-closed production auth (`503`), prompt-injection sanitization, group-chat spam protection, 256 KB body cap, and HTTP security headers.
- **SEO & WCAG 2.1 AA Landing Page:** Includes `robots.txt`, `sitemap.xml`, `SoftwareApplication` / `HowTo` / `FAQPage` / `VideoObject` JSON-LD, accessible mobile menu, and 0 KB client JS.

## Tech Stack

- [Next.js 16 (App Router)](https://nextjs.org/) & TypeScript
- [Tailwind CSS v4](https://tailwindcss.com/)
- [`@google/genai`](https://www.npmjs.com/package/@google/genai) (`gemini-2.5-flash`)
- [Turso (`@libsql/client`)](https://turso.tech/) (libSQL / SQLite with automatic in-memory fallback)
- Telegram Bot API (Webhooks)

## Getting Started

**Prerequisites:** Node.js 22+ and npm.

### 1. Create a Telegram bot with @BotFather

1. Open [@BotFather](https://t.me/BotFather) in Telegram and send `/newbot`.
2. Choose a display name (for example, `AI Capstone Idea Generator`) and a username ending in `bot` (for example, `my_capstone_idea_bot`).
3. Copy the HTTP API token BotFather gives you. This goes into `TELEGRAM_TOKEN`.
4. (Optional) Customize your bot profile by sending `/mybots`, selecting your bot, and opening **Edit Bot**:
   - **Edit About:** `Free AI capstone idea generator for BSIT and BSCS students. Get project briefs, Chapter 1 starters, and 3NF schemas.`
   - **Edit Description:** `Generate BSIT and BSCS capstone project ideas in seconds. Pick your industry, project type, and tech stack (or type a custom stack) to get problem statements, UN SDG matches, Chapter 1 starters, 3NF database schemas, and Markdown files.`
   - **Edit Botpic:** Upload a square avatar image for your bot.
   - **Edit Commands:** Paste the list below (or skip this step, since `npm run bot:setup` registers commands automatically):
     ```text
     start - Pick an industry, project type, and tech stack
     random - Get a random capstone idea right away
     saved - View your saved capstone ideas
     help - Show commands and available actions
     cancel - Cancel pending custom stack or refinement input
     ```

### 2. Clone and install dependencies

```bash
git clone https://github.com/jomadlcrz/Telegram-AI-Capstone-Idea-Generator.git
cd Telegram-AI-Capstone-Idea-Generator
npm install
```

### 3. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your values (get `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey) and generate any random string for `TELEGRAM_WEBHOOK_SECRET`):

```env
TELEGRAM_TOKEN=your_telegram_bot_token
GEMINI_API_KEY=your_gemini_api_key
GROQ_API_KEY=your_groq_api_key
TELEGRAM_WEBHOOK_SECRET=your_random_webhook_secret
NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=your_bot_username
NEXT_PUBLIC_SITE_URL=https://your-app.vercel.app
TURSO_DATABASE_URL=libsql://your-db-your-org.turso.io
TURSO_AUTH_TOKEN=your_turso_auth_token
DAILY_AI_LIMIT=25
```

If using Turso, initialize the 3NF schema once:

```bash
npm run db:init
```

### 4. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the landing page.

## Telegram Webhook Setup

Deploy the project (for example, on Vercel), add the same environment variables in your host's settings (`TELEGRAM_WEBHOOK_SECRET` is required in production), then register the webhook, secret token, and bot commands with one command:

```bash
npm run bot:setup -- https://<your-domain>
```

Check your live bot and webhook status anytime:

```bash
npm run bot:info
```

Verify your deployment health endpoint:

```bash
curl https://<your-domain>/api/telegram
```

### Local Webhook Testing (Optional)

Telegram requires a public HTTPS URL for webhooks and will not accept `http://localhost:3000`. To test the bot against your local `npm run dev` server, expose port `3000` by choosing **one** of the options below (you only need one):

- **Option A (VS Code Dev Tunnels / Port Forwarding):** Open the **Ports** tab in VS Code, forward port `3000`, and set **Port Visibility** to **Public** (required so Telegram `POST` requests are not blocked by sign-in). Copy the generated `https://*.devtunnels.ms` URL.
- **Option B (Cloudflare Tunnel, no account needed):**
  ```bash
  cloudflared tunnel --url http://localhost:3000
  ```
- **Option C (ngrok):**
  ```bash
  ngrok http 3000
  ```

Then point Telegram to the HTTPS URL from your chosen tunnel:

```bash
npm run bot:setup -- https://<your-tunnel-url>
```

When you finish local testing, re-run `npm run bot:setup -- https://<your-production-domain>` so Telegram points back to your live deployment.

## Testing

Run the unit test suite:

```bash
npm test
```

## Project Structure

- `app/api/telegram/route.ts`: Telegram webhook (`POST`) and health check (`GET`) handler
- `lib/capstone-options.ts`: Industry, project type, and tech stack options plus 2-column inline keyboards
- `lib/telegram.ts`: Telegram Bot API client (`HTML` mode, plain-text fallback, timeouts, `answerCallbackQuery`, `sendChatAction`, `sendDocument`)
- `lib/ai.ts`: Multi-provider AI client (Gemini primary + automatic GroqCloud fallback chain), safety settings, retry/timeout budgets, prompt-injection hardening, anti-repetition engine, and idea refinement
- `lib/formatters.ts`: HTML formatters, input/title sanitizers, AI payload validators, title extractor, and Markdown export builder
- `lib/db.ts` & `lib/bot-store.ts`: Turso (`@libsql/client`) singleton and repository layer with automatic in-memory fallback for quotas, deduplication, pending inputs, history, and `/saved` bookmarks
- `db/schema.sql` & `scripts/init-db.mjs`: 3NF SQLite/libSQL schema and one-command initializer (`npm run db:init`)
- `scripts/setup-webhook.mjs`: One-command Telegram webhook and command menu setup
- `tests/bot.test.ts`: Unit tests for keyboards, HTML escaping, sanitization, title extraction, and Markdown export
- `app/page.tsx`, `app/not-found.tsx`, `app/robots.ts`, `app/sitemap.ts`: SEO-optimized, WCAG 2.1 AA landing page and crawl routes
- `global.d.ts`: TypeScript declaration for CSS side-effect imports
