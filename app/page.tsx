import {
  INDUSTRIES,
  PROJECT_TYPES,
  TECH_STACKS,
} from "@/lib/capstone-options";

const HOW_TO_STEPS = [
  {
    name: "Start the bot in Telegram",
    text: "Send /start to pick an industry, project type, and preset or custom tech stack—or send /random for an immediate brief.",
  },
  {
    name: "Review or regenerate your brief",
    text: "Check the generated problem statement, UN SDG alignment, feasibility timeline, and recommended stack. Tap Regenerate to get another variation with the same filters.",
  },
  {
    name: "Expand into Chapter 1, 3NF schema, and export",
    text: "Tap Expand Proposal for Statement of the Problem and Objectives, Architecture & DB for normalized 3NF tables, and Export as .md to download a Markdown file.",
  },
];

const FAQS = [
  {
    question: "Is the Telegram AI Capstone Idea Generator free to use?",
    answer:
      "Yes. Open the bot in Telegram to generate BSIT and BSCS capstone ideas, Chapter 1 proposal starters, 3NF database schemas, and Markdown exports at no cost. A 15-second cooldown applies between AI generations.",
  },
  {
    question: "Who is this capstone idea generator built for?",
    answer:
      "It is built for undergraduate BSIT, BSCS, Information Systems, and Computer Engineering students preparing for title defense, as well as capstone advisers reviewing project scopes.",
  },
  {
    question: "Can I use a custom tech stack not listed in the presets?",
    answer:
      "Yes. Choose Custom in Step 3 of /start and reply with any framework or hardware—such as Supabase, Vue, Go, Raspberry Pi, or Unity—to tailor the generated project brief.",
  },
  {
    question: "Does the bot generate Chapter 1 SOPs and database schemas?",
    answer:
      "Yes. Tap Expand Proposal under any generated idea for Statement of the Problem, General and Specific Objectives, Scope and Limitations, and Significance of the Study, or tap Architecture & DB for normalized 3NF tables and API endpoints.",
  },
  {
    question: "How do I export a capstone idea to Markdown?",
    answer:
      "Tap Export as .md under any generated brief, Chapter 1 proposal starter, or architecture output to receive a formatted Markdown file directly in Telegram for Notion, VS Code, GitHub, or Google Docs.",
  },
];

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
    { cmd: "/random", desc: "Generate a surprise capstone brief in one tap" },
    { cmd: "/help", desc: "View commands and post-generation actions" },
    { cmd: "/cancel", desc: "Cancel custom tech stack input" },
  ];

  const industryList = INDUSTRIES.filter((i) => i.value !== "Random").map(
    (i) => i.value
  );
  const projectTypeList = PROJECT_TYPES.filter((p) => p.value !== "Random").map(
    (p) => p.value
  );
  const techStackList = TECH_STACKS.filter(
    (t) => t.value !== "Random" && t.value !== "Custom"
  ).map((t) => t.value);

  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://telegram-ai-capstone-idea-generator.vercel.app"
  ).replace(/\/+$/, "");

  const softwareJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "AI Capstone Idea Generator for Telegram",
    applicationCategory: "EducationalApplication",
    operatingSystem: "Telegram, Web, Android, iOS, Windows, macOS",
    url: siteUrl,
    description:
      "Free Telegram bot that helps BSIT and BSCS students generate structured capstone project ideas, Chapter 1 proposal starters, 3NF database schemas, UN SDG alignment, and Markdown exports.",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    featureList: [
      `${industryList.length} industry categories and ${projectTypeList.length} project types`,
      `${techStackList.length} preset tech stacks plus custom stack input`,
      "UN Sustainable Development Goal (SDG) alignment",
      "Chapter 1 Statement of the Problem and Objectives generator",
      "Normalized 3NF database schema and API endpoint starter",
      "One-tap Markdown (.md) document export in Telegram",
    ],
    author: {
      "@type": "Person",
      name: "jomadlcrz",
      url: "https://github.com/jomadlcrz",
    },
  };

  const howToJsonLd = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: "How to generate a BSIT or BSCS capstone project idea in Telegram",
    description:
      "Generate a thesis-ready capstone brief, Chapter 1 proposal starter, 3NF database schema, and Markdown file in three steps using Telegram.",
    step: HOW_TO_STEPS.map((s, idx) => ({
      "@type": "HowToStep",
      position: idx + 1,
      name: s.name,
      text: s.text,
    })),
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };

  const videoJsonLd = {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: "AI Capstone Idea Generator Telegram Bot Walkthrough",
    description:
      "Walkthrough showing how to generate a BSIT or BSCS capstone project brief, Chapter 1 proposal starter, 3NF database schema, and Markdown export inside Telegram.",
    thumbnailUrl: ["https://i.ytimg.com/vi/b1Ym8mT1_Ac/maxresdefault.jpg"],
    embedUrl: "https://www.youtube.com/embed/b1Ym8mT1_Ac",
    contentUrl: "https://youtu.be/b1Ym8mT1_Ac",
    uploadDate: "2026-12-13",
    duration: "PT23S",
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-sky-500/30">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-sky-500 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-zinc-950"
      >
        Skip to main content
      </a>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(howToJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(videoJsonLd) }}
      />

      <div className="mx-auto max-w-6xl px-6 py-10 sm:py-16">
        {/* Clean Header */}
        <header className="flex items-center justify-between border-b border-zinc-800/80 pb-6">
          <a
            href="#main-content"
            className="rounded-md py-2 text-sm font-semibold tracking-tight text-white"
          >
            AI Capstone Idea Generator
          </a>

          {/* Desktop Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-xs font-medium text-zinc-300 sm:flex"
          >
            <a
              href="#how-it-works"
              className="rounded-md py-2 transition-colors hover:text-white"
            >
              How It Works
            </a>
            <a
              href="#categories"
              className="rounded-md py-2 transition-colors hover:text-white"
            >
              Categories
            </a>
            <a
              href="#faq"
              className="rounded-md py-2 transition-colors hover:text-white"
            >
              FAQ
            </a>
            <a
              href="https://github.com/jomadlcrz/Telegram-AI-Capstone-Idea-Generator"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md py-2 transition-colors hover:text-white"
            >
              GitHub
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </nav>

          {/* Mobile Menu (zero-JS accessible disclosure) */}
          <details className="group relative sm:hidden">
            <summary className="flex min-h-11 cursor-pointer select-none list-none items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:text-white [&::-webkit-details-marker]:hidden">
              <span>Menu</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                className="h-3.5 w-3.5 text-zinc-300 transition-transform group-open:rotate-90"
              >
                <path
                  d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            </summary>
            <nav
              aria-label="Mobile navigation"
              className="absolute right-0 z-30 mt-2 w-48 rounded-xl border border-zinc-800 bg-zinc-900 p-1.5 shadow-2xl shadow-black/70"
            >
              <a
                href="#how-it-works"
                className="flex min-h-11 items-center rounded-lg px-3 text-sm text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
              >
                How It Works
              </a>
              <a
                href="#categories"
                className="flex min-h-11 items-center rounded-lg px-3 text-sm text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
              >
                Categories
              </a>
              <a
                href="#faq"
                className="flex min-h-11 items-center rounded-lg px-3 text-sm text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
              >
                FAQ
              </a>
              <a
                href="https://github.com/jomadlcrz/Telegram-AI-Capstone-Idea-Generator"
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 items-center rounded-lg px-3 text-sm text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
              >
                GitHub
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </nav>
          </details>
        </header>

        <main id="main-content" tabIndex={-1} className="focus:outline-none">
          {/* Hero */}
          <section
            aria-labelledby="hero-heading"
            className="mt-14 grid gap-12 lg:grid-cols-12 lg:items-start"
          >
            <div className="lg:col-span-6">
              <h1
                id="hero-heading"
                className="text-4xl font-semibold tracking-tight text-white sm:text-5xl sm:leading-[1.08]"
              >
                AI Capstone Idea Generator for Telegram
              </h1>

              <p className="mt-5 max-w-[54ch] text-base leading-7 text-zinc-400">
                Generate thesis-ready BSIT and BSCS capstone project ideas in
                Telegram. Pick your industry, project type, and tech stack to
                get structured briefs with problem statements, UN SDG alignment,
                Chapter 1 proposal starters, 3NF database schemas, and Markdown
                exports.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href={telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-sky-400"
                >
                  {botUsername
                    ? "Open Bot in Telegram"
                    : "View Setup on GitHub"}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
                <a
                  href="https://github.com/jomadlcrz/Telegram-AI-Capstone-Idea-Generator"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-5 py-2.5 text-sm font-medium text-zinc-100 transition-colors hover:border-zinc-500 hover:bg-zinc-800"
                >
                  Source Code
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </div>

              {/* Bot Commands */}
              <div className="mt-10 border-t border-zinc-800/80 pt-6">
                <h2 className="text-xs font-medium text-zinc-400">
                  Telegram Commands
                </h2>
                <dl className="mt-3 space-y-2.5 text-sm">
                  {commands.map((item) => (
                    <div
                      key={item.cmd}
                      className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-4"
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

            {/* YouTube Embedded Walkthrough Player */}
            <aside
              aria-label="Telegram bot walkthrough video"
              className="lg:col-span-6"
            >
              <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
                <iframe
                  src="https://www.youtube-nocookie.com/embed/b1Ym8mT1_Ac?rel=0&modestbranding=1"
                  title="AI Capstone Idea Generator for Telegram Walkthrough"
                  loading="lazy"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="aspect-video w-full border-0"
                />
              </div>
            </aside>
          </section>

          {/* How It Works (Open 3-step sequence — no generic SaaS cards) */}
          <section
            id="how-it-works"
            aria-labelledby="how-heading"
            className="mt-20 border-t border-zinc-800/80 pt-14"
          >
            <h2
              id="how-heading"
              className="text-xl font-semibold tracking-tight text-white"
            >
              How to Generate a Capstone Idea
            </h2>

            <ol className="mt-8 grid gap-10 md:grid-cols-3">
              {HOW_TO_STEPS.map((step, index) => (
                <li key={step.name} className="space-y-2">
                  <span className="font-mono text-xs font-semibold text-sky-400">
                    Step {index + 1}
                  </span>
                  <h3 className="text-base font-semibold text-white">
                    {step.name}
                  </h3>
                  <p className="text-sm leading-6 text-zinc-400">{step.text}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* Supported Capstone Categories (Crawlable SEO Directory) */}
          <section
            id="categories"
            aria-labelledby="categories-heading"
            className="mt-20 border-t border-zinc-800/80 pt-14"
          >
            <h2
              id="categories-heading"
              className="text-xl font-semibold tracking-tight text-white"
            >
              Supported Industries, Project Types &amp; Tech Stacks
            </h2>

            <div className="mt-6 divide-y divide-zinc-800/80 rounded-2xl border border-zinc-800/80 bg-zinc-900/30">
              <div className="grid gap-4 p-5 sm:grid-cols-12 sm:items-start sm:p-6">
                <div className="sm:col-span-3">
                  <h3 className="text-sm font-medium text-white">Industries</h3>
                  <p className="mt-0.5 font-mono text-xs text-zinc-400">
                    {industryList.length} options
                  </p>
                </div>
                <ul className="flex flex-wrap gap-2 sm:col-span-9">
                  {industryList.map((item) => (
                    <li
                      key={item}
                      className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 ring-1 ring-zinc-800"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="grid gap-4 p-5 sm:grid-cols-12 sm:items-start sm:p-6">
                <div className="sm:col-span-3">
                  <h3 className="text-sm font-medium text-white">
                    Project Types
                  </h3>
                  <p className="mt-0.5 font-mono text-xs text-zinc-400">
                    {projectTypeList.length} options
                  </p>
                </div>
                <ul className="flex flex-wrap gap-2 sm:col-span-9">
                  {projectTypeList.map((item) => (
                    <li
                      key={item}
                      className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 ring-1 ring-zinc-800"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="grid gap-4 p-5 sm:grid-cols-12 sm:items-start sm:p-6">
                <div className="sm:col-span-3">
                  <h3 className="text-sm font-medium text-white">
                    Tech Stacks
                  </h3>
                  <p className="mt-0.5 font-mono text-xs text-zinc-400">
                    {techStackList.length} + custom
                  </p>
                </div>
                <ul className="flex flex-wrap gap-2 sm:col-span-9">
                  {techStackList.map((item) => (
                    <li
                      key={item}
                      className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 ring-1 ring-zinc-800"
                    >
                      {item}
                    </li>
                  ))}
                  <li className="rounded-lg bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-300 ring-1 ring-sky-500/20">
                    + Custom Stack
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* Single-Column FAQ Section (Matches FAQPage JSON-LD) */}
          <section
            id="faq"
            aria-labelledby="faq-heading"
            className="mt-20 border-t border-zinc-800/80 pt-14"
          >
            <h2
              id="faq-heading"
              className="text-xl font-semibold tracking-tight text-white"
            >
              Frequently Asked Questions
            </h2>
            <div className="mt-6 space-y-3">
              {FAQS.map((faq) => (
                <details
                  key={faq.question}
                  className="group rounded-2xl border border-zinc-800 bg-zinc-900/40 px-5 py-4 transition-colors hover:border-zinc-700"
                >
                  <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-3 py-1 text-sm font-medium text-white [&::-webkit-details-marker]:hidden">
                    <span>{faq.question}</span>
                    <span
                      aria-hidden="true"
                      className="font-mono text-sky-400 transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 max-w-3xl text-sm leading-6 text-zinc-300">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </section>
        </main>

        {/* Footer */}
        <footer className="mt-20 flex flex-col items-center justify-between gap-2 border-t border-zinc-800/80 pt-6 text-xs text-zinc-400 sm:flex-row">
          <p>Open-source Telegram AI Capstone Idea Generator</p>
          <p>
            Developed by{" "}
            <a
              href="https://github.com/jomadlcrz"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-sm py-1 text-zinc-200 underline decoration-zinc-600 underline-offset-4 hover:text-white"
            >
              jomadlcrz
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        </footer>
      </div>
    </div>
  );
}
