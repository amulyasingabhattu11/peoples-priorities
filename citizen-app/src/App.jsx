import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import SubmitPage from "./pages/SubmitPage.jsx";
import StatusPage from "./pages/StatusPage.jsx";

export default function App() {
  return (
    <BrowserRouter>
      <header className="app-header">
        <h1>🗳️ People's Priorities</h1>
        <p>Tell your MP what your community needs</p>
        <nav className="nav-links">
          <a href="/submit">Submit Request</a>
          <a href="/status">Check Status</a>
        </nav>
      </header>
      <main className="container">
        <Routes>
          <Route path="/" element={<Navigate to="/submit" replace />} />
          <Route path="/submit" element={<SubmitPage />} />
          <Route path="/status" element={<StatusPage />} />
        </Routes>
      </main>
    </BrowserRouter>
  );
}
