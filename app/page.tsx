import {
  INDUSTRIES,
  PROJECT_TYPES,
  TECH_STACKS,
} from "@/lib/capstone-options";

const HOW_TO_STEPS = [
  {
    name: "Start the bot in Telegram",
    text: "Send /start to pick an industry, project type, and preset or custom tech stack, or send /random for an immediate brief.",
  },
  {
    name: "Review, refine, or regenerate your brief",
    text: "Read the problem statement, UN SDG match, timeline, and recommended stack. Tap Refine Idea to adjust it with your own feedback, or Regenerate for a fresh idea with the same filters.",
  },
  {
    name: "Expand into Chapter 1, 3NF schema, and export",
    text: "Tap Expand Proposal for Statement of the Problem and Objectives, Architecture & DB for 3NF tables, and Export as .md to download a Markdown file.",
  },
];

const FAQS = [
  {
    question: "Is the Telegram AI Capstone Idea Generator free to use?",
    answer:
      "Yes. Open the bot in Telegram to generate BSIT and BSCS capstone ideas, Chapter 1 starters, 3NF database schemas, and Markdown files for free. There is a 15-second cooldown between AI requests.",
  },
  {
    question: "Who is this capstone idea generator built for?",
    answer:
      "It is built for BSIT, BSCS, Information Systems, and Computer Engineering students preparing for title defense, plus capstone advisers looking for fresh project topics.",
  },
  {
    question: "Can I use a custom tech stack not listed in the presets?",
    answer:
      "Yes. Pick Custom in Step 3 of /start and reply with any framework or hardware (such as Supabase, Vue, Go, Raspberry Pi, or Unity) to get ideas built around your tools.",
  },
  {
    question: "Does the bot generate Chapter 1 SOPs and database schemas?",
    answer:
      "Yes. Tap Expand Proposal under any idea for Statement of the Problem, General and Specific Objectives, Scope and Limitations, and Significance of the Study. Tap Architecture & DB for 3NF tables and API endpoints.",
  },
  {
    question: "How do I export a capstone idea to Markdown?",
    answer:
      "Tap Export as .md under any generated brief, Chapter 1 starter, or architecture output to get a formatted Markdown file right in Telegram for Notion, VS Code, GitHub, or Google Docs.",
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
    { cmd: "/start", desc: "Pick an industry, project type, and tech stack" },
    { cmd: "/random", desc: "Generate a random capstone idea right away" },
    { cmd: "/saved", desc: "View your bookmarked capstone ideas" },
    { cmd: "/help", desc: "View commands and post-generation actions" },
    { cmd: "/cancel", desc: "Cancel pending custom stack or refinement input" },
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
      "Interactive Refine Idea feedback loop",
      "Bookmark and revisit ideas anytime with Save Idea and /saved",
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
      "Generate a structured capstone brief, Chapter 1 proposal starter, 3NF database schema, and Markdown file in three steps using Telegram.",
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
    thumbnailUrl: ["https://i.ytimg.com/vi/ou5it8VAUCs/maxresdefault.jpg"],
    embedUrl: "https://www.youtube.com/embed/ou5it8VAUCs",
    contentUrl: "https://youtu.be/ou5it8VAUCs",
    uploadDate: "2026-12-13T14:00:00+08:00",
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

      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-40 w-full border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
          {/* Brand Wordmark */}
          <a
            href="#main-content"
            className="rounded-lg py-1.5 text-sm font-semibold tracking-tight text-zinc-100 transition-colors hover:text-zinc-200"
          >
            AI Capstone Idea Generator
          </a>

          {/* Desktop Navigation with Interactive Commands Dropdown */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 md:flex"
          >
            <a
              href="#how-it-works"
              className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-400 transition-colors hover:bg-zinc-900/80 hover:text-zinc-100"
            >
              How It Works
            </a>
            <a
              href="#categories"
              className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-400 transition-colors hover:bg-zinc-900/80 hover:text-zinc-100"
            >
              Categories
            </a>
            <details className="group relative">
              <summary className="flex cursor-pointer select-none list-none items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-zinc-400 transition-colors hover:bg-zinc-900/80 hover:text-zinc-100 [&::-webkit-details-marker]:hidden">
                <span>Commands</span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  fill="none"
                  className="h-3.5 w-3.5 text-zinc-400 transition-transform duration-200 group-open:rotate-180"
                >
                  <path
                    d="M4 6l4 4 4-4"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </summary>
              <div className="absolute left-0 z-50 mt-2 w-72 rounded-xl border border-zinc-800/80 bg-zinc-950 p-2 shadow-2xl shadow-black/80">
                <ul className="space-y-1">
                  {commands.map((item) => (
                    <li
                      key={item.cmd}
                      className="rounded-lg px-3 py-2 transition-colors hover:bg-zinc-900"
                    >
                      <p className="font-mono text-xs font-semibold text-sky-400">
                        {item.cmd}
                      </p>
                      <p className="mt-0.5 text-xs leading-5 text-zinc-400">
                        {item.desc}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
            <a
              href="#faq"
              className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-400 transition-colors hover:bg-zinc-900/80 hover:text-zinc-100"
            >
              FAQ
            </a>
          </nav>

          {/* Desktop Right Actions */}
          <div className="hidden items-center gap-2 md:flex">
            <a
              href="https://github.com/jomadlcrz/Telegram-AI-Capstone-Idea-Generator"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-400 transition-colors hover:bg-zinc-900/80 hover:text-zinc-100"
            >
              GitHub
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            <a
              href={telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex min-h-10 items-center gap-1.5 rounded-full bg-sky-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-sky-400"
            >
              <span>{botUsername ? "Try Bot Free" : "Setup Bot"}</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
              >
                <path
                  d="M3.5 8h9m0 0L9 4.5M12.5 8L9 11.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>

          {/* Mobile Menu (zero-JS accessible disclosure) */}
          <details className="group relative md:hidden">
            <summary className="flex min-h-11 cursor-pointer select-none list-none items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/80 px-3 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:text-zinc-100 [&::-webkit-details-marker]:hidden">
              <span>Menu</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                className="h-3.5 w-3.5 text-zinc-400 group-open:hidden"
              >
                <path
                  d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                className="hidden h-3.5 w-3.5 text-zinc-200 group-open:block"
              >
                <path
                  d="M4 4l8 8M12 4l-8 8"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            </summary>
            <nav
              aria-label="Mobile navigation"
              className="absolute right-0 z-50 mt-2 w-56 rounded-xl border border-zinc-800/80 bg-zinc-950 p-2 shadow-2xl shadow-black/80"
            >
              <a
                href="#how-it-works"
                className="flex min-h-11 items-center rounded-lg px-3 text-sm text-zinc-300 transition-colors hover:bg-zinc-900 hover:text-zinc-100"
              >
                How It Works
              </a>
              <a
                href="#categories"
                className="flex min-h-11 items-center rounded-lg px-3 text-sm text-zinc-300 transition-colors hover:bg-zinc-900 hover:text-zinc-100"
              >
                Categories
              </a>
              <a
                href="#faq"
                className="flex min-h-11 items-center rounded-lg px-3 text-sm text-zinc-300 transition-colors hover:bg-zinc-900 hover:text-zinc-100"
              >
                FAQ
              </a>
              <a
                href="https://github.com/jomadlcrz/Telegram-AI-Capstone-Idea-Generator"
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 items-center rounded-lg px-3 text-sm text-zinc-300 transition-colors hover:bg-zinc-900 hover:text-zinc-100"
              >
                GitHub
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
              <div className="mt-1.5 border-t border-zinc-800/80 pt-2">
                <a
                  href={telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center justify-center rounded-full bg-sky-500 px-4 text-sm font-semibold text-zinc-950 transition-colors hover:bg-sky-400"
                >
                  {botUsername ? "Try Bot Free" : "Setup Bot"}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </div>
            </nav>
          </details>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 pb-16 pt-4">
        <main id="main-content" tabIndex={-1} className="focus:outline-none">
          {/* Centered Hero */}
          <section
            aria-labelledby="hero-heading"
            className="mx-auto mt-16 max-w-4xl text-center sm:mt-24"
          >
            <h1
              id="hero-heading"
              className="mx-auto max-w-3xl text-4xl font-semibold tracking-tight text-zinc-100 sm:text-6xl sm:leading-[1.06]"
            >
              AI Capstone Idea Generator for Telegram
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-zinc-400 sm:text-lg sm:leading-8">
              Generate BSIT and BSCS capstone project ideas in Telegram. Pick
              your industry, project type, and tech stack to get structured
              briefs with problem statements, UN SDG matches, Chapter 1
              starters, 3NF database schemas, and Markdown files.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-sky-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-sky-400"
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
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-zinc-800/80 bg-zinc-900/70 px-6 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100"
              >
                Source Code
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>

            {/* Centered YouTube Walkthrough */}
            <aside
              aria-label="Telegram bot walkthrough video"
              className="mt-12 sm:mt-16"
            >
              <div className="overflow-hidden rounded-2xl border border-zinc-800/80 bg-zinc-950 shadow-2xl shadow-black/50">
                <iframe
                  src="https://www.youtube-nocookie.com/embed/ou5it8VAUCs?rel=0&modestbranding=1"
                  title="AI Capstone Idea Generator for Telegram Walkthrough"
                  loading="lazy"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="aspect-video w-full border-0"
                />
              </div>
            </aside>

            {/* Bot Commands Strip */}
            <div className="mt-10 border-t border-zinc-800/80 pt-8 text-left">
              <h2 className="text-center font-mono text-xs font-medium uppercase tracking-wider text-zinc-400">
                Telegram Commands
              </h2>
              <dl className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
                {commands.map((item) => (
                  <div key={item.cmd} className="space-y-1">
                    <dt className="font-mono text-xs font-semibold text-sky-400">
                      {item.cmd}
                    </dt>
                    <dd className="text-sm leading-6 text-zinc-400">
                      {item.desc}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          {/* How It Works */}
          <section
            id="how-it-works"
            aria-labelledby="how-heading"
            className="mt-24 scroll-mt-20 border-t border-zinc-800/80 pt-20 sm:mt-28 sm:pt-24"
          >
            <h2
              id="how-heading"
              className="mx-auto max-w-2xl text-center text-3xl font-semibold tracking-tight text-zinc-100 sm:text-4xl"
            >
              How to Generate a Capstone Idea
            </h2>

            <ol className="mx-auto mt-14 grid max-w-5xl gap-10 md:grid-cols-3">
              {HOW_TO_STEPS.map((step, index) => (
                <li key={step.name} className="space-y-2.5">
                  <span className="font-mono text-xs font-semibold text-sky-400">
                    Step {index + 1}
                  </span>
                  <h3 className="text-base font-semibold text-zinc-100">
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
            className="mt-24 scroll-mt-20 border-t border-zinc-800/80 pt-20 sm:mt-28 sm:pt-24"
          >
            <h2
              id="categories-heading"
              className="mx-auto max-w-2xl text-center text-3xl font-semibold tracking-tight text-zinc-100 sm:text-4xl"
            >
              Supported Capstone Categories
            </h2>

            <div className="mx-auto mt-12 max-w-4xl divide-y divide-zinc-800/80 border-y border-zinc-800/80">
              <div className="grid gap-4 py-6 sm:grid-cols-12 sm:items-start">
                <div className="sm:col-span-3">
                  <h3 className="text-base font-semibold text-zinc-100">
                    Industries
                  </h3>
                  <p className="mt-0.5 font-mono text-xs text-zinc-400">
                    {industryList.length} options
                  </p>
                </div>
                <ul className="flex flex-wrap gap-2 sm:col-span-9">
                  {industryList.map((item) => (
                    <li
                      key={item}
                      className="rounded-lg bg-zinc-900/90 px-2.5 py-1 text-xs text-zinc-300 ring-1 ring-zinc-800/80"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="grid gap-4 py-6 sm:grid-cols-12 sm:items-start">
                <div className="sm:col-span-3">
                  <h3 className="text-base font-semibold text-zinc-100">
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
                      className="rounded-lg bg-zinc-900/90 px-2.5 py-1 text-xs text-zinc-300 ring-1 ring-zinc-800/80"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="grid gap-4 py-6 sm:grid-cols-12 sm:items-start">
                <div className="sm:col-span-3">
                  <h3 className="text-base font-semibold text-zinc-100">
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
                      className="rounded-lg bg-zinc-900/90 px-2.5 py-1 text-xs text-zinc-300 ring-1 ring-zinc-800/80"
                    >
                      {item}
                    </li>
                  ))}
                  <li className="rounded-lg bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-400 ring-1 ring-sky-500/20">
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
            className="mt-24 scroll-mt-20 border-t border-zinc-800/80 pt-20 sm:mt-28 sm:pt-24"
          >
            <h2
              id="faq-heading"
              className="mx-auto max-w-2xl text-center text-3xl font-semibold tracking-tight text-zinc-100 sm:text-4xl"
            >
              Frequently Asked Questions
            </h2>
            <div className="mx-auto mt-12 max-w-3xl divide-y divide-zinc-800/80 border-b border-zinc-800/80">
              {FAQS.map((faq) => (
                <details key={faq.question} className="group">
                  <summary className="flex w-full cursor-pointer select-none list-none items-center justify-between gap-4 py-6 text-base font-medium text-zinc-200 transition-colors hover:text-zinc-100 sm:text-lg [&::-webkit-details-marker]:hidden">
                    <span>{faq.question}</span>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      fill="none"
                      className="h-5 w-5 shrink-0 text-zinc-400 transition-transform duration-200 group-hover:text-zinc-200 group-open:rotate-45 group-open:text-zinc-200"
                    >
                      <path
                        d="M10 4v12M4 10h12"
                        stroke="currentColor"
                        strokeWidth="1.25"
                        strokeLinecap="round"
                      />
                    </svg>
                  </summary>
                  <p className="max-w-2xl pb-6 pr-8 text-sm leading-6 text-zinc-400">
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
              className="rounded-sm py-1 text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100"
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
