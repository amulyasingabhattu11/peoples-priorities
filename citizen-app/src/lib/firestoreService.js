/**
 * firestoreService.js — all Firestore operations for the citizen app.
 * Replaces Cloud Functions: submit, status check, cluster dedup logic.
 */

import {
  collection, doc, addDoc, getDoc, getDocs,
  query, where, orderBy, limit, updateDoc,
  serverTimestamp
} from "firebase/firestore";
import { db } from "../firebase.js";
import {
  classifySubmission,
  generateEmbedding,
  generateClusterSummary,
  cosineSimilarity
} from "./geminiService.js";

const DEDUP_THRESHOLD = 0.82;

/** Generate a human-readable tracking ID like PP-2026-AB3XY */
function generateTrackingId() {
  const year = new Date().getFullYear();
  const suffix = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `PP-${year}-${suffix}`;
}

/**
 * Submit a new citizen request.
 * Writes to Firestore, runs Gemini classification, and handles clustering.
 * Returns { tracking_id, submission_id }
 */
export async function submitRequest({
  name, phone, ward_village, category,
  description, lat, lng,
  voice_note_base64, voice_note_mime,
  photo_base64, photo_mime
}) {
  const trackingId = generateTrackingId();
  const now = serverTimestamp();

  // ── Step 1: Write submission to Firestore immediately ──────────────────────
  const submissionData = {
    tracking_id: trackingId,
    name: name || null,
    phone: phone || null,
    ward_village: ward_village || null,
    category: category || null,
    description_original: description || "",
    description_translated: null,
    location: (lat && lng) ? { lat: parseFloat(lat), lng: parseFloat(lng) } : null,
    voice_note_base64: voice_note_base64 || null,
    voice_note_mime: voice_note_mime || null,
    photo_base64: photo_base64 || null,
    photo_mime: photo_mime || null,
    urgency_score: null,
    cluster_id: null,
    status: "pending_processing",
    consent_given: true,
    created_at: now,
    processed_at: null
  };

  const submissionRef = await addDoc(collection(db, "submissions"), submissionData);
  const submissionId = submissionRef.id;

  // ── Step 2: AI classification + clustering (async, non-blocking for UX) ───
  // Fire and forget — citizen gets tracking ID immediately
  processSubmission(submissionId, submissionRef, submissionData).catch(err => {
    console.error("Background processing error:", err);
  });

  return { tracking_id: trackingId, submission_id: submissionId };
}

/**
 * Background: classify with Gemini, find/create cluster.
 */
