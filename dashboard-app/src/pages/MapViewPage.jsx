import { useState, useEffect } from "react";
import { collection, query, orderBy, getDocs } from "firebase/firestore";
import { db } from "../firebase.js";
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const CATEGORY_COLORS = {
  education: "#1a73e8",
  health: "#ea4335",
  roads: "#fbbc04",
  water: "#34a853",
  sanitation: "#9c27b0",
  employment: "#ff9800",
  agriculture: "#4caf50",
  electricity: "#f4c430",
  housing: "#e91e63",
  other: "#9e9e9e"
};

// Fits map bounds to all markers
function FitBounds({ positions }) {
  const map = useMap();
  useEffect(() => {
    if (positions.length > 0) {
      map.fitBounds(positions, { padding: [40, 40] });
    }
  }, [positions, map]);
  return null;
}

export default function MapViewPage() {
  const [clusters, setClusters] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const snap = await getDocs(query(collection(db, "clusters"), orderBy("rank", "asc")));
      setClusters(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }
    load();
  }, []);

  // Only clusters that have valid coordinates
  const mappable = clusters.filter(c => c.location_centroid?.lat && c.location_centroid?.lng);

  // Positions for fitBounds
  const positions = mappable.map(c => [c.location_centroid.lat, c.location_centroid.lng]);

  // Default center: India
  const defaultCenter = [20.5937, 78.9629];

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Demand Hotspot Map</div>
        <div className="page-subtitle">Circle size = number of submissions. Click a marker for details.</div>
      </div>

      {/* Legend */}
      <div className="card" style={{ marginBottom: "1rem" }}>
        <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          {Object.entries(CATEGORY_COLORS).map(([cat, color]) => (
            <div key={cat} style={{ display: "flex", alignItems: "center", gap: ".3rem", fontSize: ".8rem" }}>
              <div style={{ width: 12, height: 12, borderRadius: "50%", background: color }} />
              {cat}
            </div>
          ))}
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden", borderRadius: "var(--radius)" }}>
        {loading ? (
          <div style={{ height: 480, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span className="spinner" /> Loading map...
          </div>
        ) : (
          <MapContainer
            center={defaultCenter}
            zoom={5}
            style={{ height: 480, width: "100%" }}
            scrollWheelZoom={true}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {positions.length > 0 && <FitBounds positions={positions} />}

            {mappable.map(cluster => {
              const color = CATEGORY_COLORS[cluster.category] || "#9e9e9e";
              const radius = Math.min(30, 8 + (cluster.citizen_count || 1) * 2);

              return (
                <CircleMarker
                  key={cluster.id}
                  center={[cluster.location_centroid.lat, cluster.location_centroid.lng]}
                  radius={radius}
                  pathOptions={{
                    color: "#fff",
                    weight: 2,
                    fillColor: color,
                    fillOpacity: 0.85
                  }}
                >
                  <Popup>
                    <div style={{ minWidth: 200, fontFamily: "sans-serif", fontSize: 13 }}>
                      <strong>Rank #{cluster.rank} — {cluster.category}</strong><br />
                      <strong style={{ fontSize: 14 }}>{cluster.ward}</strong><br />
                      <span style={{ color: "#5f6368" }}>
                        {cluster.citizen_count} submission{cluster.citizen_count !== 1 ? "s" : ""} &nbsp;·&nbsp;
                        Urgency: {cluster.urgency_score?.toFixed(1) || "?"}/5
                      </span><br />
                      {cluster.summary && (
                        <p style={{ marginTop: 6, color: "#3c4043", fontSize: 12 }}>
                          {cluster.summary.substring(0, 140)}...
                        </p>
                      )}
                      <span className={`status-badge status-${cluster.status}`} style={{ fontSize: 11 }}>
                        {cluster.status?.replace(/_/g, " ")}
                      </span>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}
          </MapContainer>
        )}
      </div>

      {/* Fallback table when no coordinates available */}
      {!loading && mappable.length === 0 && (
        <div className="card" style={{ marginTop: "1rem" }}>
          <div className="alert alert-info">
            No clusters have GPS coordinates yet. Submit requests using the GPS button on the citizen form to see them on the map.
          </div>
          {clusters.length > 0 && (
            <>
              <div className="card-title" style={{ marginTop: "1rem" }}>All Clusters (no coordinates)</div>
              <table>
                <thead>
                  <tr><th>Rank</th><th>Category</th><th>Ward</th><th>Citizens</th><th>Urgency</th></tr>
                </thead>
                <tbody>
                  {clusters.map(c => (
                    <tr key={c.id}>
                      <td>#{c.rank}</td>
                      <td><span className={`cat-chip cat-${c.category}`}>{c.category}</span></td>
                      <td>{c.ward}</td>
                      <td>{c.citizen_count}</td>
                      <td>{c.urgency_score?.toFixed(1)}/5</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}
    </div>
  );
}
