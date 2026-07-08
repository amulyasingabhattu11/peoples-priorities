import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { createUserWithEmailAndPassword, GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth } from "../firebase.js";

const provider = new GoogleAuthProvider();

export default function SignupPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  async function handleSignup(e) {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    try {
      await createUserWithEmailAndPassword(auth, email, password);
      // onAuthStateChanged in App.jsx will pick up the new user and redirect automatically
    } catch (err) {
      if (err.code === "auth/email-already-in-use") {
        setError("An account with this email already exists. Try signing in instead.");
      } else if (err.code === "auth/invalid-email") {
        setError("Please enter a valid email address.");
      } else if (err.code === "auth/weak-password") {
        setError("Password is too weak. Use at least 6 characters.");
      } else if (err.code === "auth/operation-not-allowed") {
        setError("Email/password sign-up is not enabled. Enable it in the Firebase Console → Authentication → Sign-in method.");
      } else {
        setError(`Sign-up failed: ${err.code || err.message}`);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignup() {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      console.error("Google sign-up error:", err.code, err.message);
      if (err.code === "auth/popup-blocked") {
        setError("Popup was blocked by your browser. Please allow popups for this site.");
      } else if (err.code === "auth/popup-closed-by-user") {
        setError("Sign-up popup was closed. Please try again.");
      } else if (err.code === "auth/unauthorized-domain") {
        setError(`This domain (${window.location.hostname}) is not authorized in Firebase. Add it under Authentication → Settings → Authorized domains in the Firebase Console.`);
      } else if (err.code === "auth/operation-not-allowed") {
        setError("Google sign-in is not enabled. Enable it in the Firebase Console → Authentication → Sign-in method.");
      } else {
        setError(`Google sign-up failed: ${err.code || err.message}`);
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
          <p style={{ color: "var(--color-text-secondary)", marginTop: ".25rem" }}>MP Office Dashboard — Create Account</p>
        </div>

        <div className="card">
          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSignup}>
            <div style={{ marginBottom: "1rem" }}>
              <label style={{ display: "block", marginBottom: ".25rem", fontWeight: 500 }}>Email</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                style={{ width: "100%", padding: ".6rem .75rem", border: "1px solid var(--color-border)", borderRadius: "var(--radius)", fontSize: ".9rem" }}
                placeholder="staff@mpoffice.gov.in" required />
            </div>
            <div style={{ marginBottom: "1rem" }}>
              <label style={{ display: "block", marginBottom: ".25rem", fontWeight: 500 }}>Password</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                style={{ width: "100%", padding: ".6rem .75rem", border: "1px solid var(--color-border)", borderRadius: "var(--radius)", fontSize: ".9rem" }}
                placeholder="At least 6 characters" required />
            </div>
            <div style={{ marginBottom: "1.25rem" }}>
              <label style={{ display: "block", marginBottom: ".25rem", fontWeight: 500 }}>Confirm Password</label>
              <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}
                style={{ width: "100%", padding: ".6rem .75rem", border: "1px solid var(--color-border)", borderRadius: "var(--radius)", fontSize: ".9rem" }}
                placeholder="••••••••" required />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={loading}>
              {loading ? <><span className="spinner" /> Creating account...</> : "Create Account"}
            </button>
          </form>

          <div style={{ display: "flex", alignItems: "center", gap: ".75rem", margin: "1rem 0" }}>
            <div style={{ flex: 1, height: "1px", background: "var(--color-border)" }} />
            <span style={{ color: "var(--color-text-secondary)", fontSize: ".8rem" }}>or</span>
            <div style={{ flex: 1, height: "1px", background: "var(--color-border)" }} />
          </div>

          <button className="btn btn-outline" style={{ width: "100%", justifyContent: "center" }} onClick={handleGoogleSignup} disabled={loading}>
            <svg width="18" height="18" viewBox="0 0 18 18"><path fill="#4285f4" d="M16.51 8H8.98v3h4.3c-.18 1-.74 1.48-1.6 2.04v2.01h2.6a7.8 7.8 0 0 0 2.38-5.88c0-.57-.05-.66-.15-1.18z"/><path fill="#34a853" d="M8.98 17c2.16 0 3.97-.72 5.3-1.94l-2.6-2a4.8 4.8 0 0 1-7.18-2.54H1.83v2.07A8 8 0 0 0 8.98 17z"/><path fill="#fbbc05" d="M4.5 10.52a4.8 4.8 0 0 1 0-3.04V5.41H1.83a8 8 0 0 0 0 7.18l2.67-2.07z"/><path fill="#ea4335" d="M8.98 4.18c1.17 0 2.23.4 3.06 1.2l2.3-2.3A8 8 0 0 0 1.83 5.4L4.5 7.49a4.77 4.77 0 0 1 4.48-3.3z"/></svg>
            Sign Up with Google
          </button>

          <p style={{ textAlign: "center", marginTop: "1.25rem", fontSize: ".85rem", color: "var(--color-text-secondary)" }}>
            Already have an account? <Link to="/login" style={{ color: "var(--color-primary)", fontWeight: 500 }}>Sign In</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
