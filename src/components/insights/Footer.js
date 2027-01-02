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

const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "";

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
          ©{" "}
          <span suppressHydrationWarning>
            {new Date().toLocaleDateString("en-GB", {
              year: "numeric",
              timeZone: "Europe/London",
            })}
          </span>{" "}
          Football Insights · Personal, non-commercial UK football tracker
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
              className="py-1 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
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
                    <strong className="text-white">Football Insights</strong> is a personal, non-commercial web app created for UK football followers to track daily fixtures, live scores, league standings, club news, and tactical breakdowns.
                  </p>
                  <p>
                    It carries no advertising, paid subscriptions, affiliate links, or commercial monetisation. Coverage spans the Premier League, FA Cup, EFL Cup, Community Shield, and UEFA club competitions (Champions League, Europa League, and Conference League), with all kick-off times displayed in UK time (GMT/BST).
                  </p>
                </>
              )}

              {modalType === "privacy" && (
                <>
                  <p>
                    Football Insights is operated as a personal, non-commercial project. If you browse as a guest, no personal account data is collected.
                  </p>
                  <p>
                    If you choose to create an optional account, your display name, email address, password (securely hashed by our authentication service), and selected favourite club are processed solely to provide sign-in and personalise your workspace—on the lawful basis of your consent and providing the requested feature under <strong className="text-white">UK GDPR</strong> and the <strong className="text-white">Data Protection Act 2018</strong>.
                  </p>
                  <p>
                    Your details are never sold, shared for marketing, or used for advertising, and are retained only while your account remains active. External sports feeds, club crests, publisher news links, and optional BBC Radio 5 Live audio streams connect to third-party services governed by their own privacy notices.
                  </p>
                  <p>
                    Under UK data protection law, you have the right to access, correct, or erase your account data, or withdraw consent at any time. You can sign out from the header or contact the site operator
                    {CONTACT_EMAIL ? (
                      <>
                        {" "}at{" "}
                        <a
                          href={`mailto:${CONTACT_EMAIL}`}
                          className="text-[#D2F865] hover:underline"
                        >
                          {CONTACT_EMAIL}
                        </a>
                      </>
                    ) : null}{" "}
                    to request updates or account deletion. You also have the right to lodge a complaint with the UK{" "}
                    <a
                      href="https://ico.org.uk/make-a-complaint/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#D2F865] hover:underline"
                    >
                      Information Commissioner&apos;s Office (ICO)
                    </a>
                    .
                  </p>
                </>
              )}

              {modalType === "cookies" && (
                <>
                  <p>
                    In line with the UK <strong className="text-white">Privacy and Electronic Communications Regulations (PECR)</strong>, Football Insights uses only strictly necessary cookies and user-requested functional browser storage—no analytics, advertising cookies, or cross-site trackers are used.
                  </p>
                  <ul className="list-disc pl-5 space-y-1.5 text-[#D4D6DC]/90">
                    <li>
                      <strong className="text-white">Session cookie (strictly necessary):</strong> An HTTP-only cookie set only when you sign in to keep your account session active securely. It is cleared when you sign out.
                    </li>
                    <li>
                      <strong className="text-white">Local storage (user preferences &amp; alerts):</strong> Stored locally on your device to remember your last opened section, selected club, and any tactical watch alerts you create.
                    </li>
                    <li>
                      <strong className="text-white">Offline cache (service worker):</strong> Caches core app assets and recent public sports feeds locally for faster loading and offline viewing. Sign-in and account endpoints are never cached.
                    </li>
                  </ul>
                  <p className="text-xs text-[#8A8D96]">
                    Because no non-essential tracking or marketing cookies are set, no tracking consent banner is required under UK PECR. You can clear cookies, local storage, and cached files at any time in your browser settings.
                  </p>
                </>
              )}

              {modalType === "terms" && (
                <>
                  <p>
                    Football Insights is made available strictly for <strong className="text-white">personal, non-commercial use</strong> on an &ldquo;as is&rdquo;, best-efforts basis. Please do not scrape, redistribute, or commercially exploit the app or any third-party feeds surfaced through it.
                  </p>
                  <p>
                    Match information, statistics, expected goals (xG), On-Ball Value (OBV) views, and recruitment comparisons are provided for informational and analytical interest only—not as betting, financial, or professional advice.
                  </p>
                  <p>
                    Live scores, fixtures, broadcast details, and standings depend on external feeds and may occasionally be delayed, incomplete, or temporarily unavailable. Please check critical kick-off times and broadcast listings with official club or competition channels.
                  </p>
                  <p>
                    Account holders are responsible for keeping their sign-in credentials secure and using the app lawfully. These terms are governed by the laws of England and Wales.
                  </p>
                </>
              )}

              {modalType === "notices" && (
                <>
                  <p>
                    Football Insights is a personal, non-commercial project and is not affiliated with, endorsed by, or sponsored by the Premier League, The FA, EFL, UEFA, any individual football club, the BBC, or any third-party sports data provider.
                  </p>
                  <p>
                    Club names, crests, and competition titles remain the trademarks and intellectual property of their respective owners and are displayed strictly for non-commercial identification and informational reference. News headlines and summaries link directly to the original publishers, who retain copyright in their reporting.
                  </p>
                  <p>
                    Live fixtures, standings, club headlines, and player appearance splits come from public sports and news feeds. Optional BBC Radio 5 Live audio is streamed directly from the BBC for personal, non-commercial listening subject to BBC Terms of Use. Certain tactical visuals—including selected xG/OBV models, momentum curves, and illustrative squad benchmarks in Transfer Scout—are modelled estimates rather than official licensed tracking data.
                  </p>
                  <p className="text-xs text-[#8A8D96]">
                    If you are a rights holder and have a concern regarding any badge, feed, or attribution shown here, please contact the site operator
                    {CONTACT_EMAIL ? (
                      <>
                        {" "}at{" "}
                        <a
                          href={`mailto:${CONTACT_EMAIL}`}
                          className="text-[#D2F865] hover:underline"
                        >
                          {CONTACT_EMAIL}
                        </a>
                      </>
                    ) : null}{" "}
                    for prompt correction or removal.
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
