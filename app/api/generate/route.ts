import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export async function POST(req: NextRequest) {
  const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

  if (!GEMINI_API_KEY) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY not configured" },
      { status: 500 }
    );
  }

  try {
    const { industry, projectType, techStack } = await req.json();

    const prompt = `
Generate a creative capstone project idea in Markdown format.

- Industry: ${industry}
- Project Type: ${projectType}
- Tech Stack: ${techStack}

Output format:
# PROJECT TITLE

## Description
Provide 3-5 sentences explaining the project.

## Target Users
- List 3-5 bullet points.

## Key Features
- List 5-8 bullet points.

Do not include instructions or extra labels. Only output the final structured idea in Markdown.
`;

    const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
    
    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash-exp",
      contents: prompt,
    });

    const idea = response.text?.trim() || "No idea generated.";

    return NextResponse.json({ idea });
  } catch (error) {
    console.error("Generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate idea" },
      { status: 500 }
    );
  }
}