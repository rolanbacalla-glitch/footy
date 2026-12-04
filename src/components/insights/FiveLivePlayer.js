"use client";

import React, { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { Radio, Play, Square, ExternalLink } from "lucide-react";

const FIVE_LIVE_STREAM_URL =
  "https://as-hls-ww-live.akamaized.net/pool_89021708/live/ww/bbc_radio_five_live/bbc_radio_five_live.isml/bbc_radio_five_live-audio%3d96000.norewind.m3u8";
const FIVE_LIVE_WEB_URL =
  "https://www.bbc.co.uk/sounds/play/live:bbc_radio_five_live";

export default function FiveLivePlayer() {
  const audioRef = useRef(null);
  const hlsRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasError, setHasError] = useState(false);

  const destroyHls = () => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      destroyHls();
    };
  }, []);

  const stopPlayback = () => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    destroyHls();
    setIsPlaying(false);
  };

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      stopPlayback();
      return;
    }

    setHasError(false);
    destroyHls();

    try {
      if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
        hlsRef.current = hls;

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data?.fatal) {
            destroyHls();
            setHasError(true);
            setIsPlaying(false);
          }
        });

        hls.loadSource(FIVE_LIVE_STREAM_URL);
        hls.attachMedia(audio);
        await new Promise((resolve, reject) => {
          hls.once(Hls.Events.MANIFEST_PARSED, resolve);
          hls.once(Hls.Events.ERROR, (_e, data) => {
            if (data?.fatal) reject(new Error("HLS stream error"));
          });
        });
        await audio.play();
        setIsPlaying(true);
      } else if (audio.canPlayType("application/vnd.apple.mpegurl")) {
        audio.src = FIVE_LIVE_STREAM_URL;
        await audio.play();
        setIsPlaying(true);
      } else {
        setHasError(true);
      }
    } catch {
      destroyHls();
      setHasError(true);
      setIsPlaying(false);
    }
  };

  return (
    <div className="flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-[#0E0F12]/90 border border-white/[0.09] backdrop-blur-xl text-xs font-medium text-white min-h-[44px]">
      <audio
        ref={audioRef}
        preload="none"
        onEnded={() => setIsPlaying(false)}
        onError={() => {
          setHasError(true);
          setIsPlaying(false);
        }}
      />

      <Radio
        className={`w-3.5 h-3.5 shrink-0 ${
          isPlaying ? "text-[#FF2636] animate-pulse" : "text-[#8A8D96]"
        }`}
      />
      <span className="hidden md:inline text-[11px] font-mono tracking-tight text-[#D4D6DC]">
        5 Live
      </span>

      <button
        type="button"
        onClick={togglePlay}
        title={isPlaying ? "Stop BBC Radio 5 Live" : "Play BBC Radio 5 Live"}
        aria-label={isPlaying ? "Stop BBC Radio 5 Live" : "Play BBC Radio 5 Live"}
        className={`p-1.5 rounded-full transition-colors cursor-pointer ${
          isPlaying
            ? "bg-[#FF2636]/20 text-[#FF4D5A] hover:bg-[#FF2636]/30"
            : "text-[#D4D6DC] hover:text-white hover:bg-white/[0.08]"
        }`}
      >
        {isPlaying ? (
          <Square className="w-3 h-3 fill-current" />
        ) : (
          <Play className="w-3 h-3 fill-current" />
        )}
      </button>

      {hasError && (
        <a
          href={FIVE_LIVE_WEB_URL}
          target="_blank"
          rel="noopener noreferrer"
          title="Open BBC Radio 5 Live in BBC Sounds"
          aria-label="Open BBC Radio 5 Live in BBC Sounds"
          className="p-1.5 rounded-full text-[#D2F865] hover:bg-white/[0.08] transition-colors"
        >
          <ExternalLink className="w-3 h-3" />
        </a>
      )}
    </div>
  );
}
