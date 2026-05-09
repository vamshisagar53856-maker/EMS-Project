// src/pages/auth/LoginPage.jsx
// ============================================================
// FIX SUMMARY:
//   1. useEffect is declared UNCONDITIONALLY at the top — not
//      after any early return or inside a condition block.
//      This directly fixes "React Hook called conditionally".
//   2. The early-return redirect check is now in the useEffect,
//      not as an if-block before hooks.
//   3. Loading overlay covers the form while auth state resolves,
//      preventing flicker.
//   4. setIsLoading(false) always runs (finally block) — no
//      hanging spinner on error.
// ============================================================

import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { getDashboardPath } from "../../components/common/ProtectedRoute";

export default function LoginPage() {
  const { login, resetPassword, currentUser, userProfile, loading } = useAuth();
  const navigate = useNavigate();

  const [email,        setEmail]        = useState("");
  const [password,     setPassword]     = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showReset,    setShowReset]    = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError,    setFormError]    = useState("");
  const [resetMsg,     setResetMsg]     = useState("");

  // ── FIX: useEffect is ALWAYS called here, never conditionally ──
  // This redirects an already-logged-in user to their dashboard.
  // Putting this in useEffect (rather than as an early return above
  // the hooks) ensures hooks are never skipped.
  useEffect(() => {
    if (!loading && currentUser && userProfile) {
      navigate(getDashboardPath(userProfile.role), { replace: true });
    }
  }, [loading, currentUser, userProfile, navigate]);

  // ── Handle login form submit ─────────────────────────────
  async function handleLogin(e) {
    e.preventDefault();
    setFormError("");
    setIsSubmitting(true);
    try {
      await login(email.trim(), password);
      // onAuthStateChanged in AuthContext will fire, update userProfile,
      // and the useEffect above will trigger the redirect automatically.
    } catch (err) {
      setFormError(friendlyError(err.code));
    } finally {
      // Always release the button — even on success (component may
      // unmount from redirect before this runs, which is fine)
      setIsSubmitting(false);
    }
  }

  // ── Handle forgot-password form submit ───────────────────
  async function handleReset(e) {
    e.preventDefault();
    setFormError("");
    setResetMsg("");
    setIsSubmitting(true);
    try {
      await resetPassword(email.trim());
      setResetMsg("Reset email sent! Check your inbox (and spam folder).");
    } catch (err) {
      setFormError(friendlyError(err.code));
    } finally {
      setIsSubmitting(false);
    }
  }

  // ── While auth is still initialising, show full-screen loader ──
  // This prevents the login form from flashing before we know
  // the user is already logged in.
  if (loading) {
    return (
      <div className="hrms-loading-screen">
        <div className="hrms-spinner" />
        <p className="hrms-loading-msg">Loading…</p>
      </div>
    );
  }

  // ── Render ────────────────────────────────────────────────
  return (
    <div className="login-page">
      {/* ── Left branding panel ──────────────────────────── */}
      <div className="login-brand">
        <div className="login-brand-inner">
          <div className="login-logo">
  <img
    src="/logo.png"
    alt="Samriddhi Anveshana Logo"
    className="login-logo-image"
  />
</div>
          <h1 className="login-brand-name">Samriddhi Anveshana</h1>
          <p className="login-brand-tagline">HR Management System</p>
          <div className="login-brand-features">
            {[
              { icon: "🏢", text: "Unified workforce management"  },
              { icon: "📊", text: "Real-time attendance tracking" },
              { icon: "✅", text: "Task & project management"     },
              { icon: "🔐", text: "Role-based secure access"      },
            ].map(({ icon, text }) => (
              <div className="login-feature-item" key={text}>
                <span className="login-feature-icon">{icon}</span>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Right form panel ─────────────────────────────── */}
      <div className="login-form-panel">
        <div className="login-form-card">
          <h2 className="login-form-title">
            {showReset ? "Reset Password" : "Welcome back"}
          </h2>
          <p className="login-form-subtitle">
            {showReset
              ? "Enter your email and we'll send you a reset link."
              : "Sign in to access your portal."}
          </p>

          {/* Feedback banners */}
          {formError && (
            <div className="login-error" role="alert">{formError}</div>
          )}
          {resetMsg && (
            <div className="login-success" role="status">{resetMsg}</div>
          )}

          {/* Form — switches between login and reset modes */}
          <form
            onSubmit={showReset ? handleReset : handleLogin}
            className="login-form"
            noValidate
          >
            {/* Email field — shown in both modes */}
            <div className="form-group">
              <label htmlFor="lp-email">Email Address</label>
              <input
                id="lp-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@samriddhianveshana.in"
                autoComplete="email"
                required
                disabled={isSubmitting}
              />
            </div>

            {/* Password field — login mode only */}
            {!showReset && (
              <div className="form-group">
                <label htmlFor="lp-password">Password</label>
                <div className="input-with-icon">
                  <input
                    id="lp-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    disabled={isSubmitting}
                  />
                  <button
                    type="button"
                    className="input-icon-btn"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    tabIndex={-1}
                  >
                    {showPassword ? "🙈" : "👁️"}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              className="login-btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? "Please wait…"
                : showReset
                ? "Send Reset Email"
                : "Sign In"}
            </button>
          </form>

          {/* Toggle between login and reset */}
          <div className="login-form-footer">
            {showReset ? (
              <button
                className="login-link-btn"
                onClick={() => { setShowReset(false); setFormError(""); setResetMsg(""); }}
              >
                ← Back to sign in
              </button>
            ) : (
              <button
                className="login-link-btn"
                onClick={() => { setShowReset(true); setFormError(""); }}
              >
                Forgot password?
              </button>
            )}
          </div>

          <p className="login-note">
            Don't have an account? Contact your HR Administrator to get access.
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Firebase error code → human-readable message ─────────
function friendlyError(code) {
  const map = {
    "auth/user-not-found":       "No account found with this email.",
    "auth/wrong-password":       "Incorrect password. Please try again.",
    "auth/invalid-credential":   "Invalid email or password.",
    "auth/invalid-email":        "Please enter a valid email address.",
    "auth/too-many-requests":    "Too many failed attempts. Reset your password or try later.",
    "auth/user-disabled":        "Your account has been disabled. Contact HR.",
    "auth/network-request-failed": "Network error. Check your connection and try again.",
  };
  return map[code] ?? "Something went wrong. Please try again.";
}
