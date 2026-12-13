export default function Home() {
  const botUsername = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.replace(
    /^@/,
    ""
  );
  const telegramUrl = botUsername
    ? `https://t.me/${botUsername}`
    : "https://github.com/jomadlcrz/Telegram-AI-Capstone-Idea-Generator";

  const commands = [
    { cmd: "/start", desc: "Launch the 3-step guided idea wizard" },
    { cmd: "/random", desc: "Generate a surprise idea in one tap" },
    { cmd: "/help", desc: "View commands and post-generation actions" },
    { cmd: "/cancel", desc: "Cancel custom tech stack input" },
  ];

  const features = [
    {
      title: "3-Step Guided Wizard",
      desc: "Pick your industry, project type, and preferred (or custom) tech stack with compact 2-column buttons and Back navigation.",
    },
    {
      title: "Chapter 1 & DB Schema Starters",
      desc: "Expand any generated idea into SOP questions, Objectives, Scope & Limitations, or a 3NF database schema and API blueprint.",
    },
    {
      title: "Instant Markdown Export",
      desc: "Download any idea directly in Telegram as a clean .md file ready for your thesis notes, Notion, or GitHub repository.",
    },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-sky-500/30">
      <div className="mx-auto max-w-6xl px-6 py-12 sm:py-20">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-zinc-800/80 pb-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 font-mono text-xs font-bold text-sky-300 ring-1 ring-sky-400/30">
              AI
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">
                Capstone Idea Generator
              </p>
              <p className="text-xs text-zinc-400">
                Telegram Bot · Gemini 2.5 Flash
              </p>
            </div>
          </div>
          <a
            href="https://github.com/jomadlcrz"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-medium text-zinc-400 transition-colors hover:text-white"
          >
            @jomadlcrz
          </a>
        </header>

        {/* Hero */}
        <main className="mt-14 grid gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/20 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
              Stateless Next.js Webhook · Structured AI Output
            </div>

            <h1 className="mt-6 text-4xl font-semibold tracking-tight text-white sm:text-5xl sm:leading-[1.1]">
              Thesis-ready capstone ideas, right inside Telegram.
            </h1>

            <p className="mt-5 text-base leading-7 text-zinc-400">
              Stop staring at a blank proposal doc. Pick an industry, project
              type, and tech stack to get structured ideas with problem
              statements, UN SDG alignment, feasibility timelines, Chapter 1
              starters, and 3NF database schemas.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-sky-400"
              >
                {botUsername ? "Open Bot in Telegram" : "View Setup on GitHub"}
                <span aria-hidden="true">→</span>
              </a>
              <a
                href="https://github.com/jomadlcrz"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900/70 px-5 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-900"
              >
                GitHub Profile
              </a>
            </div>

            {/* Commands */}
            <div className="mt-10 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Bot Commands
              </p>
              <dl className="mt-3 space-y-2.5 text-sm">
                {commands.map((item) => (
                  <div
                    key={item.cmd}
                    className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3"
                  >
                    <dt className="font-mono text-xs font-semibold text-sky-400 sm:w-20">
                      {item.cmd}
                    </dt>
                    <dd className="text-zinc-300">{item.desc}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          {/* Telegram Message Preview */}
          <div className="lg:col-span-6">
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-5 shadow-2xl shadow-black/50">
              <div className="mb-4 flex items-center justify-between border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500/20 font-mono text-xs font-semibold text-sky-300">
                    TG
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">
                      Capstone Idea Bot
                    </p>
                    <p className="text-[11px] text-sky-400">bot</p>
                  </div>
                </div>
                <span className="rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-400">
                  Preview
                </span>
              </div>

              <div className="rounded-2xl rounded-tl-sm bg-zinc-950/90 p-4 text-sm leading-relaxed text-zinc-200 ring-1 ring-zinc-800/80">
                <p className="font-semibold text-white">
                  AgriPulse Crop Advisory
                </p>
                <p className="mt-0.5 text-xs italic text-zinc-400">
                  Offline-first mobile diagnostics and hyperlocal irrigation
                  alerts for smallholder farmers.
                </p>

                <div className="mt-3 space-y-2.5 text-xs text-zinc-300">
                  <div>
                    <p className="font-semibold text-zinc-100">
                      Problem Statement
                    </p>
                    <p className="mt-0.5 text-zinc-400">
                      Smallholder farmers lose up to 30% of seasonal yield due
                      to late pest detection and unreliable weather advisories
                      in low-connectivity rural areas.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300 ring-1 ring-emerald-500/20">
                      SDG 2 — Zero Hunger
                    </span>
                    <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300 ring-1 ring-amber-500/20">
                      Intermediate (3–4 mos)
                    </span>
                  </div>

                  <div>
                    <p className="font-semibold text-zinc-100">
                      Recommended Tech Stack
                    </p>
                    <p className="mt-0.5 text-zinc-400">
                      • Flutter · TensorFlow Lite · FastAPI · PostgreSQL
                    </p>
                  </div>
                </div>
              </div>

              {/* Inline Keyboard Mock */}
              <div className="mt-2.5 space-y-1.5 text-center text-xs font-medium text-zinc-200">
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="rounded-xl bg-zinc-800/90 py-2">
                    Regenerate
                  </div>
                  <div className="rounded-xl bg-zinc-800/90 py-2">
                    Start Over
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="rounded-xl bg-zinc-800/90 py-2">
                    Expand Proposal
                  </div>
                  <div className="rounded-xl bg-zinc-800/90 py-2">
                    Architecture &amp; DB
                  </div>
                </div>
                <div className="rounded-xl bg-zinc-800/90 py-2">
                  Export as .md
                </div>
              </div>
            </div>
          </div>
        </main>

        {/* Features */}
        <section className="mt-20 grid gap-5 sm:grid-cols-3">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="rounded-2xl border border-zinc-800/80 bg-zinc-900/30 p-6"
            >
              <h2 className="text-base font-semibold text-white">
                {feature.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-zinc-400">
                {feature.desc}
              </p>
            </div>
          ))}
        </section>

        {/* Footer */}
        <footer className="mt-20 flex flex-col items-center justify-between gap-2 border-t border-zinc-800/80 pt-6 text-xs text-zinc-500 sm:flex-row">
          <p>
            Webhook endpoint:{" "}
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-300">
              /api/telegram
            </code>
          </p>
          <p>
            Developed by{" "}
            <a
              href="https://github.com/jomadlcrz"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-white"
            >
              jomadlcrz
            </a>
          </p>
        </footer>
      </div>
    </div>
  );
}