async function processSubmission(submissionId, submissionRef, data) {
  const textToProcess = data.description_original || "";
  if (!textToProcess.trim()) {
    await updateDoc(submissionRef, { status: "error", error: "No text to process" });
    return;
  }

  // Classify with Gemini
  const classification = await classifySubmission(textToProcess);
  const { category, sub_tags, urgency_score, extracted_location, summary_one_line } = classification;

  // Resolve ward
  const ward = extracted_location || data.ward_village || "Unknown Ward";

  // Generate embedding for dedup
  const embedding = await generateEmbedding(textToProcess);

  // Find matching cluster
  let matchedClusterId = null;

  if (embedding) {
    const clustersSnap = await getDocs(
      query(
        collection(db, "clusters"),
        where("category", "==", category),
        limit(50)
      )
    );

    let bestSim = 0;
    for (const clusterDoc of clustersSnap.docs) {
      const clusterData = clusterDoc.data();
      if (!clusterData.embedding) continue;
      const sim = cosineSimilarity(embedding, clusterData.embedding);
      if (sim > DEDUP_THRESHOLD && sim > bestSim) {
        bestSim = sim;
        matchedClusterId = clusterDoc.id;
      }
    }
  }

  if (matchedClusterId) {
    // ── Add to existing cluster ────────────────────────────────────────────
    const clusterRef = doc(db, "clusters", matchedClusterId);
    const clusterSnap = await getDoc(clusterRef);
    const clusterData = clusterSnap.data();

    const newCount = (clusterData.citizen_count || 0) + 1;
    const newUrgency = ((clusterData.urgency_score || 3) * (newCount - 1) + urgency_score) / newCount;

    // Regenerate summary at milestone counts
    let newSummary = clusterData.summary;
    if ([5, 10, 25, 50].includes(newCount)) {
      const subSnap = await getDocs(
        query(collection(db, "submissions"), where("cluster_id", "==", matchedClusterId), limit(20))
      );
      const summaries = subSnap.docs.map(d => d.data().summary_one_line || "").filter(Boolean);
      summaries.push(summary_one_line);
      newSummary = await generateClusterSummary({
        count: newCount,
        ward: clusterData.ward || ward,
        summaries,
        urgency_score: newUrgency
      });
    }

    await updateDoc(clusterRef, {
      citizen_count: newCount,
      urgency_score: parseFloat(newUrgency.toFixed(2)),
      summary: newSummary,
      updated_at: serverTimestamp()
    });

    await updateDoc(submissionRef, {
      cluster_id: matchedClusterId,
      category, sub_tags, urgency_score,
      summary_one_line, ward,
      status: "processed",
      processed_at: serverTimestamp()
    });

  } else {
    // ── Create new cluster ─────────────────────────────────────────────────
    const clusterSummary = await generateClusterSummary({
      count: 1,
      ward,
      summaries: [summary_one_line],
      urgency_score
    });

    const explanation = buildExplanation({ ward, category, urgency_score, count: 1 });

    const clusterData = {
      category,
      sub_tags,
      ward,
      citizen_count: 1,
      urgency_score,
      summary: clusterSummary,
      location_centroid: data.location || { lat: null, lng: null },
      embedding: embedding || [],
      context: {
        population_served: null,
        literacy_rate: null,
        nearest_facility_km: null,
        infrastructure_gap_score: 0,
        ldp_proposal_exists: false,
        ldp_proposal: null
      },
      score: urgency_score / 5,      // basic initial score
      rank: 9999,
      explanation,
      status: "received",
      created_at: serverTimestamp(),
      updated_at: serverTimestamp()
    };

    const newClusterRef = await addDoc(collection(db, "clusters"), clusterData);

    await updateDoc(submissionRef, {
      cluster_id: newClusterRef.id,
      category, sub_tags, urgency_score,
      summary_one_line, ward,
      status: "processed",
      processed_at: serverTimestamp()
    });

    // Recompute ranks for all clusters
    recomputeRanks().catch(console.error);
  }
}

/**
 * Fetch status for a given tracking ID.
 * Returns the status object or throws if not found.
 */
export async function fetchSubmissionStatus(trackingId) {
  const snap = await getDocs(
    query(
      collection(db, "submissions"),
      where("tracking_id", "==", trackingId),
      limit(1)
    )
  );

  if (snap.empty) throw new Error("Tracking ID not found");

  const data = snap.docs[0].data();

  const result = {
    tracking_id: data.tracking_id,
    category: data.category || "Pending classification",
    ward: data.ward_village || "Unknown",
    submission_status: data.status,
    updated_at: data.processed_at || data.created_at
  };

  if (data.cluster_id) {
    const clusterDoc = await getDoc(doc(db, "clusters", data.cluster_id));
    if (clusterDoc.exists()) {
      result.project_status = clusterDoc.data().status;
      result.cluster_summary = clusterDoc.data().summary;
    }
  }

  return result;
}

/**
 * Lightweight ranking recompute — updates score and rank for all clusters.
 * Runs client-side after new cluster creation.
 */
async function recomputeRanks() {
  const snap = await getDocs(
    query(collection(db, "clusters"), orderBy("created_at", "desc"), limit(200))
  );
  if (snap.empty) return;

  const clusters = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  const maxCitizens = Math.max(...clusters.map(c => c.citizen_count || 0), 1);

  const scored = clusters.map(c => {
    const score =
      0.30 * ((c.citizen_count || 0) / maxCitizens) +
      0.25 * ((c.urgency_score || 3) / 5) +
      0.15 * (c.context?.infrastructure_gap_score || 0) +
      0.05 * (c.context?.ldp_proposal_exists ? 1 : 0);
    return { id: c.id, score: parseFloat(score.toFixed(4)) };
  });

  scored.sort((a, b) => b.score - a.score);

  // Write ranks back — do in small batches to avoid rate limits
  for (let i = 0; i < scored.length; i++) {
    updateDoc(doc(db, "clusters", scored[i].id), {
      rank: i + 1,
      score: scored[i].score
    }).catch(console.error);
  }
}

function buildExplanation({ ward, category, urgency_score, count }) {
  return `This request is from ${ward}. Category: ${category}. ${count} citizen submission${count !== 1 ? "s" : ""} referenced this issue. Urgency score: ${urgency_score}/5.`;
}
