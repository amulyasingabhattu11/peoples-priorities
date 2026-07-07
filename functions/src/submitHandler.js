/**
 * submitHandler.js
 * POST /api/submit — receives citizen intake form data, writes to Firestore.
 * Processes multipart/form-data (text fields + optional audio/photo files).
 */

const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const { v4: uuidv4 } = require("uuid");

const db = getFirestore();
const storage = getStorage();

function generateTrackingId() {
  const year = new Date().getFullYear();
  const suffix = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `PP-${year}-${suffix}`;
}

async function handleSubmit(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    // Parse body — Cloud Functions v2 parses JSON automatically
    // For multipart, client should send JSON body with base64 encoded files
    const body = req.body || {};

    const {
      name, phone, ward_village, category,
      description, lat, lng, consent,
      voice_note_base64, voice_note_mime,
      photo_base64, photo_mime
    } = body;

    // Validate required fields
    if (!consent || consent !== "true") {
      return res.status(400).json({ error: "Consent is required" });
    }
    if (!description && !voice_note_base64) {
      return res.status(400).json({ error: "At least a description or voice note is required" });
    }

    const submissionId = uuidv4();
    const trackingId = generateTrackingId();
    const bucket = storage.bucket();

    let voiceNoteUrl = null;
    let photoUrl = null;

    // Upload voice note if provided
    if (voice_note_base64) {
      const audioBuffer = Buffer.from(voice_note_base64, "base64");
      const mime = voice_note_mime || "audio/mpeg";
      const ext = mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : "mp3";
      const audioPath = `audio/${submissionId}.${ext}`;
      const file = bucket.file(audioPath);
      await file.save(audioBuffer, { metadata: { contentType: mime } });
      voiceNoteUrl = `gs://${bucket.name}/${audioPath}`;
    }

    // Upload photo if provided
    if (photo_base64) {
      const photoBuffer = Buffer.from(photo_base64, "base64");
      const mime = photo_mime || "image/jpeg";
      const ext = mime.includes("png") ? "png" : "jpg";
      const photoPath = `photos/${submissionId}.${ext}`;
      const file = bucket.file(photoPath);
      await file.save(photoBuffer, { metadata: { contentType: mime } });
      photoUrl = `gs://${bucket.name}/${photoPath}`;
    }

    // Build submission document
    const submission = {
      id: submissionId,
      tracking_id: trackingId,
      name: name || null,
      // Phone: in production, encrypt this value
      phone: phone || null,
      ward_village: ward_village || null,
      category: category || null, // will be overridden by AI
      description_original: description || "",
      description_translated: null,
      voice_note_url: voiceNoteUrl,
      photo_url: photoUrl,
      location: (lat && lng) ? { lat: parseFloat(lat), lng: parseFloat(lng) } : null,
      urgency_score: null,
      cluster_id: null,
      status: "pending_processing",
      consent_given: true,
      created_at: FieldValue.serverTimestamp(),
      processed_at: null
    };

    await db.collection("submissions").doc(submissionId).set(submission);

    return res.status(201).json({
      tracking_id: trackingId,
      submission_id: submissionId,
      status: "received",
      message: "Your submission has been received. Use your tracking ID to check status."
    });

  } catch (err) {
    console.error("Submit handler error:", err);
    return res.status(500).json({ error: "Internal server error. Please try again." });
  }
}

module.exports = { handleSubmit };
