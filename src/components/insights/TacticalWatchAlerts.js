"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Bell, Plus, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import {
  WATCH_METRIC_OPTIONS,
  DEFAULT_WATCH_ALERTS,
  evaluateWatchAlerts,
} from "../../lib/tacticalInsights";

const STORAGE_PREFIX = "fi_watch_alerts_v2_";
const MAX_ALERTS = 8;

function loadSavedAlerts(clubId) {
  if (typeof window === "undefined") return DEFAULT_WATCH_ALERTS;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${clubId}`);
    if (!raw) return DEFAULT_WATCH_ALERTS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_WATCH_ALERTS;
    const valid = parsed
      .filter(
        (a) =>
          a &&
          typeof a.id === "string" &&
          WATCH_METRIC_OPTIONS.some((m) => m.id === a.metric) &&
          Number.isFinite(Number(a.threshold))
      )
      .slice(0, MAX_ALERTS);
    return valid.length > 0 ? valid : DEFAULT_WATCH_ALERTS;
  } catch {
    return DEFAULT_WATCH_ALERTS;
  }
}

export default function TacticalWatchAlerts({ clubId = "364", clubShort = "LIV", context }) {
  const [expanded, setExpanded] = useState(false);
  const [alertsByClub, setAlertsByClub] = useState({});
  const [newMetric, setNewMetric] = useState("possession");
  const [newThreshold, setNewThreshold] = useState("55");

  // Hydrate club-specific alerts from localStorage lazily on mount / club change
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAlertsByClub((prev) => {
        if (prev[clubId]) return prev;
        return { ...prev, [clubId]: loadSavedAlerts(clubId) };
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [clubId]);

  const rawAlerts = useMemo(
    () => alertsByClub[clubId] || DEFAULT_WATCH_ALERTS,
    [alertsByClub, clubId]
  );

  const persistAlerts = (nextList) => {
    setAlertsByClub((prev) => ({ ...prev, [clubId]: nextList }));
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}${clubId}`, JSON.stringify(nextList));
    } catch {
      // Ignore storage quota errors
    }
  };

  const evaluated = useMemo(
    () => evaluateWatchAlerts(rawAlerts, context),
    [rawAlerts, context]
  );

  const triggeredCount = evaluated.filter((a) => a.triggered).length;
  const awaitingCount = evaluated.filter((a) => a.enabled && a.awaitingKickoff).length;

  const handleMetricChange = (metricId) => {
    setNewMetric(metricId);
    const meta = WATCH_METRIC_OPTIONS.find((m) => m.id === metricId);
    if (meta) setNewThreshold(String(meta.defaultThreshold));
  };

  const handleAdd = (e) => {
    e.preventDefault();
    if (rawAlerts.length >= MAX_ALERTS) return;
    const meta = WATCH_METRIC_OPTIONS.find((m) => m.id === newMetric);
    const num = Number(newThreshold);
    if (!meta || !Number.isFinite(num)) return;
    const clamped = Math.max(meta.min, Math.min(meta.max, num));

    const next = [
      ...rawAlerts,
      {
        id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        metric: meta.id,
        op: meta.op,
        threshold: clamped,
        enabled: true,
      },
    ];
    persistAlerts(next);
  };

  const handleToggle = (id) => {
    const next = rawAlerts.map((a) =>
      a.id === id ? { ...a, enabled: !a.enabled } : a
    );
    persistAlerts(next);
  };

  const handleRemove = (id) => {
    persistAlerts(rawAlerts.filter((a) => a.id !== id));
  };

  const selectedMeta =
    WATCH_METRIC_OPTIONS.find((m) => m.id === newMetric) || WATCH_METRIC_OPTIONS[0];

  return (
    <div className="kpi-deck-card overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.025] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Bell
            className={`w-4 h-4 shrink-0 ${
              triggeredCount > 0 ? "text-[#D2F865]" : "text-[#8A8D96]"
            }`}
            strokeWidth={1.9}
          />
          <div className="min-w-0">
            <span className="text-[13px] font-medium text-white block truncate">
              {clubShort} Match Watch Alerts
            </span>
            <span className="text-[11px] text-[#7D808B] block truncate tabular-nums">
              {triggeredCount > 0
                ? `${triggeredCount} of ${evaluated.length} conditions triggered · Saved on this device`
                : awaitingCount > 0 && awaitingCount === evaluated.filter((a) => a.enabled).length
                ? `${awaitingCount} watch ${awaitingCount === 1 ? "rule" : "rules"} armed · Goes live once the game starts`
                : `Monitoring ${evaluated.length} local condition${evaluated.length === 1 ? "" : "s"} · Saved on this device`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {triggeredCount > 0 ? (
            <span className="font-mono text-xs font-semibold text-[#D2F865] tabular-nums">
              {triggeredCount} active
            </span>
          ) : awaitingCount > 0 ? (
            <span className="font-mono text-[11px] text-[#8A8D96] tabular-nums">
              Pre-match
            </span>
          ) : null}
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-[#8A8D96]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#8A8D96]" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-white/[0.06] space-y-4">
          {evaluated.length === 0 ? (
            <p className="text-xs text-[#8A8D96]">
              No watch rules configured yet. Add a threshold below to track {clubShort} match triggers locally.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {evaluated.map((alert) => (
                <div
                  key={alert.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={Boolean(alert.enabled)}
                      onChange={() => handleToggle(alert.id)}
                      aria-label={`Toggle ${alert.label} alert`}
                      className="accent-[#D2F865] w-3.5 h-3.5 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <span
                        className={`font-medium block truncate ${
                          alert.enabled ? "text-white" : "text-[#6F727C] line-through"
                        }`}
                      >
                        {alert.label} {alert.conditionText}
                      </span>
                      <span className="text-[11px] font-mono text-[#7D808B] tabular-nums">
                        {alert.awaitingKickoff
                          ? "Goes live at kick-off"
                          : `Current: ${alert.formattedCurrent}`}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        !alert.enabled
                          ? "text-[#6F727C]"
                          : alert.triggered
                          ? "text-[#D2F865] font-semibold"
                          : "text-[#8A8D96]"
                      }`}
                    >
                      {!alert.enabled
                        ? "Paused"
                        : alert.triggered
                        ? "Triggered"
                        : alert.awaitingKickoff
                        ? "Armed"
                        : "Watching"}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemove(alert.id)}
                      aria-label={`Delete ${alert.label} alert`}
                      className="text-[#6F727C] hover:text-[#F26E7C] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={handleAdd}
            className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-2.5"
          >
            <select
              value={newMetric}
              onChange={(e) => handleMetricChange(e.target.value)}
              aria-label="Watch alert metric"
              className="min-h-[36px] bg-[#14151A] text-white text-xs px-3 py-1.5 rounded-lg border border-white/[0.09] focus:outline-none focus:border-[#D2F865]/60 cursor-pointer"
            >
              {WATCH_METRIC_OPTIONS.map((m) => (
                <option key={m.id} value={m.id} className="bg-[#14151A]">
                  {m.label} ({m.op === "lte" ? "≤" : "≥"})
                </option>
              ))}
            </select>

            <input
              type="number"
              value={newThreshold}
              onChange={(e) => setNewThreshold(e.target.value)}
              step={selectedMeta.step}
              min={selectedMeta.min}
              max={selectedMeta.max}
              aria-label="Watch alert threshold"
              className="w-24 min-h-[36px] bg-[#14151A] text-white text-xs font-mono tabular-nums px-3 py-1.5 rounded-lg border border-white/[0.09] focus:outline-none focus:border-[#D2F865]/60"
            />

            <button
              type="submit"
              disabled={rawAlerts.length >= MAX_ALERTS}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#D2F865] text-[#0E100C] text-xs font-semibold hover:brightness-105 transition cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Add watch
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
