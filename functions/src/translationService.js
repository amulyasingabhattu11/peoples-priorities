/**
 * translationService.js
 * Wrapper for Google Cloud Translation API v3.
 * Detects language and translates to English for AI processing.
 */

const { TranslationServiceClient } = require("@google-cloud/translate");
const client = new TranslationServiceClient();

const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT;
const LOCATION = "global";

/**
 * Detect language of a text string.
 * @param {string} text
 * @returns {Promise<string>} BCP-47 language code e.g. "hi", "mr", "en"
 */
async function detectLanguage(text) {
  try {
    const [response] = await client.detectLanguage({
      parent: `projects/${PROJECT_ID}/locations/${LOCATION}`,
      content: text
    });
    const top = response.languages?.[0];
    return top?.languageCode || "en";
  } catch (err) {
    console.error("Language detection error:", err.message);
    return "en";
  }
}

/**
 * Translate text to English.
 * @param {string} text
 * @param {string} sourceLanguage  BCP-47 source language (optional; auto-detected if omitted)
 * @returns {Promise<{translatedText: string, sourceLanguage: string}>}
 */
async function translateToEnglish(text, sourceLanguage = null) {
  // Skip if already English
  const src = sourceLanguage || (await detectLanguage(text));
  if (src === "en") {
    return { translatedText: text, sourceLanguage: "en" };
  }

  try {
    const [response] = await client.translateText({
      parent: `projects/${PROJECT_ID}/locations/${LOCATION}`,
      contents: [text],
      mimeType: "text/plain",
      sourceLanguageCode: src,
      targetLanguageCode: "en"
    });

    const translatedText = response.translations?.[0]?.translatedText || text;
    return { translatedText, sourceLanguage: src };
  } catch (err) {
    console.error("Translation error:", err.message);
    return { translatedText: text, sourceLanguage: src };
  }
}

module.exports = { detectLanguage, translateToEnglish };
