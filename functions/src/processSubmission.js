/**
 * processSubmission.js
 * Firestore trigger: runs the full AI pipeline on a new submission.
 * Steps: Speech-to-Text → Translation → Gemini classification →
 *        Deduplication/clustering → Geo-tagging → Enrichment
 */

const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { classifySubmission, generateEmbedding, cosineSimilarity, generateClusterSummary } = require("./geminiService");
const { transcribeAudio } = require("./speechService");
const { translateToEnglish } = require("./translationService");
const { getDemographics, getInfrastructure, getLdpProposal, wardIdFromName } = require("./bigqueryService");

const db = getFirestore();
const DEDUP_THRESHOLD = 0.82;

async function onSubmissionCreated(snap, context) {
  const submissionId = context.params.submissionId;
  const data = snap.data();

  console.log(`Processing submission ${submissionId}`);

  try {
    // ── Step 1: Speech-to-Text (if voice note present) ────────────────────────
    let fullText = data.description || "";
    let transcriptText = "";

    if (data.voice_note_url) {
      console.log("Transcribing audio...");
      const { transcript, detectedLanguage } = await transcribeAudio(data.voice_note_url);
      transcriptText = transcript;
      if (transcript) {
        fullText = fullText ? `${fullText}\n${transcript}` : transcript;
      }
      await snap.ref.update({ transcript: transcriptText, detected_language: detectedLanguage });
    }

    if (!fullText.trim()) {
      console.warn("No text content to process for submission", submissionId);
      await snap.ref.update({ status: "error", error: "No processable text" });
      return;
    }

    // ── Step 2: Translation ───────────────────────────────────────────────────
    const { translatedText, sourceLanguage } = await translateToEnglish(fullText);
    await snap.ref.update({
      description_translated: translatedText,
      source_language: sourceLanguage
    });

    // ── Step 3: Gemini Classification ─────────────────────────────────────────
    console.log("Classifying with Gemini...");
    const classification = await classifySubmission(translatedText);
    const { category, sub_tags, urgency_score, extracted_location, summary_one_line } = classification;

    // ── Step 4: Resolve Ward ──────────────────────────────────────────────────
    const wardRaw = extracted_location || data.ward_village || "Unknown Ward";
    const ward = wardRaw.trim();
    const ward_id = wardIdFromName(ward);

    // ── Step 5: Generate Embedding for Deduplication ──────────────────────────
    console.log("Generating embedding...");
    const embedding = await generateEmbedding(translatedText);

    // ── Step 6: Find matching cluster or create new one ───────────────────────
    console.log("Checking for existing clusters...");
    const clustersSnap = await db.collection("clusters")
      .where("category", "==", category)
      .limit(50)
      .get();

    let matchedClusterId = null;
    let bestSimilarity = 0;

    for (const clusterDoc of clustersSnap.docs) {
      const clusterData = clusterDoc.data();
      if (!clusterData.embedding) continue;
      const sim = cosineSimilarity(embedding, clusterData.embedding);
      if (sim > DEDUP_THRESHOLD && sim > bestSimilarity) {
        bestSimilarity = sim;
        matchedClusterId = clusterDoc.id;
      }
    }

    if (matchedClusterId) {
      // ── Add to existing cluster ──────────────────────────────────────────
      console.log(`Adding to existing cluster ${matchedClusterId} (similarity: ${bestSimilarity.toFixed(3)})`);
      const clusterRef = db.collection("clusters").doc(matchedClusterId);
      const clusterSnap = await clusterRef.get();
      const clusterData = clusterSnap.data();

      const newCount = (clusterData.citizen_count || 0) + 1;
      const newUrgency = ((clusterData.urgency_score || 3) * (newCount - 1) + urgency_score) / newCount;

      // Regenerate summary at milestone counts
      let newSummary = clusterData.summary;
      if ([5, 10, 25, 50, 100].includes(newCount)) {
        const submissions = await db.collection("submissions")
          .where("cluster_id", "==", matchedClusterId).limit(20).get();
        const summaries = submissions.docs.map(d => d.data().summary_one_line || "").filter(Boolean);
        summaries.push(summary_one_line);
        newSummary = await generateClusterSummary({
          count: newCount, ward: clusterData.ward || ward,
          summaries, urgency_score: newUrgency
        });
      }

      await clusterRef.update({
        citizen_count: newCount,
        urgency_score: parseFloat(newUrgency.toFixed(2)),
        summary: newSummary,
        updated_at: FieldValue.serverTimestamp()
      });

      await snap.ref.update({
        cluster_id: matchedClusterId,
        category, sub_tags, urgency_score,
        summary_one_line, ward, ward_id,
        status: "processed",
        processed_at: FieldValue.serverTimestamp()
      });

    } else {
      // ── Create new cluster ───────────────────────────────────────────────
      console.log("Creating new cluster...");

      // Enrich with BigQuery data
      const [demographics, infrastructure, ldpProposal] = await Promise.all([
        getDemographics(ward_id),
        getInfrastructure(ward_id, category),
        getLdpProposal(ward_id, category)
      ]);

      // Infrastructure gap score: higher = more underserved
      const infraGap = Math.min(1, (infrastructure.nearest_facility_km || 5) / 20);

      const clusterSummary = await generateClusterSummary({
        count: 1, ward, summaries: [summary_one_line], urgency_score
      });

      const clusterRef = db.collection("clusters").doc();
      const clusterData = {
        id: clusterRef.id,
        category,
        sub_tags,
        ward,
        ward_id,
        citizen_count: 1,
        urgency_score,
        summary: clusterSummary,
        location_centroid: data.location || { lat: null, lng: null },
        embedding, // store for future dedup
        context: {
          population_served: demographics.population,
          literacy_rate: demographics.literacy_rate,
          nearest_facility_km: infrastructure.nearest_facility_km,
          infrastructure_gap_score: parseFloat(infraGap.toFixed(3)),
          ldp_proposal_exists: !!ldpProposal,
          ldp_proposal: ldpProposal || null
        },
        score: 0,
        rank: 9999,
        explanation: buildExplanation({ ward, category, demographics, infrastructure, urgency_score }),
        status: "received",
        created_at: FieldValue.serverTimestamp(),
        updated_at: FieldValue.serverTimestamp()
      };

      await clusterRef.set(clusterData);

      await snap.ref.update({
        cluster_id: clusterRef.id,
        category, sub_tags, urgency_score,
        summary_one_line, ward, ward_id,
        status: "processed",
        processed_at: FieldValue.serverTimestamp()
      });

      console.log(`New cluster created: ${clusterRef.id}`);
    }

    console.log(`Submission ${submissionId} processed successfully.`);

  } catch (err) {
    console.error(`Error processing submission ${submissionId}:`, err);
    await snap.ref.update({ status: "error", error: err.message });
  }
}

function buildExplanation({ ward, category, demographics, infrastructure, urgency_score }) {
  const facilityMap = {
    education: "school", health: "PHC/hospital", water: "water facility",
    roads: "paved road", sanitation: "sanitation facility", electricity: "power grid",
    other: "relevant facility"
  };
  const facilityName = facilityMap[category] || "facility";
  const kmText = infrastructure.nearest_facility_km
    ? `The nearest ${facilityName} is ${infrastructure.nearest_facility_km}km away.`
    : "";
  return `This request is from ${ward}. Estimated population served: ${demographics.population?.toLocaleString() || "unknown"}. ${kmText} Urgency score: ${urgency_score}/5.`;
}

module.exports = { onSubmissionCreated };
