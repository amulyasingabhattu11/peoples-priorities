/**
 * geminiService.js
 * Wrapper for all Gemini API calls: classification, summarization, embeddings.
 */

const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const CATEGORIES = [
  "education", "health", "roads", "water", "sanitation",
  "employment", "agriculture", "electricity", "housing", "other"
];

/**
 * Classify a submission: returns category, sub_tags, urgency_score,
 * extracted_location, summary_one_line.
 */
async function classifySubmission(description) {
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

  const prompt = `You are an AI assistant helping classify citizen development requests for an MP's office in India.

Given the following citizen submission, extract:
1. category: one of [${CATEGORIES.join(", ")}]
2. sub_tags: array of 1–3 specific sub-issues (e.g. ["classroom_shortage", "teacher_vacancy"])
3. urgency_score: integer 1–5 (5 = safety-critical / immediate need)
4. extracted_location: village or ward name mentioned in text (null if not found)
5. summary_one_line: one sentence summary in English

Submission text: "${description.replace(/"/g, "'")}"

Respond ONLY with valid JSON matching this exact schema (no markdown, no explanation):
{"category":"","sub_tags":[],"urgency_score":0,"extracted_location":null,"summary_one_line":""}`;

  const result = await model.generateContent(prompt);
  const text = result.response.text().trim();

  // Strip markdown code fences if model adds them
  const clean = text.replace(/^```json?\n?/, "").replace(/\n?```$/, "");

  try {
    const parsed = JSON.parse(clean);
    // Validate category
    if (!CATEGORIES.includes(parsed.category)) parsed.category = "other";
    // Clamp urgency
    parsed.urgency_score = Math.min(5, Math.max(1, parseInt(parsed.urgency_score) || 3));
    return parsed;
  } catch (err) {
    console.error("Gemini classification parse error:", err, "Raw:", text);
    // Fallback
    return {
      category: "other",
      sub_tags: [],
      urgency_score: 3,
      extracted_location: null,
      summary_one_line: description.substring(0, 100)
    };
  }
}

/**
 * Generate a cluster summary from an array of individual summaries.
 */
async function generateClusterSummary({ count, ward, summaries, urgency_score }) {
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

  const summariesText = summaries
    .slice(0, 20) // limit context size
    .map((s, i) => `${i + 1}. ${s}`)
    .join("\n");

  const urgencyNote = urgency_score >= 4 ? "This is marked as urgent / safety-critical." : "";

  const prompt = `You are summarizing a group of ${count} citizen submissions for an MP's office.
All submissions relate to the same issue in ${ward}.
${urgencyNote}

Individual summaries:
${summariesText}

Write a 2–3 sentence plain-English summary that:
- States what the issue is
- How many people are affected
- Why it is urgent (if urgency_score >= 4)

Keep it factual. Do not make up statistics not provided. Respond with just the summary text.`;

  const result = await model.generateContent(prompt);
  return result.response.text().trim();
}

/**
 * Generate a text embedding vector for deduplication.
 * Uses the embedding-001 model (available via Gemini API).
 */
async function generateEmbedding(text) {
  const model = genAI.getGenerativeModel({ model: "text-embedding-004" });
  const result = await model.embedContent(text);
  return result.embedding.values; // float[]
}

/**
 * Cosine similarity between two vectors.
 */
function cosineSimilarity(a, b) {
  if (a.length !== b.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

module.exports = {
  classifySubmission,
  generateClusterSummary,
  generateEmbedding,
  cosineSimilarity
};
