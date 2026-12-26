"use client";

import React from "react";
import Image from "next/image";

export default function FootballLogo({ className = "w-8 h-8" }) {
  return (
    <div className={`relative flex items-center justify-center shrink-0 select-none ${className}`}>
      <Image
        src="/football-icon.png"
        alt="Football Insights"
        width={64}
        height={64}
        priority
        className="w-full h-full object-contain drop-shadow-[0_2px_8px_rgba(255,255,255,0.16)] group-hover:scale-105 transition-transform"
      />
    </div>
  );
}
