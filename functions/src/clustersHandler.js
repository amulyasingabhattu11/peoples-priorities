/**
 * clustersHandler.js
 * GET /api/clusters        — ranked cluster list (dashboard)
 * GET /api/clusters/:id    — cluster detail with linked submissions
 * PATCH /api/clusters/:id/status — update project status
 */

const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const db = getFirestore();

const VALID_STATUSES = ["received", "under_review", "approved", "in_progress", "completed"];

async function handleGetClusters(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  try {
    const { category, ward, urgency_min, status, limit: limitStr, offset: offsetStr } = req.query;
    const limit = Math.min(parseInt(limitStr) || 50, 200);
    const offset = parseInt(offsetStr) || 0;

    let query = db.collection("clusters").orderBy("rank", "asc");

    if (category) query = query.where("category", "==", category);
    if (ward) query = query.where("ward", "==", ward);
    if (status) query = query.where("status", "==", status);

    const snap = await query.limit(limit + offset).get();
    const docs = snap.docs.slice(offset);

    const clusters = docs.map(doc => {
      const d = doc.data();
      // Strip embedding vector from response (large + not needed by client)
      const { embedding, ...rest } = d;
      return rest;
    });

    return res.json({ clusters, count: clusters.length, offset });
  } catch (err) {
    console.error("Get clusters error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

async function handleGetCluster(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const clusterId = req.path.split("/").filter(Boolean)[1];
  if (!clusterId) return res.status(400).json({ error: "Cluster ID required" });

  try {
    const clusterDoc = await db.collection("clusters").doc(clusterId).get();
    if (!clusterDoc.exists) return res.status(404).json({ error: "Cluster not found" });

    const { embedding, ...clusterData } = clusterDoc.data();

    // Fetch linked submissions
    const submissionsSnap = await db.collection("submissions")
      .where("cluster_id", "==", clusterId)
      .orderBy("created_at", "desc")
      .limit(100)
      .get();

    const submissions = submissionsSnap.docs.map(doc => {
      const s = doc.data();
      // Remove PII from list response
      return {
        id: s.id,
        tracking_id: s.tracking_id,
        ward_village: s.ward_village,
        description_translated: s.description_translated,
        description_original: s.description_original,
        voice_note_url: s.voice_note_url,
        photo_url: s.photo_url,
        urgency_score: s.urgency_score,
        created_at: s.created_at
      };
    });

    return res.json({ cluster: clusterData, submissions });
  } catch (err) {
    console.error("Get cluster detail error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

async function handleUpdateClusterStatus(req, res) {
  if (req.method !== "PATCH") return res.status(405).json({ error: "Method not allowed" });

  // Require authentication header
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const pathParts = req.path.split("/").filter(Boolean);
  const clusterId = pathParts[1];
  if (!clusterId) return res.status(400).json({ error: "Cluster ID required" });

  const { status } = req.body || {};
  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({
      error: `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}`
    });
  }

  try {
    const ref = db.collection("clusters").doc(clusterId);
    const doc = await ref.get();
    if (!doc.exists) return res.status(404).json({ error: "Cluster not found" });

    await ref.update({ status, updated_at: FieldValue.serverTimestamp() });

    return res.json({ success: true, cluster_id: clusterId, status });
  } catch (err) {
    console.error("Update cluster status error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

module.exports = { handleGetClusters, handleGetCluster, handleUpdateClusterStatus };
