import Link from "next/link";

export default function NotFound() {
  const botUsername = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.replace(
    /^@/,
    ""
  );
  const telegramUrl = botUsername
    ? `https://t.me/${botUsername}`
    : "https://github.com/jomadlcrz/Telegram-AI-Capstone-Idea-Generator";

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-6 text-zinc-100 font-sans">
      <main className="w-full max-w-md text-center">
        <p className="font-mono text-xs font-semibold text-sky-400">404</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-100">
          Page not found
        </h1>
        <p className="mt-3 text-sm leading-6 text-zinc-400">
          The page you requested does not exist. Head back to the home page or
          open the bot directly in Telegram.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-sky-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-sky-400"
          >
            Back to Home
          </Link>
          <a
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-zinc-800/80 bg-zinc-900/70 px-6 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100"
          >
            Open Bot in Telegram
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      </main>
    </div>
  );
}
