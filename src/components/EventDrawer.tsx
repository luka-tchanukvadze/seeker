"use client";
import Link from "next/link";
import { useMemo } from "react";
import { Area, AreaChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { PerfEvent } from "@/lib/types";
import { RULE_INFO } from "@/lib/engine";
import { dateTime, duration, mb, time } from "@/lib/format";
import { useSeeker } from "@/store/seeker";
import { RuleBadge, WindowStrip } from "./domain";
import { Badge, KV, Modal } from "./ui";

/** Detail view of one event: when it started and why, the window, processes and context. */
export function EventDrawer({ event, onClose }: { event: PerfEvent | null; onClose: () => void }) {
  const c = useSeeker((s) => s.computers.find((x) => x.id === event?.computerId));
  const history = useSeeker((s) => (event ? s.data?.history[event.computerId] : undefined));
  const recs = useSeeker((s) => s.recommendations);
  const settings = useSeeker((s) => s.settings);
  const simNow = useSeeker((s) => s.simNow);

  const chart = useMemo(() => {
    if (!event || !history) return [];
    const start = Date.parse(event.start);
    return history.filter((p) => Math.abs(Date.parse(p.t) - start) < 7 * 3600e3).map((p) => ({ t: Date.parse(p.t), v: p[event.peak.metric] }));
  }, [event, history]);
  if (!event || !settings) return null;

  const info = RULE_INFO[event.rule];
  const end = event.end ? Date.parse(event.end) : simNow;
  const related = recs.filter((r) => r.eventIds.includes(event.id));
  // Historical events from the dataset have no stored window: show the start condition (>= 10 of 12).
  const win = event.window ?? [false, true, true, true, true, true, true, true, true, true, true, true];
  const threshold = event.rule === "RAM" ? settings.thresholds.ramAvailMin : event.rule === "DISK" ? settings.thresholds.diskLatencyMax : event.rule === "GPU" ? settings.thresholds.gpuTempMax : 100 - settings.thresholds.cpuIdleMin;

  return (
    <Modal open onClose={onClose} wide title={<span className="flex items-center gap-2"><RuleBadge rule={event.rule} />{info.cause} · {c?.name}</span>}>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_260px]">
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-dim">{event.cause}</p>
          <div>
            <div className="label mb-2">Rolling window when the event started</div>
            <WindowStrip results={win} />
            <p className="mt-2 text-xs text-mute">
              Rule: {info.condition(settings)}. An event starts when at least {settings.window.minMatches} of the last {settings.window.samples} samples ({settings.window.samples * settings.window.sampleSeconds} s) match, and ends after one minute without a match.
              {!event.window && " (Reconstructed: the stored history keeps aggregates, not the original 5-second samples.)"}
            </p>
          </div>
          {chart.length > 1 && (
            <div>
              <div className="label mb-2">{event.peak.metric} around the event (hourly averages)</div>
              <div className="h-40">
                <ResponsiveContainer>
                  <AreaChart data={chart} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                    <defs><linearGradient id="evg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d39253" stopOpacity={0.35} /><stop offset="1" stopColor="#d39253" stopOpacity={0} /></linearGradient></defs>
                    <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} tickFormatter={(t) => time(t)} tick={{ fill: "#6b7787", fontSize: 10 }} stroke="#1f2935" />
                    <YAxis tick={{ fill: "#6b7787", fontSize: 10 }} stroke="#1f2935" />
                    <Tooltip contentStyle={{ background: "#0e131a", border: "1px solid #2a3644", borderRadius: 8, fontSize: 12 }} labelFormatter={(t) => dateTime(t as number)} />
                    <ReferenceArea x1={Date.parse(event.start)} x2={end} fill="#ff5f6d" fillOpacity={0.1} />
                    <ReferenceLine y={threshold} stroke="#ff5f6d" strokeDasharray="4 4" />
                    <Area type="monotone" dataKey="v" stroke="#d39253" fill="url(#evg)" strokeWidth={1.6} connectNulls={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
          <div>
            <div className="label mb-2">Processes at the event start (2-minute buffer)</div>
            <table className="w-full text-sm">
              <tbody>
                {event.processes.map((p) => (
                  <tr key={p.pid} className="border-t border-line/60"><td className="py-1.5 font-mono text-[12.5px]">{p.name}</td><td className="text-right font-mono text-xs text-mute">pid {p.pid}</td><td className="text-right font-mono text-xs">{p.cpu}%</td><td className="text-right font-mono text-xs">{mb(p.rssMb)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-ink p-3">
            <KV k="Computer" v={<Link className="text-bronze-2 hover:underline" href={`/computers/${event.computerId}`}>{c?.name}</Link>} />
            <KV k="Started" v={dateTime(event.start)} />
            <KV k="Ended" v={event.end ? dateTime(event.end) : <Badge tone="crit">active</Badge>} />
            <KV k="Duration" v={duration(end - Date.parse(event.start))} />
            <KV k="Peak" v={`${event.peak.value}${event.peak.unit}`} />
            <KV k="Data" v={event.complete ? "complete" : <Badge tone="warn">incomplete</Badge>} />
            <KV k="Event id" v={event.id} />
          </div>
          {!event.complete && <p className="text-xs text-warn">Measurements stopped for more than one minute, so the event was closed as incomplete.</p>}
          <div>
            <div className="label mb-2">Recommendations</div>
            {related.length === 0 ? <p className="text-xs text-mute">None yet. A single event never creates a recommendation; repeated events are checked first.</p> : related.map((r) => (
              <Link key={r.id} href="/recommendations" className="mb-2 block rounded-lg border border-bronze/30 bg-bronze/[0.06] p-2.5 text-sm hover:border-bronze/60">{r.title}</Link>
            ))}
          </div>
          <p className="text-[11px] leading-5 text-mute">A probable cause is not a diagnosis: it shows what was happening during a possible performance problem.</p>
        </div>
      </div>
    </Modal>
  );
}
