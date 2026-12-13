export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Sanitizes free-text custom tech stack input to strip control characters,
 * newlines, and XML/HTML angle brackets before embedding in AI prompts.
 */
export function sanitizeCustomTech(input: string): string {
  return input
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

/**
 * Extracts the project title from the first non-empty line of a generated
 * Telegram idea message so Regenerate can exclude it statelessly.
 */
export function extractTitleFromMessage(messageText?: string): string | null {
  if (!messageText) return null;
  const firstLine = messageText
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!firstLine) return null;
  if (
    firstLine.startsWith("Chapter 1 Proposal Starter") ||
    firstLine.startsWith("System Architecture")
  ) {
    return null;
  }
  return firstLine.slice(0, 120);
}

export interface CapstoneIdea {
  title: string;
  tagline: string;
  problemStatement: string;
  description: string;
  unSdg: string;
  difficulty: string;
  techStack: string[];
  targetUsers: string[];
  keyFeatures: string[];
  suggestedResources: string[];
}

export interface ExpandedProposal {
  generalProblem: string;
  specificProblems: string[];
  generalObjective: string;
  specificObjectives: string[];
  scope: string[];
  limitations: string[];
  significance: string[];
}

export interface ArchitectureAndSchema {
  architectureOverview: string;
  components: string[];
  tables: Array<{
    name: string;
    purpose: string;
    keyFields: string[];
  }>;
  coreEndpoints: string[];
}

export function formatCapstoneIdeaHtml(idea: CapstoneIdea): string {
  const bullets = (items: string[]) =>
    items.map((item) => `• ${escapeHtml(item)}`).join("\n");

  return [
    `<b>${escapeHtml(idea.title)}</b>`,
    `<i>${escapeHtml(idea.tagline)}</i>`,
    ``,
    `<b>Problem Statement</b>`,
    escapeHtml(idea.problemStatement),
    ``,
    `<b>Overview</b>`,
    escapeHtml(idea.description),
    ``,
    `<b>UN SDG:</b> ${escapeHtml(idea.unSdg)}`,
    `<b>Feasibility:</b> ${escapeHtml(idea.difficulty)}`,
    ``,
    `<b>Recommended Tech Stack</b>`,
    bullets(idea.techStack),
    ``,
    `<b>Target Users</b>`,
    bullets(idea.targetUsers),
    ``,
    `<b>Key Features</b>`,
    bullets(idea.keyFeatures),
    ``,
    `<b>Suggested APIs / Datasets / Hardware</b>`,
    bullets(idea.suggestedResources),
  ].join("\n");
}

export function formatExpandedProposalHtml(proposal: ExpandedProposal): string {
  const numbered = (items: string[]) =>
    items.map((item, idx) => `${idx + 1}. ${escapeHtml(item)}`).join("\n");
  const bullets = (items: string[]) =>
    items.map((item) => `• ${escapeHtml(item)}`).join("\n");

  return [
    `<b>Chapter 1 Proposal Starter</b>`,
    ``,
    `<b>Statement of the Problem</b>`,
    escapeHtml(proposal.generalProblem),
    numbered(proposal.specificProblems),
    ``,
    `<b>General Objective</b>`,
    escapeHtml(proposal.generalObjective),
    ``,
    `<b>Specific Objectives</b>`,
    numbered(proposal.specificObjectives),
    ``,
    `<b>Scope</b>`,
    bullets(proposal.scope),
    ``,
    `<b>Limitations</b>`,
    bullets(proposal.limitations),
    ``,
    `<b>Significance of the Study</b>`,
    bullets(proposal.significance),
  ].join("\n");
}

export function formatArchitectureHtml(arch: ArchitectureAndSchema): string {
  const components = arch.components
    .map((c) => `• ${escapeHtml(c)}`)
    .join("\n");

  const tables = arch.tables
    .map(
      (t) =>
        `• <code>${escapeHtml(t.name)}</code> — ${escapeHtml(t.purpose)}\n  <i>Fields:</i> <code>${escapeHtml(t.keyFields.join(", "))}</code>`
    )
    .join("\n");

  const endpoints = arch.coreEndpoints
    .map((e) => `• <code>${escapeHtml(e)}</code>`)
    .join("\n");

  return [
    `<b>System Architecture &amp; Database Schema</b>`,
    ``,
    `<b>Architecture Overview</b>`,
    escapeHtml(arch.architectureOverview),
    ``,
    `<b>Key Components</b>`,
    components,
    ``,
    `<b>Suggested Database Tables (3NF)</b>`,
    tables,
    ``,
    `<b>Core API Endpoints / Modules</b>`,
    endpoints,
  ].join("\n");
}

/**
 * Converts a Telegram plain-text capstone idea, proposal, or architecture message
 * into a clean Markdown document for export via sendDocument.
 */
export function buildExportMarkdown(messageText: string): {
  filename: string;
  markdown: string;
} {
  const cleaned = messageText
    .replace(/\n*— Developed by jomadlcrz\s*$/i, "")
    .trim();

  const lines = cleaned.split("\n");
  const firstLine = (lines[0] || "Capstone Project Idea").trim();

  const slug =
    firstLine
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "capstone-idea";

  const headingLabels = new Set([
    "Problem Statement",
    "Overview",
    "Recommended Tech Stack",
    "Target Users",
    "Key Features",
    "Suggested APIs / Datasets / Hardware",
    "Statement of the Problem",
    "General Objective",
    "Specific Objectives",
    "Scope",
    "Limitations",
    "Significance of the Study",
    "Architecture Overview",
    "Key Components",
    "Suggested Database Tables (3NF)",
    "Core API Endpoints / Modules",
  ]);

  const mdLines: string[] = [`# ${firstLine}`, ""];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      mdLines.push("");
      continue;
    }

    if (i === 1 && !headingLabels.has(line)) {
      mdLines.push(`> ${line}`);
      continue;
    }

    if (headingLabels.has(line)) {
      mdLines.push(`## ${line}`);
      continue;
    }

    if (line.startsWith("• ")) {
      mdLines.push(`- ${line.slice(2)}`);
      continue;
    }

    if (line.startsWith("Fields:")) {
      mdLines.push(`  - **Fields:** \`${line.slice("Fields:".length).trim()}\``);
      continue;
    }

    if (line.startsWith("UN SDG:") || line.startsWith("Feasibility:")) {
      const [label, ...rest] = line.split(":");
      mdLines.push(`**${label}:** ${rest.join(":").trim()}`);
      continue;
    }

    mdLines.push(line);
  }

  mdLines.push(
    "",
    "---",
    "_Generated by AI Capstone Idea Generator (https://github.com/jomadlcrz)_",
    ""
  );

  return {
    filename: `${slug}.md`,
    markdown: mdLines.join("\n"),
  };
}
