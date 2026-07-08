import { useState } from "react";
import { Link } from "react-router-dom";
import { signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth } from "../firebase.js";

const provider = new GoogleAuthProvider();

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function handleEmailLogin(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setError(err.code === "auth/invalid-credential"
        ? "Invalid email or password."
        : "Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      console.error("Google sign-in error:", err.code, err.message);
      if (err.code === "auth/popup-blocked") {
        setError("Popup was blocked by your browser. Please allow popups for this site.");
      } else if (err.code === "auth/popup-closed-by-user") {
        setError("Sign-in popup was closed. Please try again.");
      } else if (err.code === "auth/unauthorized-domain") {
        setError(`This domain (${window.location.hostname}) is not authorized in Firebase. Add it under Authentication → Settings → Authorized domains in the Firebase Console.`);
      } else if (err.code === "auth/operation-not-allowed") {
        setError("Google sign-in is not enabled. Enable it in the Firebase Console → Authentication → Sign-in method.");
      } else {
        setError(`Google sign-in failed: ${err.code || err.message}`);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--color-bg)", padding: "1rem" }}>
      <div style={{ width: "100%", maxWidth: "400px" }}>
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <div style={{ fontSize: "2.5rem", marginBottom: ".5rem" }}>🗳️</div>
          <h1 style={{ fontSize: "1.4rem", fontWeight: 700 }}>People's Priorities</h1>
          <p style={{ color: "var(--color-text-secondary)", marginTop: ".25rem" }}>MP Office Dashboard — Sign In</p>
        </div>

        <div className="card">
          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleEmailLogin}>
            <div style={{ marginBottom: "1rem" }}>
              <label style={{ display: "block", marginBottom: ".25rem", fontWeight: 500 }}>Email</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                style={{ width: "100%", padding: ".6rem .75rem", border: "1px solid var(--color-border)", borderRadius: "var(--radius)", fontSize: ".9rem" }}
                placeholder="staff@mpoffice.gov.in" required />
            </div>
            <div style={{ marginBottom: "1.25rem" }}>
              <label style={{ display: "block", marginBottom: ".25rem", fontWeight: 500 }}>Password</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                style={{ width: "100%", padding: ".6rem .75rem", border: "1px solid var(--color-border)", borderRadius: "var(--radius)", fontSize: ".9rem" }}
                placeholder="••••••••" required />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={loading}>
              {loading ? <><span className="spinner" /> Signing in...</> : "Sign In with Email"}
            </button>
          </form>

          <div style={{ display: "flex", alignItems: "center", gap: ".75rem", margin: "1rem 0" }}>
            <div style={{ flex: 1, height: "1px", background: "var(--color-border)" }} />
            <span style={{ color: "var(--color-text-secondary)", fontSize: ".8rem" }}>or</span>
            <div style={{ flex: 1, height: "1px", background: "var(--color-border)" }} />
          </div>

          <button className="btn btn-outline" style={{ width: "100%", justifyContent: "center" }} onClick={handleGoogleLogin} disabled={loading}>
            <svg width="18" height="18" viewBox="0 0 18 18"><path fill="#4285f4" d="M16.51 8H8.98v3h4.3c-.18 1-.74 1.48-1.6 2.04v2.01h2.6a7.8 7.8 0 0 0 2.38-5.88c0-.57-.05-.66-.15-1.18z"/><path fill="#34a853" d="M8.98 17c2.16 0 3.97-.72 5.3-1.94l-2.6-2a4.8 4.8 0 0 1-7.18-2.54H1.83v2.07A8 8 0 0 0 8.98 17z"/><path fill="#fbbc05" d="M4.5 10.52a4.8 4.8 0 0 1 0-3.04V5.41H1.83a8 8 0 0 0 0 7.18l2.67-2.07z"/><path fill="#ea4335" d="M8.98 4.18c1.17 0 2.23.4 3.06 1.2l2.3-2.3A8 8 0 0 0 1.83 5.4L4.5 7.49a4.77 4.77 0 0 1 4.48-3.3z"/></svg>
            Sign In with Google
          </button>

          <p style={{ textAlign: "center", marginTop: "1.25rem", fontSize: ".85rem", color: "var(--color-text-secondary)" }}>
            Don't have an account? <Link to="/signup" style={{ color: "var(--color-primary)", fontWeight: 500 }}>Create Account</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
