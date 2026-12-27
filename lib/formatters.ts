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
 * Sanitizes free-text idea refinement feedback before embedding in AI prompts.
 */
export function sanitizeRefinementPrompt(input: string): string {
  return input
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\uFE0F/g, "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

function truncateCleanly(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const sliced = text.slice(0, maxLength);

  // Prefer ending at a complete sentence if one ends in the latter 40%
  const lastSentenceEnd = Math.max(
    sliced.lastIndexOf(". "),
    sliced.lastIndexOf("! "),
    sliced.lastIndexOf("? ")
  );
  if (lastSentenceEnd >= Math.floor(maxLength * 0.6)) {
    return sliced.slice(0, lastSentenceEnd + 1).trim();
  }

  // Otherwise trim to the last complete word
  const lastSpace = sliced.lastIndexOf(" ");
  if (lastSpace >= Math.floor(maxLength * 0.5)) {
    return sliced.slice(0, lastSpace).replace(/[,;:\-–—]+$/, "").trim();
  }

  return sliced.trim();
}

function sanitizeAiText(input: unknown, maxLength: number): string {
  if (typeof input !== "string") return "";
  const cleaned = input
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\uFE0F/g, "")
    .replace(/[*_`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return truncateCleanly(cleaned, maxLength);
}

function sanitizeAiList(
  input: unknown,
  maxItems: number,
  maxItemLength: number
): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of input) {
    const text = sanitizeAiText(item, maxItemLength).replace(/^[•\-–—\s]+/, "");
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(text);
    if (cleaned.length >= maxItems) break;
  }
  return cleaned;
}

export function sanitizeIdeaTitle(input: unknown): string {
  return sanitizeAiText(input, 120)
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .replace(/\s*:\s*/g, " - ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

const TITLE_STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "app",
  "application",
  "based",
  "for",
  "in",
  "of",
  "on",
  "platform",
  "project",
  "system",
  "the",
  "to",
  "tool",
  "with",
]);

function extractTitleTokens(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !TITLE_STOPWORDS.has(w))
  );
}

/**
 * Detects exact or near-duplicate capstone titles using normalized token overlap.
 */
export function isDuplicateIdeaTitle(
  candidate: string,
  existingTitles: string[]
): boolean {
  const normCandidate = candidate.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!normCandidate) return false;
  const candTokens = extractTitleTokens(candidate);

  for (const prev of existingTitles) {
    const normPrev = prev.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!normPrev) continue;
    if (normCandidate === normPrev) return true;

    const prevTokens = extractTitleTokens(prev);
    if (candTokens.size === 0 || prevTokens.size === 0) continue;

    let overlap = 0;
    for (const token of candTokens) {
      if (prevTokens.has(token)) overlap++;
    }
    const minSize = Math.min(candTokens.size, prevTokens.size);
    if (minSize >= 2 && overlap / minSize >= 0.6) {
      return true;
    }
  }
  return false;
}

export function validateAndNormalizeIdea(raw: unknown): CapstoneIdea | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const title = sanitizeIdeaTitle(obj.title);
  const tagline = sanitizeAiText(obj.tagline, 200);
  const problemStatement = sanitizeAiText(obj.problemStatement, 750);
  const description = sanitizeAiText(obj.description, 750);
  const unSdg = sanitizeAiText(obj.unSdg, 100);
  const difficulty = sanitizeAiText(obj.difficulty, 100);

  const techStack = sanitizeAiList(obj.techStack, 8, 60);
  const targetUsers = sanitizeAiList(obj.targetUsers, 6, 120);
  const keyFeatures = sanitizeAiList(obj.keyFeatures, 7, 180);
  const suggestedResources = sanitizeAiList(obj.suggestedResources, 5, 140);

  if (
    title.length < 4 ||
    !tagline ||
    !problemStatement ||
    !description ||
    !unSdg ||
    !difficulty ||
    techStack.length === 0 ||
    targetUsers.length === 0 ||
    keyFeatures.length === 0 ||
    suggestedResources.length === 0
  ) {
    return null;
  }

  return {
    title,
    tagline,
    problemStatement,
    description,
    unSdg,
    difficulty,
    techStack,
    targetUsers,
    keyFeatures,
    suggestedResources,
  };
}

export function validateAndNormalizeProposal(
  raw: unknown
): ExpandedProposal | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const generalProblem = sanitizeAiText(obj.generalProblem, 500);
  const specificProblems = sanitizeAiList(obj.specificProblems, 5, 220);
  const generalObjective = sanitizeAiText(obj.generalObjective, 500);
  const specificObjectives = sanitizeAiList(obj.specificObjectives, 5, 220);
  const scope = sanitizeAiList(obj.scope, 6, 200);
  const limitations = sanitizeAiList(obj.limitations, 5, 200);
  const significance = sanitizeAiList(obj.significance, 5, 200);

  if (
    !generalProblem ||
    specificProblems.length === 0 ||
    !generalObjective ||
    specificObjectives.length === 0 ||
    scope.length === 0 ||
    limitations.length === 0 ||
    significance.length === 0
  ) {
    return null;
  }

  return {
    generalProblem,
    specificProblems,
    generalObjective,
    specificObjectives,
    scope,
    limitations,
    significance,
  };
}

export function validateAndNormalizeArchitecture(
  raw: unknown
): ArchitectureAndSchema | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const architectureOverview = sanitizeAiText(obj.architectureOverview, 600);
  const components = sanitizeAiList(obj.components, 8, 160);
  const coreEndpoints = sanitizeAiList(obj.coreEndpoints, 8, 140);

  const rawTables = Array.isArray(obj.tables) ? obj.tables : [];
  const tables: ArchitectureAndSchema["tables"] = [];
  for (const item of rawTables) {
    if (!item || typeof item !== "object") continue;
    const t = item as Record<string, unknown>;
    const name = sanitizeAiText(t.name, 60)
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_");
    const purpose = sanitizeAiText(t.purpose, 160);
    const keyFields = sanitizeAiList(t.keyFields, 10, 60);
    if (!name || !purpose || keyFields.length === 0) continue;
    tables.push({ name, purpose, keyFields });
    if (tables.length >= 8) break;
  }

  if (
    !architectureOverview ||
    components.length === 0 ||
    tables.length === 0 ||
    coreEndpoints.length === 0
  ) {
    return null;
  }

  return {
    architectureOverview,
    components,
    tables,
    coreEndpoints,
  };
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
    `<blockquote>${escapeHtml(idea.tagline)}</blockquote>`,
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
  let currentSection = "";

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
      currentSection = line;
      mdLines.push(`## ${line}`);
      continue;
    }

    if (line.startsWith("• ")) {
      const item = line.slice(2);
      if (currentSection === "Suggested Database Tables (3NF)") {
        const sepIdx = item.indexOf(" — ");
        if (sepIdx > 0) {
          const tableName = item.slice(0, sepIdx).trim();
          const purpose = item.slice(sepIdx + 3).trim();
          mdLines.push(`- \`${tableName}\` — ${purpose}`);
          continue;
        }
      }
      if (currentSection === "Core API Endpoints / Modules") {
        mdLines.push(`- \`${item}\``);
        continue;
      }
      mdLines.push(`- ${item}`);
      continue;
    }

    if (line.startsWith("Fields:")) {
      mdLines.push(`  - *Fields:* \`${line.slice("Fields:".length).trim()}\``);
      continue;
    }

    if (line.startsWith("UN SDG:")) {
      const [label, ...rest] = line.split(":");
      mdLines.push(`**${label}:** ${rest.join(":").trim()}  `);
      continue;
    }

    if (line.startsWith("Feasibility:")) {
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
