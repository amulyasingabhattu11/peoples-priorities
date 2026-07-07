/**
 * statusHandler.js
 * GET /api/status/:tracking_id — returns submission status for citizen.
 */

const { getFirestore } = require("firebase-admin/firestore");
const db = getFirestore();

async function handleStatus(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  // tracking_id can come as path param or query param
  const trackingId = req.path.split("/").filter(Boolean).pop() || req.query.id;

  if (!trackingId || !trackingId.startsWith("PP-")) {
    return res.status(400).json({ error: "Invalid tracking ID format" });
  }

  try {
    const snap = await db.collection("submissions")
      .where("tracking_id", "==", trackingId)
      .limit(1)
      .get();

    if (snap.empty) {
      return res.status(404).json({ error: "Tracking ID not found" });
    }

    const data = snap.docs[0].data();

    // Return only non-PII fields
    const response = {
      tracking_id: data.tracking_id,
      category: data.category || "Pending classification",
      ward: data.ward_village || "Unknown",
      submission_status: data.status,
      updated_at: data.processed_at || data.created_at
    };

    // If cluster exists, get project status from cluster
    if (data.cluster_id) {
      const clusterDoc = await db.collection("clusters").doc(data.cluster_id).get();
      if (clusterDoc.exists) {
        response.project_status = clusterDoc.data().status;
        response.cluster_summary = clusterDoc.data().summary;
      }
    }

    return res.json(response);
  } catch (err) {
    console.error("Status handler error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

module.exports = { handleStatus };
