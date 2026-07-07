import { useState, useEffect } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../firebase.js";

const WEIGHT_DEFS = [
  { key: "w1_citizen_demand",  label: "Citizen Demand Signal", desc: "Weight given to number of citizens behind this request", default: 0.30 },
  { key: "w2_urgency",         label: "Urgency / Severity",    desc: "Weight given to how urgent or safety-critical the issue is", default: 0.25 },
  { key: "w3_population_reach",label: "Population Reach",      desc: "Weight given to how many people this would benefit", default: 0.20 },
  { key: "w4_infra_gap",       label: "Infrastructure Gap",    desc: "Weight given to how underserved the area already is", default: 0.15 },
  { key: "w5_cost_impact",     label: "Cost-Impact Ratio",     desc: "Weight given to efficiency (impact per rupee spent)", default: 0.05 },
  { key: "w6_ldp_alignment",   label: "LDP Alignment",         desc: "Bonus for proposals that align with existing local development plans", default: 0.05 }
];

export default function WeightTunerPage() {
  const [weights, setWeights] = useState(Object.fromEntries(WEIGHT_DEFS.map(w => [w.key, w.default])));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadWeights() {
      try {
        const snap = await getDoc(doc(db, "config", "weights"));
        if (snap.exists()) setWeights(prev => ({ ...prev, ...snap.data() }));
      } catch (err) {
        console.warn("Could not load weights:", err.message);
      } finally {
        setLoading(false);
      }
    }
    loadWeights();
  }, []);

  const total = Object.values(weights).reduce((s, v) => s + v, 0);

  function handleChange(key, value) {
    setWeights(w => ({ ...w, [key]: parseFloat(value) }));
    setSaved(false);
  }

  function handleReset() {
    setWeights(Object.fromEntries(WEIGHT_DEFS.map(w => [w.key, w.default])));
    setSaved(false);
  }

  async function handleSave() {
    setSaving(true);
    try {
      await setDoc(doc(db, "config", "weights"), weights);
      setSaved(true);
    } catch (err) {
      alert("Failed to save weights: " + err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="loading-screen"><span className="spinner-lg" /> Loading...</div>;

  return (
    <div>
      <div className="page-header">
        <div className="page-title">⚖️ Ranking Weight Tuner</div>
        <div className="page-subtitle">Adjust how much each factor influences the priority ranking. Changes take effect on the next ranking recomputation.</div>
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
          <div>
            <strong>Total weight: </strong>
            <span style={{ color: Math.abs(total - 1.0) > 0.01 ? "var(--color-error)" : "var(--color-success)", fontWeight: 700 }}>
              {(total * 100).toFixed(0)}%
            </span>
            {Math.abs(total - 1.0) > 0.01 && (
              <span style={{ fontSize: ".8rem", color: "var(--color-error)", marginLeft: ".5rem" }}>
                (should sum to 100%)
              </span>
            )}
          </div>
          <button className="btn btn-outline btn-sm" onClick={handleReset}>Reset to defaults</button>
        </div>

        {WEIGHT_DEFS.map(def => (
          <div key={def.key} className="weight-row">
            <div>
              <div className="weight-label">{def.label}</div>
              <div style={{ fontSize: ".75rem", color: "var(--color-text-secondary)", marginTop: ".1rem" }}>{def.desc}</div>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={weights[def.key]}
              onChange={e => handleChange(def.key, e.target.value)}
              aria-label={def.label}
            />
            <div className="weight-value">{(weights[def.key] * 100).toFixed(0)}%</div>
          </div>
        ))}

        <div className="alert alert-info" style={{ marginTop: "1rem", marginBottom: "1.25rem" }}>
          💡 After saving, rankings will update on the next scheduled recomputation (every 6 hours) or you can trigger it manually from the Cloud Functions console.
        </div>

        {saved && <div className="alert alert-success">✅ Weights saved successfully!</div>}

        <button
          className="btn btn-primary"
          onClick={handleSave}
          disabled={saving || Math.abs(total - 1.0) > 0.01}
          style={{ width: "100%", justifyContent: "center" }}
        >
          {saving ? <><span className="spinner" /> Saving...</> : "💾 Save Weights"}
        </button>
      </div>

      {/* Visual breakdown */}
      <div className="card">
        <div className="card-title">Visual Weight Distribution</div>
        <div style={{ display: "flex", height: "32px", borderRadius: "8px", overflow: "hidden", marginBottom: "1rem" }}>
          {WEIGHT_DEFS.map((def, i) => {
            const hues = [210, 340, 40, 130, 280, 190];
            const pct = (weights[def.key] / total) * 100;
            return (
              <div key={def.key} title={`${def.label}: ${pct.toFixed(0)}%`}
                style={{ width: `${pct}%`, background: `hsl(${hues[i]},70%,55%)`, transition: "width .2s" }} />
            );
          })}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: ".5rem" }}>
          {WEIGHT_DEFS.map((def, i) => {
            const hues = [210, 340, 40, 130, 280, 190];
            return (
              <div key={def.key} style={{ display: "flex", alignItems: "center", gap: ".3rem", fontSize: ".75rem" }}>
                <div style={{ width: 10, height: 10, borderRadius: "2px", background: `hsl(${hues[i]},70%,55%)` }} />
                {def.label}: {(weights[def.key] * 100).toFixed(0)}%
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
