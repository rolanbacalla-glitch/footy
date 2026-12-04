"use client";

import React, { useState, useEffect } from "react";
import { X, LogIn, UserPlus, Loader2, ShieldCheck } from "lucide-react";
import { PREMIER_LEAGUE_MANAGERS } from "../../data/premierLeagueManagers";

export default function AuthModal({
  isOpen,
  onClose,
  onAuthSuccess,
  defaultClubId = "364",
}) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [name, setName] = useState("");
  const [favouriteClub, setFavouriteClub] = useState(defaultClubId);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const clubList = Object.entries(PREMIER_LEAGUE_MANAGERS)
    .map(([id, info]) => ({ id, ...info }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!email.trim() || !password) {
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
          ? { email: email.trim(), password }
          : {
              email: email.trim(),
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
      if (!res.ok || !data.authenticated) {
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[#0E0F12] border border-white/[0.12] shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-white/[0.07]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FF2636]/15 border border-[#FF2636]/30 flex items-center justify-center text-[#FF2636]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="auth-modal-title"
                className="text-base font-semibold text-white tracking-tight"
              >
                {mode === "login" ? "Sign in to Footy" : "Create your account"}
              </h2>
              <p className="text-xs text-[#8A8D96]">
                Sync your favourite club and matchday preferences
              </p>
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
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.06]">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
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
              onClick={() => {
                setMode("register");
                setError("");
              }}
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

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-[#FF2636]/10 border border-[#FF2636]/30 text-xs text-[#FF6B76]"
            >
              {error}
            </div>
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

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-[#D4D6DC] mb-1.5"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                mode === "register" ? "At least 8 characters" : "Enter password"
              }
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm text-white placeholder-[#63666F] focus:outline-none focus:border-white/30"
            />
          </div>

          {mode === "register" && (
            <>
              <div>
                <label
                  htmlFor="auth-password-confirm"
                  className="block text-xs font-medium text-[#D4D6DC] mb-1.5"
                >
                  Confirm password
                </label>
                <input
                  id="auth-password-confirm"
                  type="password"
                  required
                  value={passwordConfirm}
                  onChange={(e) => setPasswordConfirm(e.target.value)}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm text-white placeholder-[#63666F] focus:outline-none focus:border-white/30"
                />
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
                  onChange={(e) => setFavouriteClub(e.target.value)}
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
            disabled={isSubmitting}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF2636] hover:bg-[#E01E2D] disabled:opacity-60 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {mode === "login" ? "Signing in..." : "Creating account..."}
                </span>
              </>
            ) : mode === "login" ? (
              <>
                <LogIn className="w-4 h-4" />
                <span>Sign in</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Create account</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
