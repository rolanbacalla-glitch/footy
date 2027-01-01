import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#141518] text-[#F2F3F5] flex items-center justify-center p-6">
      <div className="kpi-deck-card max-w-md w-full p-8 text-center space-y-4">
        <p className="text-xs font-mono text-[#D2F865] tabular-nums">404</p>
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-semibold text-white tracking-tight">
            Page not found
          </h1>
          <p className="text-sm text-[#8A8D96] leading-relaxed">
            That route does not exist on Football Insights. Return to Match Centre to continue tracking today&apos;s fixtures and standings.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[#D2F865] text-[#0E100C] text-xs font-semibold hover:brightness-105 transition"
        >
          Back to Match Centre
        </Link>
      </div>
    </div>
  );
}
