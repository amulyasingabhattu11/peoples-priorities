import { BrowserRouter, Routes, Route, Navigate, Link, useLocation } from "react-router-dom";
import { useState, useEffect } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth } from "./firebase.js";
import LoginPage from "./pages/LoginPage.jsx";
import SignupPage from "./pages/SignupPage.jsx";
import PriorityListPage from "./pages/PriorityListPage.jsx";
import MapViewPage from "./pages/MapViewPage.jsx";
import ClusterDetailPage from "./pages/ClusterDetailPage.jsx";
import WeightTunerPage from "./pages/WeightTunerPage.jsx";

function AuthGuard({ user, children }) {
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function NavBar({ user }) {
  const location = useLocation();
  if (!user) return null;

  const navItems = [
    { path: "/", label: "📋 Priority List" },
    { path: "/map", label: "🗺️ Map View" },
    { path: "/weights", label: "⚖️ Weight Tuner" }
  ];

  return (
    <nav className="sidebar">
      <div className="sidebar-brand">
        <span className="sidebar-logo">🗳️</span>
        <div>
          <div className="sidebar-title">People's Priorities</div>
          <div className="sidebar-sub">MP Office Dashboard</div>
        </div>
      </div>
      <ul className="nav-list">
        {navItems.map(item => (
          <li key={item.path}>
            <Link to={item.path} className={`nav-item ${location.pathname === item.path ? "active" : ""}`}>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
      <div className="sidebar-footer">
        <span className="user-email">{user.email}</span>
        <button className="btn-signout" onClick={() => signOut(auth)}>Sign out</button>
      </div>
    </nav>
  );
}

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = loading

  useEffect(() => {
    return onAuthStateChanged(auth, u => setUser(u));
  }, []);

  if (user === undefined) {
    return <div className="loading-screen"><span className="spinner-lg" /> Loading...</div>;
  }

  return (
    <BrowserRouter>
      <div className="app-layout">
        <NavBar user={user} />
        <main className="main-content">
          <Routes>
            <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
            <Route path="/signup" element={user ? <Navigate to="/" replace /> : <SignupPage />} />
            <Route path="/" element={<AuthGuard user={user}><PriorityListPage /></AuthGuard>} />
            <Route path="/map" element={<AuthGuard user={user}><MapViewPage /></AuthGuard>} />
            <Route path="/cluster/:id" element={<AuthGuard user={user}><ClusterDetailPage /></AuthGuard>} />
            <Route path="/weights" element={<AuthGuard user={user}><WeightTunerPage /></AuthGuard>} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
