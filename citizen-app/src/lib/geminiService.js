/**
 * geminiService.js — client-side Gemini API calls (no Cloud Functions needed)
 * Uses @google/generative-ai directly from the browser.
 */

import { GoogleGenerativeAI } from "@google/generative-ai";

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const genAI = new GoogleGenerativeAI(API_KEY);

const CATEGORIES = [
  "education", "health", "roads", "water", "sanitation",
  "employment", "agriculture", "electricity", "housing", "other"
];

/**
 * Classify a citizen submission.
 * Returns { category, sub_tags, urgency_score, extracted_location, summary_one_line }
 */
export async function classifySubmission(description) {
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

  const prompt = `You are an AI assistant helping classify citizen development requests for an MP's office in India.

Given the following citizen submission, extract:
1. category: one of [${CATEGORIES.join(", ")}]
2. sub_tags: array of 1–3 specific sub-issues (e.g. ["drainage_overflow", "sanitation_gap"])
3. urgency_score: integer 1–5 (5 = safety-critical / immediate need)
4. extracted_location: village or ward name mentioned in text (null if not found)
5. summary_one_line: one sentence summary in English

Submission text: "${description.replace(/"/g, "'")}"

Respond ONLY with valid JSON matching this exact schema (no markdown, no explanation):
{"category":"","sub_tags":[],"urgency_score":3,"extracted_location":null,"summary_one_line":""}`;

  try {
    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    const clean = text.replace(/^```json?\n?/, "").replace(/\n?```$/, "");
    const parsed = JSON.parse(clean);

    if (!CATEGORIES.includes(parsed.category)) parsed.category = "other";
    parsed.urgency_score = Math.min(5, Math.max(1, parseInt(parsed.urgency_score) || 3));
    return parsed;
  } catch (err) {
    console.error("Gemini classification error:", err);
    // Fallback — don't block the submission
    return {
      category: "other",
      sub_tags: [],
      urgency_score: 3,
      extracted_location: null,
      summary_one_line: description.substring(0, 120)
    };
  }
}

/**
 * Generate a text embedding vector for cluster deduplication.
 */
export async function generateEmbedding(text) {
  try {
    const model = genAI.getGenerativeModel({ model: "text-embedding-004" });
    const result = await model.embedContent(text);
    return result.embedding.values; // float[]
  } catch (err) {
    console.error("Embedding error:", err);
    return null;
  }
}

/**
 * Generate a cluster summary from an array of individual summaries.
 */
export async function generateClusterSummary({ count, ward, summaries, urgency_score }) {
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

  const summariesText = summaries
    .slice(0, 20)
    .map((s, i) => `${i + 1}. ${s}`)
    .join("\n");

  const urgencyNote = urgency_score >= 4 ? "This is marked as urgent / safety-critical." : "";

  const prompt = `You are summarizing a group of ${count} citizen submissions for an MP's office in India.
All submissions relate to the same issue in ${ward}. ${urgencyNote}

Individual summaries:
${summariesText}

Write a 2–3 sentence plain-English summary that states what the issue is, how many people are affected, and why it is urgent if applicable.
Respond with just the summary text, no markdown.`;

  try {
    const result = await model.generateContent(prompt);
    return result.response.text().trim();
  } catch (err) {
    console.error("Cluster summary error:", err);
    return summaries[0] || "Community development request.";
  }
}

/**
 * Cosine similarity between two float arrays.
 */
export function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
