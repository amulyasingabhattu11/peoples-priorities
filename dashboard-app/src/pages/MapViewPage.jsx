import { useState, useEffect } from "react";
import { collection, query, orderBy, getDocs } from "firebase/firestore";
import { db } from "../firebase.js";

// Google Maps is loaded via script tag at runtime using the Maps JS API key
const MAPS_KEY = import.meta.env.VITE_MAPS_API_KEY;

const CATEGORY_COLORS = {
  education: "#1a73e8", health: "#ea4335", roads: "#fbbc04",
  water: "#34a853", sanitation: "#9c27b0", employment: "#ff9800",
  agriculture: "#4caf50", electricity: "#ffeb3b", housing: "#e91e63", other: "#9e9e9e"
};

export default function MapViewPage() {
  const [clusters, setClusters] = useState([]);
  const [selected, setSelected] = useState(null);
  const [mapLoaded, setMapLoaded] = useState(false);

  useEffect(() => {
    async function load() {
      const snap = await getDocs(query(collection(db, "clusters"), orderBy("rank", "asc")));
      setClusters(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }
    load();
  }, []);

  // Load Google Maps script dynamically
  useEffect(() => {
    if (window.google?.maps) { setMapLoaded(true); return; }
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${MAPS_KEY}&libraries=visualization`;
    script.async = true;
    script.onload = () => setMapLoaded(true);
    document.head.appendChild(script);
  }, []);

  // Initialize map after both are ready
  useEffect(() => {
    if (!mapLoaded || clusters.length === 0) return;
    const mapEl = document.getElementById("gmap");
    if (!mapEl) return;

    const map = new window.google.maps.Map(mapEl, {
      center: { lat: 21.1458, lng: 79.0882 }, // Default: Nagpur
      zoom: 12,
      mapTypeControl: false,
      streetViewControl: false
    });

    // Plot markers for each cluster
    clusters.forEach(cluster => {
      const loc = cluster.location_centroid;
      if (!loc?.lat || !loc?.lng) return;

      const color = CATEGORY_COLORS[cluster.category] || "#9e9e9e";
      const size = Math.min(60, 20 + (cluster.citizen_count || 1) * 2);

      const marker = new window.google.maps.Marker({
        position: { lat: loc.lat, lng: loc.lng },
        map,
        title: `Rank #${cluster.rank}: ${cluster.category} — ${cluster.ward}`,
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: size / 5,
          fillColor: color,
          fillOpacity: 0.8,
          strokeColor: "#fff",
          strokeWeight: 2
        }
      });

      const infoContent = `
        <div style="max-width:220px;font-family:sans-serif;font-size:13px">
          <strong>Rank #${cluster.rank} — ${cluster.category}</strong><br/>
          <strong>${cluster.ward}</strong><br/>
          ${cluster.citizen_count} submissions · Urgency: ${cluster.urgency_score?.toFixed(1)}/5<br/>
          <span style="color:#5f6368;font-size:12px">${cluster.summary?.substring(0, 100) || ""}...</span>
        </div>`;

      const infoWindow = new window.google.maps.InfoWindow({ content: infoContent });
      marker.addListener("click", () => {
        infoWindow.open(map, marker);
        setSelected(cluster);
      });
    });
  }, [mapLoaded, clusters]);

  if (!MAPS_KEY || MAPS_KEY === "your-google-maps-api-key") {
    return (
      <div>
        <div className="page-header">
          <div className="page-title">Map View</div>
        </div>
        <div className="alert alert-info">
          ⚠️ Google Maps API key not configured. Set <code>VITE_MAPS_API_KEY</code> in your <code>.env</code> file and rebuild.
          <br /><br />
          Below is a table fallback showing cluster locations:
        </div>
        <div className="card">
          <table>
            <thead><tr><th>Rank</th><th>Category</th><th>Ward</th><th>Citizens</th><th>Urgency</th></tr></thead>
            <tbody>
              {clusters.filter(c => c.location_centroid?.lat).map(c => (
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
        </div>
      </div>
    );
  }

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

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div id="gmap" className="map-container" />
      </div>

      {selected && (
        <div className="card" style={{ marginTop: "1rem" }}>
          <strong>Selected: Rank #{selected.rank} — {selected.ward}</strong>
          <p style={{ marginTop: ".5rem", fontSize: ".875rem" }}>{selected.summary}</p>
          {selected.explanation && (
            <div className="explanation-box" style={{ marginTop: ".75rem" }}>💡 {selected.explanation}</div>
          )}
        </div>
      )}
    </div>
  );
}
