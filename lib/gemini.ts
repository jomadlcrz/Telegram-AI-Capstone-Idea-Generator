import { GoogleGenAI, Type } from "@google/genai";
import {
  type ArchitectureAndSchema,
  type CapstoneIdea,
  type ExpandedProposal,
  buildExportMarkdown,
  formatArchitectureHtml,
  formatCapstoneIdeaHtml,
  formatExpandedProposalHtml,
} from "./formatters";

export {
  type ArchitectureAndSchema,
  type CapstoneIdea,
  type ExpandedProposal,
  buildExportMarkdown,
  formatArchitectureHtml,
  formatCapstoneIdeaHtml,
  formatExpandedProposalHtml,
};

const MODEL_NAME = "gemini-2.5-flash";

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }
  return new GoogleGenAI({ apiKey });
}

function isTransientError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes("429") ||
    msg.includes("503") ||
    msg.includes("500") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("UNAVAILABLE") ||
    msg.toLowerCase().includes("timeout") ||
    msg.toLowerCase().includes("fetch failed")
  );
}

async function withRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (retries > 0 && isTransientError(error)) {
      await new Promise((resolve) => setTimeout(resolve, 800));
      return withRetry(fn, retries - 1);
    }
    throw error;
  }
}

export async function generateCapstoneIdea(
  industry: string,
  projectType: string,
  techStack: string
): Promise<CapstoneIdea | null> {
  const prompt = `Generate a practical, innovative, and thesis-worthy IT/CS capstone project idea.

Constraints:
- Industry: ${industry}
- Project Type: ${projectType}
- Preferred Tech Stack: ${techStack}

Guidelines:
- Make the title concise and memorable without colons ":".
- Ground the problem statement in a real, specific pain point.
- Align with one specific UN Sustainable Development Goal (e.g., "SDG 4 - Quality Education").
- Difficulty should include a realistic level and student team timeline (e.g., "Intermediate (3-4 months, 3-4 students)").
- Keep bullet points crisp and actionable so the result reads well on mobile Telegram.`;

  try {
    const ai = getAiClient();
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              tagline: { type: Type.STRING },
              problemStatement: { type: Type.STRING },
              description: { type: Type.STRING },
              unSdg: { type: Type.STRING },
              difficulty: { type: Type.STRING },
              techStack: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              targetUsers: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              keyFeatures: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              suggestedResources: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              "title",
              "tagline",
              "problemStatement",
              "description",
              "unSdg",
              "difficulty",
              "techStack",
              "targetUsers",
              "keyFeatures",
              "suggestedResources",
            ],
          },
        },
      })
    );

    const raw = response.text?.trim();
    if (!raw) return null;
    return JSON.parse(raw) as CapstoneIdea;
  } catch (error) {
    console.error("Gemini generateCapstoneIdea error:", error);
    return null;
  }
}

export async function expandCapstoneProposal(
  ideaContext: string
): Promise<ExpandedProposal | null> {
  const prompt = `Based on the following capstone project idea, write a concise Chapter 1 Proposal Starter suitable for an undergraduate BSIT/BSCS capstone paper.

Capstone Idea:
${ideaContext}

Keep each point clear, academic, and concise so it fits comfortably in a Telegram message.`;

  try {
    const ai = getAiClient();
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              generalProblem: { type: Type.STRING },
              specificProblems: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              generalObjective: { type: Type.STRING },
              specificObjectives: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              scope: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              limitations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              significance: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              "generalProblem",
              "specificProblems",
              "generalObjective",
              "specificObjectives",
              "scope",
              "limitations",
              "significance",
            ],
          },
        },
      })
    );

    const raw = response.text?.trim();
    if (!raw) return null;
    return JSON.parse(raw) as ExpandedProposal;
  } catch (error) {
    console.error("Gemini expandCapstoneProposal error:", error);
    return null;
  }
}

export async function generateArchitectureAndSchema(
  ideaContext: string
): Promise<ArchitectureAndSchema | null> {
  const prompt = `Based on the following capstone project idea, design a clean, practical system architecture and normalized (3NF) database schema starter.

Capstone Idea:
${ideaContext}

Guidelines:
- Keep it concise and practical for a student capstone team.
- Provide 4-6 core database tables with their primary purpose and key fields.
- Provide 4-6 core API endpoints or system modules.`;

  try {
    const ai = getAiClient();
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              architectureOverview: { type: Type.STRING },
              components: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              tables: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    purpose: { type: Type.STRING },
                    keyFields: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ["name", "purpose", "keyFields"],
                },
              },
              coreEndpoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              "architectureOverview",
              "components",
              "tables",
              "coreEndpoints",
            ],
          },
        },
      })
    );

    const raw = response.text?.trim();
    if (!raw) return null;
    return JSON.parse(raw) as ArchitectureAndSchema;
  } catch (error) {
    console.error("Gemini generateArchitectureAndSchema error:", error);
    return null;
  }
}
