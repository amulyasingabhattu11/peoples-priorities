import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, orderBy, onSnapshot, updateDoc, doc } from "firebase/firestore";
import { db } from "../firebase.js";
import { auth } from "../firebase.js";

const CATEGORIES = ["all", "education", "health", "roads", "water", "sanitation", "employment", "agriculture", "electricity", "housing", "other"];
const STATUSES = ["all", "received", "under_review", "approved", "in_progress", "completed"];

function UrgencyBar({ score }) {
  return (
    <div className="urgency-bar" title={`Urgency: ${score}/5`}>
      {[1,2,3,4,5].map(i => (
        <div key={i} className={`urgency-dot ${i <= score ? `urgency-filled-${Math.round(score)}` : "urgency-empty"}`} />
      ))}
    </div>
  );
}

function ScoreBar({ score }) {
  return (
    <div className="score-bar-wrapper">
      <div className="score-bar-bg"><div className="score-bar-fill" style={{ width: `${score * 100}%` }} /></div>
      <span style={{ minWidth: "35px", fontSize: ".75rem", color: "var(--color-text-secondary)" }}>{(score * 100).toFixed(0)}%</span>
    </div>
  );
}

export default function PriorityListPage() {
  const [clusters, setClusters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterCat, setFilterCat] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [updating, setUpdating] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const q = query(collection(db, "clusters"), orderBy("rank", "asc"));
    const unsub = onSnapshot(q, snap => {
      setClusters(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, err => {
      console.error(err);
      setLoading(false);
    });
    return unsub;
  }, []);

  const filtered = clusters.filter(c => {
    if (filterCat !== "all" && c.category !== filterCat) return false;
    if (filterStatus !== "all" && c.status !== filterStatus) return false;
    return true;
  });

  async function handleStatusChange(clusterId, newStatus) {
    setUpdating(clusterId);
    try {
      const token = await auth.currentUser?.getIdToken();
      await updateDoc(doc(db, "clusters", clusterId), { status: newStatus });
    } catch (err) {
      alert("Failed to update status: " + err.message);
    } finally {
      setUpdating(null);
    }
  }

  // Summary stats
  const totalCitizens = clusters.reduce((s, c) => s + (c.citizen_count || 0), 0);
  const urgent = clusters.filter(c => c.urgency_score >= 4).length;

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Priority List</div>
        <div className="page-subtitle">Ranked development requests by citizen demand, urgency, and infrastructure need</div>
      </div>

      <div className="stats-row">
        <div className="stat-card"><div className="stat-number">{clusters.length}</div><div className="stat-label">Demand Clusters</div></div>
        <div className="stat-card"><div className="stat-number">{totalCitizens.toLocaleString()}</div><div className="stat-label">Total Submissions</div></div>
        <div className="stat-card"><div className="stat-number" style={{ color: "var(--color-error)" }}>{urgent}</div><div className="stat-label">Urgent Issues</div></div>
        <div className="stat-card"><div className="stat-number" style={{ color: "var(--color-success)" }}>{clusters.filter(c => c.status === "completed").length}</div><div className="stat-label">Completed</div></div>
      </div>

      <div className="card">
        <div className="filters-bar">
          <select className="filter-select" value={filterCat} onChange={e => setFilterCat(e.target.value)}>
            {CATEGORIES.map(c => <option key={c} value={c}>{c === "all" ? "All Categories" : c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
          </select>
          <select className="filter-select" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
            {STATUSES.map(s => <option key={s} value={s}>{s === "all" ? "All Statuses" : s.replace(/_/g, " ")}</option>)}
          </select>
          <span style={{ marginLeft: "auto", color: "var(--color-text-secondary)", fontSize: ".8rem" }}>{filtered.length} items</span>
        </div>

        {loading ? (
          <div style={{ textAlign: "center", padding: "2rem", color: "var(--color-text-secondary)" }}>
            <span className="spinner" /> Loading clusters...
          </div>
        ) : filtered.length === 0 ? (
          <div className="alert alert-info">No clusters found. Submit some citizen requests to see results.</div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Category</th>
                  <th>Ward</th>
                  <th>Citizens</th>
                  <th>Urgency</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(cluster => (
                  <tr key={cluster.id}>
                    <td>
                      <span className={`rank-badge rank-${cluster.rank <= 3 ? cluster.rank : "other"}`}>
                        {cluster.rank || "—"}
                      </span>
                    </td>
                    <td>
                      <span className={`cat-chip cat-${cluster.category}`}>
                        {cluster.category}
                      </span>
                      {cluster.sub_tags?.length > 0 && (
                        <div style={{ fontSize: ".7rem", color: "var(--color-text-secondary)", marginTop: ".2rem" }}>
                          {cluster.sub_tags.slice(0, 2).join(", ")}
                        </div>
                      )}
                    </td>
                    <td style={{ maxWidth: "140px" }}>
                      <div style={{ fontWeight: 500 }}>{cluster.ward || "Unknown"}</div>
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <strong>{cluster.citizen_count || 0}</strong>
                    </td>
                    <td><UrgencyBar score={Math.round(cluster.urgency_score || 3)} /></td>
                    <td style={{ minWidth: "120px" }}><ScoreBar score={cluster.score || 0} /></td>
                    <td>
                      <select
                        className="filter-select"
                        style={{ padding: ".25rem .4rem", fontSize: ".75rem" }}
                        value={cluster.status || "received"}
                        disabled={updating === cluster.id}
                        onChange={e => handleStatusChange(cluster.id, e.target.value)}
                      >
                        {["received","under_review","approved","in_progress","completed"].map(s => (
                          <option key={s} value={s}>{s.replace(/_/g," ")}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <button className="btn btn-outline btn-sm" onClick={() => navigate(`/cluster/${cluster.id}`)}>
                        View →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
