"use client";
import { CircleSlash } from "lucide-react";
import { useMemo } from "react";
import { Area, AreaChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MetricKey, MetricPoint } from "@/lib/types";
import type { Sample } from "@/lib/engine";
import { dateTime, day, time, timeSec } from "@/lib/format";

export type Range = "live" | "24h" | "7d" | "30d";
export interface Series { key: MetricKey; label: string; color: string }

const RANGE_MS: Record<Exclude<Range, "live">, number> = { "24h": 864e5, "7d": 7 * 864e5, "30d": 30 * 864e5 };

export function MetricChart({ title, series, unit, range, samples, history, now, threshold, max, unavailable, unavailableWhy }: {
  title: string; series: Series[]; unit: string; range: Range; samples: Sample[]; history: MetricPoint[]; now: number;
  threshold?: { value: number; label: string }; max?: number; unavailable?: boolean; unavailableWhy?: string;
}) {
  const data = useMemo(() => {
    if (range === "live") return samples.map((s) => ({ t: s.t, ...Object.fromEntries(series.map((x) => [x.key, s.values[x.key]])) }));
    const from = now - RANGE_MS[range];
    return history.filter((p) => Date.parse(p.t) >= from).map((p) => ({ t: Date.parse(p.t), ...Object.fromEntries(series.map((x) => [x.key, p[x.key]])) }));
  }, [range, samples, history, series, now]);
  const fmt = range === "live" ? timeSec : range === "24h" ? time : day;
  const empty = data.length < 2;

  return (
    <div className="panel p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="label !text-dim">{title}</span>
        <span className="font-mono text-[10.5px] text-mute">{range === "live" ? "5 s samples" : "hourly averages"} · {unit}</span>
      </div>
      <div className="relative h-44">
        {unavailable ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-2 text-center">
            <CircleSlash size={18} className="text-mute" />
            <div className="font-mono text-xs text-dim">unavailable</div>
            {unavailableWhy && <div className="max-w-xs px-3 text-[11px] text-mute">{unavailableWhy}</div>}
          </div>
        ) : empty ? (
          <div className="flex h-full items-center justify-center font-mono text-xs text-mute">{range === "live" ? "collecting samples…" : "no data for this period"}</div>
        ) : (
          <ResponsiveContainer>
            <AreaChart data={data} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
              <defs>
                {series.map((s) => (
                  <linearGradient key={s.key} id={`g-${title}-${s.key}`.replace(/\W/g, "")} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={s.color} stopOpacity={0.3} /><stop offset="1" stopColor={s.color} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid stroke="#1f2935" strokeDasharray="2 4" vertical={false} />
              <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} tickFormatter={(t) => fmt(t)} tick={{ fill: "#6b7787", fontSize: 10 }} stroke="#1f2935" minTickGap={40} />
              <YAxis domain={[0, max ?? "auto"]} tick={{ fill: "#6b7787", fontSize: 10 }} stroke="#1f2935" width={44} />
              <Tooltip contentStyle={{ background: "#0e131a", border: "1px solid #2a3644", borderRadius: 8, fontSize: 12 }} labelFormatter={(t) => (range === "live" ? timeSec(t as number) : dateTime(t as number))}
                formatter={(v, n) => [v === null || v === undefined ? "n/a" : `${v} ${unit}`, series.find((s) => s.key === n)?.label ?? n]} />
              {series.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} formatter={(v) => <span style={{ color: "#9aa6b4" }}>{series.find((s) => s.key === v)?.label}</span>} />}
              {threshold && <ReferenceLine y={threshold.value} stroke="#ff5f6d" strokeDasharray="4 4" label={{ value: threshold.label, fill: "#ff5f6d", fontSize: 10, position: "insideTopRight" }} />}
              {series.map((s) => (
                <Area key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={1.6} fill={`url(#${`g-${title}-${s.key}`.replace(/\W/g, "")})`} isAnimationActive={false} connectNulls={false} dot={false} />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
