/**
 * rankingEngine.js
 * Recomputes scores and ranks for all open demand clusters.
 * Called on schedule (every 6 hours) or triggered manually.
 */

const { getFirestore } = require("firebase-admin/firestore");
const db = getFirestore();

// Default weights — overridden by Firestore config/weights doc
const DEFAULT_WEIGHTS = {
  w1_citizen_demand: 0.30,
  w2_urgency: 0.25,
  w3_population_reach: 0.20,
  w4_infra_gap: 0.15,
  w5_cost_impact: 0.05,
  w6_ldp_alignment: 0.05
};

async function recomputeRankings() {
  console.log("Starting ranking recomputation...");

  // Load configurable weights from Firestore
  let weights = { ...DEFAULT_WEIGHTS };
  try {
    const weightDoc = await db.collection("config").doc("weights").get();
    if (weightDoc.exists) {
      weights = { ...weights, ...weightDoc.data() };
    }
  } catch (err) {
    console.warn("Could not load weights config, using defaults:", err.message);
  }

  // Load all clusters (exclude completed ones)
  const clustersSnap = await db.collection("clusters")
    .where("status", "!=", "completed")
    .get();

  if (clustersSnap.empty) {
    console.log("No clusters to rank.");
    return;
  }

  const clusters = clustersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

  // ── Normalization: find min/max for each signal ────────────────────────────
  const citizenCounts = clusters.map(c => c.citizen_count || 0);
  const populations = clusters.map(c => c.context?.population_served || 0);

  const maxCitizens = Math.max(...citizenCounts, 1);
  const maxPop = Math.max(...populations, 1);

  // ── Score each cluster ─────────────────────────────────────────────────────
  const scored = clusters.map(cluster => {
    const ctx = cluster.context || {};

    const normalizedCitizens = (cluster.citizen_count || 0) / maxCitizens;
    const normalizedUrgency = (cluster.urgency_score || 3) / 5;
    const normalizedPop = (ctx.population_served || 0) / maxPop;
    const infraGap = ctx.infrastructure_gap_score || 0;
    const costImpact = 0; // placeholder — no cost data in MVP
    const ldpAlignment = ctx.ldp_proposal_exists ? 1 : 0;

    const score =
      weights.w1_citizen_demand * normalizedCitizens +
      weights.w2_urgency * normalizedUrgency +
      weights.w3_population_reach * normalizedPop +
      weights.w4_infra_gap * infraGap +
      weights.w5_cost_impact * costImpact +
      weights.w6_ldp_alignment * ldpAlignment;

    const scoreBreakdown = {
      citizen_demand: parseFloat((weights.w1_citizen_demand * normalizedCitizens).toFixed(4)),
      urgency: parseFloat((weights.w2_urgency * normalizedUrgency).toFixed(4)),
      population_reach: parseFloat((weights.w3_population_reach * normalizedPop).toFixed(4)),
      infra_gap: parseFloat((weights.w4_infra_gap * infraGap).toFixed(4)),
      cost_impact: parseFloat((weights.w5_cost_impact * costImpact).toFixed(4)),
      ldp_alignment: parseFloat((weights.w6_ldp_alignment * ldpAlignment).toFixed(4))
    };

    const explanation = buildExplanation(cluster, ctx, score);

    return { ...cluster, score: parseFloat(score.toFixed(4)), score_breakdown: scoreBreakdown, explanation };
  });

  // ── Sort by score descending, assign ranks ────────────────────────────────
  scored.sort((a, b) => b.score - a.score);

  // ── Batch write back to Firestore ─────────────────────────────────────────
  const batchSize = 400; // Firestore batch limit is 500
  for (let i = 0; i < scored.length; i += batchSize) {
    const batch = db.batch();
    const chunk = scored.slice(i, i + batchSize);
    chunk.forEach((cluster, idx) => {
      const ref = db.collection("clusters").doc(cluster.id);
      batch.update(ref, {
        rank: i + idx + 1,
        score: cluster.score,
        score_breakdown: cluster.score_breakdown,
        explanation: cluster.explanation,
        ranked_at: new Date().toISOString()
      });
    });
    await batch.commit();
    console.log(`Wrote ranks ${i + 1}–${i + chunk.length}`);
  }

  console.log(`Rankings recomputed for ${scored.length} clusters.`);
}

function buildExplanation(cluster, ctx, score) {
  const ward = cluster.ward || "Unknown Ward";
  const category = cluster.category || "issue";
  const count = cluster.citizen_count || 1;
  const pop = ctx.population_served ? ctx.population_served.toLocaleString() : "unknown number of";
  const km = ctx.nearest_facility_km;
  const facilityMap = {
    education: "school", health: "PHC/hospital", water: "water facility",
    roads: "paved road", sanitation: "sanitation facility",
    electricity: "power grid", housing: "housing facility", other: "facility"
  };
  const facility = facilityMap[category] || "facility";
  const urgency = cluster.urgency_score || 3;
  const ldpNote = ctx.ldp_proposal_exists ? " A related LDP proposal already exists." : "";

  let explanation = `This request affects an estimated ${pop} residents in ${ward}.`;
  if (km) explanation += ` The nearest ${facility} is ${km}km away.`;
  explanation += ` ${count} citizen submission${count !== 1 ? "s" : ""} referenced this issue.`;
  explanation += ` Urgency score: ${urgency}/5.${ldpNote}`;

  return explanation;
}

module.exports = { recomputeRankings };
