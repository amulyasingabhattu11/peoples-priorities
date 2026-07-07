import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { doc, onSnapshot, collection, query, where, orderBy, getDocs } from "firebase/firestore";
import { db } from "../firebase.js";

export default function ClusterDetailPage() {
  const { id } = useParams();
  const [cluster, setCluster] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "clusters", id), snap => {
      if (snap.exists()) setCluster({ id: snap.id, ...snap.data() });
      setLoading(false);
    });
    return unsub;
  }, [id]);

  useEffect(() => {
    async function fetchSubmissions() {
      const q = query(collection(db, "submissions"), where("cluster_id", "==", id), orderBy("created_at", "desc"));
      const snap = await getDocs(q);
      setSubmissions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }
    fetchSubmissions();
  }, [id]);

  if (loading) return <div className="loading-screen"><span className="spinner-lg" /> Loading...</div>;
  if (!cluster) return <div className="alert alert-error">Cluster not found.</div>;

  const ctx = cluster.context || {};

  return (
    <div>
      <div style={{ marginBottom: "1rem" }}>
        <Link to="/" style={{ color: "var(--color-text-secondary)", fontSize: ".875rem" }}>← Back to Priority List</Link>
      </div>

      <div className="page-header">
        <div style={{ display: "flex", align: "center", gap: ".75rem", alignItems: "center" }}>
          <span className={`cat-chip cat-${cluster.category}`} style={{ fontSize: ".9rem", padding: ".3rem .7rem" }}>{cluster.category}</span>
          <span className="page-title">Rank #{cluster.rank} — {cluster.ward}</span>
        </div>
        <div className="page-subtitle" style={{ marginTop: ".5rem" }}>{cluster.summary}</div>
      </div>

      {/* Explanation */}
      {cluster.explanation && (
        <div className="explanation-box">
          💡 <strong>Why this is ranked #{cluster.rank}:</strong> {cluster.explanation}
        </div>
      )}

      {/* Stats grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: ".75rem", marginBottom: "1.5rem" }}>
        <StatCard label="Citizen Submissions" value={cluster.citizen_count || 0} />
        <StatCard label="Urgency Score" value={`${cluster.urgency_score?.toFixed(1) || "—"}/5`} />
        <StatCard label="AI Score" value={`${((cluster.score || 0) * 100).toFixed(0)}%`} />
        <StatCard label="Population Served" value={(ctx.population_served || 0).toLocaleString()} />
        <StatCard label="Nearest Facility" value={ctx.nearest_facility_km ? `${ctx.nearest_facility_km}km` : "Unknown"} />
        <StatCard label="LDP Proposal" value={ctx.ldp_proposal_exists ? "✅ Exists" : "❌ None"} />
      </div>

      {/* Score breakdown */}
      {cluster.score_breakdown && (
        <div className="card">
          <div className="card-title">Score Breakdown</div>
          {Object.entries(cluster.score_breakdown).map(([key, val]) => (
            <div key={key} style={{ display: "flex", justifyContent: "space-between", padding: ".4rem 0", borderBottom: "1px solid var(--color-border)" }}>
              <span style={{ color: "var(--color-text-secondary)", fontSize: ".875rem" }}>{key.replace(/_/g, " ")}</span>
              <span style={{ fontWeight: 600 }}>{(val * 100).toFixed(1)}%</span>
            </div>
          ))}
        </div>
      )}

      {/* Demographics context */}
      {(ctx.literacy_rate || ctx.nearest_facility_km) && (
        <div className="card">
          <div className="card-title">Contextual Data</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: ".5rem", fontSize: ".875rem" }}>
            {ctx.literacy_rate && <div><strong>Literacy Rate:</strong> {(ctx.literacy_rate * 100).toFixed(0)}%</div>}
            {ctx.infrastructure_gap_score != null && <div><strong>Infra Gap Score:</strong> {(ctx.infrastructure_gap_score * 100).toFixed(0)}%</div>}
          </div>
        </div>
      )}

      {/* Submissions */}
      <div className="card">
        <div className="card-title">Citizen Submissions ({submissions.length})</div>
        {submissions.length === 0 ? (
          <p style={{ color: "var(--color-text-secondary)", fontSize: ".875rem" }}>No submissions linked yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: ".75rem" }}>
            {submissions.map(s => (
              <div key={s.id} style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: ".75rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: ".25rem" }}>
                  <span style={{ fontWeight: 500, fontSize: ".8rem" }}>{s.tracking_id}</span>
                  <span style={{ fontSize: ".75rem", color: "var(--color-text-secondary)" }}>
                    Urgency: {s.urgency_score || "?"}/5
                  </span>
                </div>
                {s.description_original && (
                  <p style={{ fontSize: ".875rem", color: "var(--color-text-secondary)", fontStyle: "italic" }}>
                    "{s.description_original?.substring(0, 200)}"
                  </p>
                )}
                {s.description_translated && s.description_translated !== s.description_original && (
                  <p style={{ fontSize: ".875rem", marginTop: ".25rem" }}>
                    {s.description_translated?.substring(0, 200)}
                  </p>
                )}
                <div style={{ marginTop: ".4rem", display: "flex", gap: ".5rem" }}>
                  {s.voice_note_url && <span style={{ fontSize: ".75rem", background: "#e8f0fe", padding: ".1rem .4rem", borderRadius: "4px" }}>🎙️ Voice</span>}
                  {s.photo_url && <span style={{ fontSize: ".75rem", background: "#e6f4ea", padding: ".1rem .4rem", borderRadius: "4px" }}>📷 Photo</span>}
                  {s.ward_village && <span style={{ fontSize: ".75rem", color: "var(--color-text-secondary)" }}>📍 {s.ward_village}</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="stat-card">
      <div className="stat-number" style={{ fontSize: "1.4rem" }}>{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}
