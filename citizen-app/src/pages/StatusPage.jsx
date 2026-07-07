import { useState, useEffect } from "react";

const FUNCTIONS_BASE = import.meta.env.VITE_FUNCTIONS_URL || "https://us-central1-YOUR_PROJECT.cloudfunctions.net";

const STATUS_LABELS = {
  received: "Received",
  under_review: "Under Review",
  approved: "Approved",
  in_progress: "In Progress",
  completed: "Completed",
  pending_processing: "Processing...",
  processed: "Received",
  error: "Error"
};

export default function StatusPage() {
  const [trackingId, setTrackingId] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  // Auto-fill tracking ID from URL param
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id");
    if (id) {
      setTrackingId(id);
      fetchStatus(id);
    }
  }, []);

  async function fetchStatus(id) {
    const idToCheck = (id || trackingId).trim().toUpperCase();
    if (!idToCheck.startsWith("PP-")) {
      setError("Please enter a valid tracking ID starting with PP-");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const resp = await fetch(`${FUNCTIONS_BASE}/status/${idToCheck}`);
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Not found");
      setResult(data);
    } catch (err) {
      setError(err.message === "Not found"
        ? "Tracking ID not found. Please check and try again."
        : "Could not fetch status. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    fetchStatus();
  }

  return (
    <div>
      <div className="card">
        <h2 style={{ marginBottom: "1rem" }}>Check Submission Status</h2>
        <p style={{ color: "var(--color-text-secondary)", fontSize: ".9rem", marginBottom: "1.25rem" }}>
          Enter the tracking ID you received when you submitted your request.
        </p>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="trackingId">Tracking ID</label>
            <input
              id="trackingId"
              value={trackingId}
              onChange={e => setTrackingId(e.target.value.toUpperCase())}
              placeholder="PP-2024-XXXXX"
              style={{ fontFamily: "monospace", letterSpacing: ".05em" }}
              required
            />
          </div>
          {error && <div className="alert alert-error">{error}</div>}
          <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
            {loading ? <><span className="spinner" /> Checking...</> : "🔍 Check Status"}
          </button>
        </form>
      </div>

      {result && (
        <div className="card">
          <h3 style={{ marginBottom: "1rem" }}>Submission Details</h3>

          <div style={{ display: "grid", gap: ".75rem" }}>
            <InfoRow label="Tracking ID" value={result.tracking_id} mono />
            <InfoRow label="Category" value={capitalize(result.category)} />
            <InfoRow label="Ward / Village" value={result.ward} />
            <InfoRow
              label="Project Status"
              value={
                <span className={`status-badge status-${result.project_status || result.submission_status}`}>
                  {STATUS_LABELS[result.project_status || result.submission_status] || "Unknown"}
                </span>
              }
            />
            {result.cluster_summary && (
              <div>
                <strong style={{ fontSize: ".85rem", color: "var(--color-text-secondary)" }}>About this issue:</strong>
                <p style={{ marginTop: ".25rem", fontSize: ".9rem" }}>{result.cluster_summary}</p>
              </div>
            )}
          </div>

          <div className="alert alert-info" style={{ marginTop: "1rem" }}>
            <strong>What happens next?</strong> Your request has been grouped with similar submissions from your area.
            The MP's office reviews the ranked priority list and acts on the most urgent community needs first.
          </div>
        </div>
      )}
    </div>
  );
}

function InfoRow({ label, value, mono }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: ".5rem 0", borderBottom: "1px solid var(--color-border)" }}>
      <span style={{ fontSize: ".85rem", color: "var(--color-text-secondary)" }}>{label}</span>
      <span style={{ fontFamily: mono ? "monospace" : "inherit", fontWeight: mono ? 600 : 400 }}>{value}</span>
    </div>
  );
}

function capitalize(str) {
  if (!str) return "Pending";
  return str.charAt(0).toUpperCase() + str.slice(1).replace(/_/g, " ");
}
