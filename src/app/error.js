"use client";

import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function GlobalError({ error, reset }) {
  return (
    <div className="min-h-screen bg-[#141518] text-[#F2F3F5] flex items-center justify-center p-6">
      <div className="kpi-deck-card max-w-md w-full p-7 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#F26E7C]/15 text-[#F26E7C] flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-xl font-semibold text-white">
            Something went wrong
          </h1>
          <p className="text-xs text-[#8A8D96] leading-relaxed">
            Football Insights hit an unexpected issue while loading this view. Your account and saved club preference are safe.
          </p>
          {error?.digest && (
            <p className="text-[11px] font-mono text-[#5E616B] pt-1">
              Ref: {error.digest}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => reset?.()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#D2F865] text-[#0E100C] text-xs font-semibold hover:brightness-105 transition cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Try again
        </button>
      </div>
    </div>
  );
}
