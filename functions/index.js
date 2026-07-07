/**
 * People's Priorities — Cloud Functions Entry Point
 * Exports all HTTP and Firestore-triggered functions.
 */

const { initializeApp } = require("firebase-admin/app");
initializeApp();

const functions = require("firebase-functions");
const cors = require("cors")({ origin: true });

const { handleSubmit } = require("./src/submitHandler");
const { handleStatus } = require("./src/statusHandler");
const { handleGetClusters, handleGetCluster, handleUpdateClusterStatus } = require("./src/clustersHandler");
const { onSubmissionCreated } = require("./src/processSubmission");
const { recomputeRankings } = require("./src/rankingEngine");

// ─── HTTP Functions ───────────────────────────────────────────────────────────

/** POST /api/submit — citizen intake */
exports.submit = functions
  .runWith({ memory: "512MB", timeoutSeconds: 120 })
  .https.onRequest((req, res) => cors(req, res, () => handleSubmit(req, res)));

/** GET /api/status/:tracking_id — citizen status check */
exports.status = functions.https.onRequest((req, res) =>
  cors(req, res, () => handleStatus(req, res))
);

/** GET /api/clusters — ranked list (dashboard) */
exports.clusters = functions.https.onRequest((req, res) =>
  cors(req, res, () => handleGetClusters(req, res))
);

/** GET /api/clusters/:id — cluster detail */
exports.clusterDetail = functions.https.onRequest((req, res) =>
  cors(req, res, () => handleGetCluster(req, res))
);

/** PATCH /api/clusters/:id/status — update project status */
exports.updateClusterStatus = functions.https.onRequest((req, res) =>
  cors(req, res, () => handleUpdateClusterStatus(req, res))
);

// ─── Firestore Triggers ───────────────────────────────────────────────────────

/** Triggered when a new submission document is created */
exports.processSubmissionTrigger = functions
  .runWith({ memory: "1GB", timeoutSeconds: 300 })
  .firestore.document("submissions/{submissionId}")
  .onCreate((snap, context) => onSubmissionCreated(snap, context));

// ─── Scheduled Functions ──────────────────────────────────────────────────────

/** Recompute rankings every 6 hours */
exports.scheduledRecomputeRankings = functions
  .pubsub.schedule("every 6 hours")
  .onRun(async () => {
    await recomputeRankings();
    return null;
  });

/** Manual trigger for rankings recompute (MP office dashboard) */
exports.triggerRecomputeRankings = functions.https.onRequest((req, res) =>
  cors(req, res, async () => {
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
    // Basic auth check — in production use Firebase Auth middleware
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    try {
      await recomputeRankings();
      res.json({ success: true, message: "Rankings recomputed" });
    } catch (err) {
      console.error("Recompute error:", err);
      res.status(500).json({ error: err.message });
    }
  })
);
