"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";

const FOOTER_LINKS = [
  { id: "about", label: "About", heading: "About Football Insights" },
  { id: "privacy", label: "Privacy", heading: "Privacy Notice" },
  { id: "cookies", label: "Cookies & Storage", heading: "Cookies & Local Storage" },
  { id: "terms", label: "Terms", heading: "Terms of Use" },
  { id: "notices", label: "Data & Notices", heading: "Data & Trademark Notices" },
];

export default function Footer() {
  const [modalType, setModalType] = useState(null);

  useEffect(() => {
    if (!modalType) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setModalType(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [modalType]);

  const activeLink = FOOTER_LINKS.find((item) => item.id === modalType) || null;
  const headingId = "footer-info-modal-title";

  return (
    <>
      <footer className="w-full pt-8 pb-6 mt-4 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8A8D96]">
        <div>
          © <span suppressHydrationWarning>{new Date().toLocaleDateString("en-GB", { year: "numeric", timeZone: "Europe/London" })}</span>{" "}Football Insights · Independent football scores &amp; tactical tracker
        </div>

        <nav
          aria-label="Footer information links"
          className="flex flex-wrap items-center justify-center sm:justify-end gap-x-4 gap-y-1.5"
        >
          {FOOTER_LINKS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setModalType(item.id)}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {item.label}
            </button>
          ))}
        </nav>
      </footer>

      {activeLink && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={headingId}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
          onClick={() => setModalType(null)}
        >
          <div
            className="glass-card-deep relative w-full max-w-lg p-6 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-white/[0.08] mb-4 gap-3">
              <h3 id={headingId} className="font-display text-lg font-semibold text-white">
                {activeLink.heading}
              </h3>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#8A8D96] hover:text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-sm text-[#B7BAC3] space-y-3 leading-relaxed max-h-[60vh] overflow-y-auto pr-1">
              {modalType === "about" && (
                <>
                  <p>
                    <strong className="text-white">Football Insights</strong> is an independent web app for following daily match schedules, live scores, league standings, club news, and tactical breakdowns.
                  </p>
                  <p>
                    Coverage spans the Premier League, FA Cup, EFL Cup, Community Shield, and UEFA club competitions (Champions League, Europa League, and Conference League), alongside single-club season schedules, shot maps, player dossiers, and recruitment comparisons.
                  </p>
                </>
              )}

              {modalType === "privacy" && (
                <>
                  <p>
                    If you browse as a guest, no account data is collected. If you create an account, your display name, email address, password (handled securely by our authentication service), and selected favourite club are stored strictly to maintain your sign-in session and personalise your workspace.
                  </p>
                  <p>
                    Your personal data is never sold or used for advertising. When you load live scores, club news, club crests, or play optional BBC Radio 5 Live audio while signed in, your browser connects to those external services directly or through our server feeds under their own privacy policies.
                  </p>
                  <p>
                    Under UK GDPR and the Data Protection Act 2018, you have the right to access, correct, or delete your account data. You can sign out at any time from the header, or contact the site administrator to request account updates or removal.
                  </p>
                </>
              )}

              {modalType === "cookies" && (
                <>
                  <p>
                    Football Insights uses only strictly necessary cookies and local browser storage—no advertising cookies or third-party marketing trackers are used.
                  </p>
                  <ul className="list-disc pl-5 space-y-1.5 text-[#D4D6DC]/90">
                    <li>
                      <strong className="text-white">Session cookie (essential):</strong> An HTTP-only cookie set when you sign in to keep your account session active securely. It is cleared when you sign out.
                    </li>
                    <li>
                      <strong className="text-white">Local storage (preferences &amp; alerts):</strong> Remembers your last opened section, selected club, and any browser-local tactical watch alerts you configure on this device.
                    </li>
                    <li>
                      <strong className="text-white">Offline cache (service worker):</strong> Caches core app files and recent public sports feeds locally so pages load faster and remain readable offline. Sign-in and account endpoints are never cached.
                    </li>
                  </ul>
                  <p className="text-xs text-[#8A8D96]">
                    Because only essential storage is used, no optional tracking toggles or consent banner are required.
                  </p>
                </>
              )}

              {modalType === "terms" && (
                <>
                  <p>
                    Match information, statistics, expected goals (xG), On-Ball Value (OBV) views, and recruitment comparisons are provided for informational and analytical use only—not as betting, financial, or professional advice.
                  </p>
                  <p>
                    Live scores, schedules, broadcast details, and standings depend on external feeds and may occasionally be delayed, incomplete, or temporarily unavailable. Please verify critical fixture times with official club or competition channels.
                  </p>
                  <p>
                    Account holders are responsible for keeping their sign-in credentials secure and using the app lawfully.
                  </p>
                </>
              )}

              {modalType === "notices" && (
                <>
                  <p>
                    Football Insights is an independent project and is not affiliated with, endorsed by, or sponsored by the Premier League, The FA, EFL, UEFA, any individual football club, BBC, or any third-party sports data provider. Club names, crests, and competition titles remain the property of their respective owners.
                  </p>
                  <p>
                    Live fixtures, standings, club headlines, and player appearance splits come from public sports and news feeds. Certain tactical visuals—including selected xG/OBV models, momentum curves, and illustrative squad benchmarks in Transfer Scout—are modeled estimates rather than official licensed tracking data.
                  </p>
                </>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-white/[0.08] flex justify-end">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="px-5 py-2 rounded-full lime-pill text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
