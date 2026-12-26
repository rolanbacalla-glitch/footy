"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  LogIn,
  UserPlus,
  Loader2,
  ShieldCheck,
  Eye,
  EyeOff,
  KeyRound,
  ArrowLeft,
  CheckCircle2,
} from "lucide-react";
import { PREMIER_LEAGUE_MANAGERS } from "../../data/premierLeagueManagers";
import { getBrowserPocketBase } from "../../lib/pocketbase";

export default function AuthModal({
  isOpen,
  onClose,
  onAuthSuccess,
  defaultClubId = "364",
}) {
  const [mode, setMode] = useState("login"); // "login" | "register" | "forgot"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  const [name, setName] = useState("");
  const [favouriteClubOverride, setFavouriteClubOverride] = useState(null);
  const favouriteClub = favouriteClubOverride ?? defaultClubId;
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOAuthLoading, setIsOAuthLoading] = useState(false);
  const [hasGoogleOAuth, setHasGoogleOAuth] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch("/api/auth/methods")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const providers = Array.isArray(data.oauth2Providers)
          ? data.oauth2Providers
          : [];
        setHasGoogleOAuth(
          Boolean(
            data.oauth2Enabled &&
              providers.some((p) => String(p.name).toLowerCase() === "google")
          )
        );
      })
      .catch(() => {
        // Keep email/password flow available
      });

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      active = false;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const clubList = Object.entries(PREMIER_LEAGUE_MANAGERS)
    .map(([id, info]) => ({ id, ...info }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError("");
    setErrorCode("");
    setSuccessMsg("");
  };

  const handleGoogleSignIn = async () => {
    setError("");
    setErrorCode("");
    setSuccessMsg("");
    setIsOAuthLoading(true);
    const pb = getBrowserPocketBase();

    try {
      const authData = await pb.collection("users").authWithOAuth2({
        provider: "google",
        createData: {
          favourite_club: favouriteClub,
        },
      });

      const token = authData?.token || pb.authStore.token;
      if (!token) {
        throw new Error("Google sign-in did not return a session token.");
      }

      const res = await fetch("/api/auth/oauth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });

      const data = await res.json().catch(() => ({}));
      pb.authStore.clear();

      if (!res.ok || !data.authenticated) {
        setError(data.error || "Unable to complete Google sign-in.");
        return;
      }

      onAuthSuccess(data.user);
      onClose();
    } catch (err) {
      pb.authStore.clear();
      if (err?.isAbort) return;
      const msg = String(err?.message || "");
      if (/popup|blocked|closed/i.test(msg)) {
        setError(
          "Google sign-in pop-up was closed or blocked. Allow pop-ups for this site or sign in with email and password."
        );
      } else {
        setError(msg || "Google sign-in failed. Please try again.");
      }
    } finally {
      setIsOAuthLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setErrorCode("");
    setSuccessMsg("");

    const cleanEmail = email.trim();

    if (mode === "forgot") {
      if (!cleanEmail) {
        setError("Please enter your email address.");
        return;
      }
      setIsSubmitting(true);
      try {
        const res = await fetch("/api/auth/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: cleanEmail }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || "Unable to send reset link. Please try again.");
          return;
        }
        setSuccessMsg(
          data.message ||
            "If an account exists for that email address, a password reset link has been sent."
        );
      } catch {
        setError("Network error. Please check your connection and try again.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!cleanEmail || !password) {
      setError("Please enter your email address and password.");
      return;
    }

    if (mode === "register") {
      if (password.length < 8) {
        setError("Password must be at least 8 characters long.");
        return;
      }
      if (password !== passwordConfirm) {
        setError("Passwords do not match.");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email: cleanEmail, password }
          : {
              email: cleanEmail,
              password,
              passwordConfirm,
              name: name.trim(),
              favourite_club: favouriteClub,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (data.verificationRequired) {
        setSuccessMsg(
          data.message ||
            "Account created! Please check your email inbox to verify your address before signing in."
        );
        setMode("login");
        setPassword("");
        setPasswordConfirm("");
        return;
      }

      if (!res.ok || !data.authenticated) {
        setErrorCode(data.code || "");
        setError(
          data.error ||
            (mode === "login"
              ? "Unable to sign in. Please check your details and try again."
              : "Unable to create account. Please try again.")
        );
        return;
      }

      onAuthSuccess(data.user);
      onClose();
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const titleText =
    mode === "login"
      ? "Sign in to Footy"
      : mode === "register"
        ? "Create your account"
        : "Reset your password";

  const subtitleText =
    mode === "forgot"
      ? "We will email you a link to set or reset your password"
      : "Sync your favourite club and matchday preferences";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[#0E0F12] border border-white/[0.12] shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-white/[0.07]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FF2636]/15 border border-[#FF2636]/30 flex items-center justify-center text-[#FF2636]">
              {mode === "forgot" ? (
                <KeyRound className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2
                id="auth-modal-title"
                className="text-base font-semibold text-white tracking-tight"
              >
                {titleText}
              </h2>
              <p className="text-xs text-[#8A8D96]">{subtitleText}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialogue"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#8A8D96] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        {mode !== "forgot" ? (
          <div className="px-6 pt-4">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.06]">
              <button
                type="button"
                onClick={() => switchMode("login")}
                className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  mode === "login"
                    ? "bg-white text-[#0E0F12] shadow-sm"
                    : "text-[#8A8D96] hover:text-white"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => switchMode("register")}
                className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  mode === "register"
                    ? "bg-white text-[#0E0F12] shadow-sm"
                    : "text-[#8A8D96] hover:text-white"
                }`}
              >
                Create account
              </button>
            </div>
          </div>
        ) : (
          <div className="px-6 pt-4">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A8D96] hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to sign in</span>
            </button>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-[#FF2636]/10 border border-[#FF2636]/30 text-xs text-[#FF858F] space-y-2"
            >
              <p className="leading-relaxed">{error}</p>
              {(errorCode === "INVALID_CREDENTIALS" ||
                errorCode === "EMAIL_EXISTS") && (
                <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] font-semibold">
                  {mode !== "register" && (
                    <button
                      type="button"
                      onClick={() => switchMode("register")}
                      className="text-white underline underline-offset-2 hover:text-[#D2F865] cursor-pointer"
                    >
                      Create an account
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => switchMode("forgot")}
                    className="text-white underline underline-offset-2 hover:text-[#D2F865] cursor-pointer"
                  >
                    Reset password
                  </button>
                </div>
              )}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#30D158]/10 border border-[#30D158]/30 text-xs text-[#7CEB98]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{successMsg}</p>
            </div>
          )}

          {hasGoogleOAuth && mode !== "forgot" && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isOAuthLoading || isSubmitting}
                className="w-full min-h-[44px] flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] disabled:opacity-60 border border-white/[0.12] text-sm font-medium text-white transition-colors cursor-pointer"
              >
                {isOAuthLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Connecting to Google...</span>
                  </>
                ) : (
                  <>
                    <svg
                      className="w-4 h-4 shrink-0"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        fill="#4285F4"
                        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.2 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.2C.4 8.2 0 10.1 0 12s.4 3.8 1.2 5.4l4-3.1Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.6l4 3.1c1-2.9 3.7-4.9 6.8-4.9Z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-[#63666F]">
                <span className="h-px flex-1 bg-white/[0.08]" />
                <span>or with email</span>
                <span className="h-px flex-1 bg-white/[0.08]" />
              </div>
            </>
          )}

          {mode === "register" && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-xs font-medium text-[#D4D6DC] mb-1.5"
              >
                Display name
              </label>
              <input
                id="auth-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Alex Ferguson"
                autoComplete="name"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm text-white placeholder-[#63666F] focus:outline-none focus:border-white/30"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-medium text-[#D4D6DC] mb-1.5"
            >
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.co.uk"
              autoComplete="email"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm text-white placeholder-[#63666F] focus:outline-none focus:border-white/30"
            />
          </div>

          {mode !== "forgot" && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-[#D4D6DC]"
                >
                  Password
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => switchMode("forgot")}
                    className="text-[11px] font-medium text-[#8A8D96] hover:text-white transition-colors cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === "register" ? "At least 8 characters" : "Enter password"
                  }
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  className="w-full pl-3.5 pr-11 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm text-white placeholder-[#63666F] focus:outline-none focus:border-white/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#8A8D96] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          )}

          {mode === "register" && (
            <>
              <div>
                <label
                  htmlFor="auth-password-confirm"
                  className="block text-xs font-medium text-[#D4D6DC] mb-1.5"
                >
                  Confirm password
                </label>
                <div className="relative">
                  <input
                    id="auth-password-confirm"
                    type={showPasswordConfirm ? "text" : "password"}
                    required
                    value={passwordConfirm}
                    onChange={(e) => setPasswordConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    className="w-full pl-3.5 pr-11 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm text-white placeholder-[#63666F] focus:outline-none focus:border-white/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswordConfirm((prev) => !prev)}
                    aria-label={
                      showPasswordConfirm
                        ? "Hide confirm password"
                        : "Show confirm password"
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#8A8D96] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    {showPasswordConfirm ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-favourite-club"
                  className="block text-xs font-medium text-[#D4D6DC] mb-1.5"
                >
                  Favourite club
                </label>
                <select
                  id="auth-favourite-club"
                  value={favouriteClub}
                  onChange={(e) => setFavouriteClubOverride(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#16181D] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-white/30"
                >
                  {clubList.map((club) => (
                    <option key={club.id} value={club.id}>
                      {club.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={isSubmitting || isOAuthLoading}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF2636] hover:bg-[#E01E2D] disabled:opacity-60 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {mode === "login"
                    ? "Signing in..."
                    : mode === "register"
                      ? "Creating account..."
                      : "Sending reset link..."}
                </span>
              </>
            ) : mode === "login" ? (
              <>
                <LogIn className="w-4 h-4" />
                <span>Sign in</span>
              </>
            ) : mode === "register" ? (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Create account</span>
              </>
            ) : (
              <>
                <KeyRound className="w-4 h-4" />
                <span>Send password reset link</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
