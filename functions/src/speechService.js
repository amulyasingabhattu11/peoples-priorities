/**
 * speechService.js
 * Wrapper for Google Cloud Speech-to-Text API.
 * Transcribes audio files stored in Firebase Storage.
 */

const { SpeechClient } = require("@google-cloud/speech");
const client = new SpeechClient();

/**
 * Transcribe an audio file from a GCS URI.
 * @param {string} gcsUri  e.g. "gs://your-bucket/audio/uuid.mp3"
 * @param {string} languageCode  BCP-47 code, e.g. "hi-IN", "mr-IN", "en-IN"
 * @returns {Promise<string>} transcript text
 */
async function transcribeAudio(gcsUri, languageCode = "hi-IN") {
  const audio = { uri: gcsUri };

  const config = {
    encoding: "MP3",
    sampleRateHertz: 16000,
    languageCode,
    // Try additional Indian language variants as alternatives
    alternativeLanguageCodes: ["hi-IN", "mr-IN", "ta-IN", "te-IN", "kn-IN", "en-IN"],
    enableAutomaticPunctuation: true,
    model: "latest_long"
  };

  const request = { audio, config };

  try {
    // Use longRunningRecognize for files > 1 min
    const [operation] = await client.longRunningRecognize(request);
    const [response] = await operation.promise();

    const transcript = response.results
      .map(r => r.alternatives[0]?.transcript || "")
      .join(" ")
      .trim();

    const detectedLanguage = response.results[0]?.languageCode || languageCode;

    return { transcript, detectedLanguage };
  } catch (err) {
    console.error("Speech-to-Text error:", err.message);
    // Non-fatal — return empty so the submission still processes via text
    return { transcript: "", detectedLanguage: languageCode };
  }
}

module.exports = { transcribeAudio };
