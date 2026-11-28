"use client";
import clsx from "clsx";
import { Check, ChevronDown, ClipboardCopy, FlaskConical, Play, PlayCircle, Radio, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { Area, AreaChart, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { WindowStrip } from "@/components/domain";
import { Badge, Button, PageHeader, Panel } from "@/components/ui";
import type { OverrideKind } from "@/lib/engine";
import { RUNNERS, type LabResult } from "@/lib/lab";
import type { Scenario } from "@/lib/types";
import { useSeeker } from "@/store/seeker";

const LIVE: { kind: OverrideKind; label: string; seconds: number; hint: string }[] = [
  { kind: "spike", label: "CPU spike (20 s)", seconds: 20, hint: "No event expected" },
  { kind: "ram-shortage", label: "RAM shortage (3 min)", seconds: 180, hint: "RAM event after ~50 s" },
  { kind: "disk-slow", label: "Slow disk (2 min)", seconds: 120, hint: "DISK event" },
  { kind: "gpu-hot", label: "GPU overheating (2 min)", seconds: 120, hint: "GPU event (needs NVIDIA GPU)" },
  { kind: "gpu-sensor", label: "Temperature sensors lost (2 min)", seconds: 120, hint: "Shown as unavailable" },
  { kind: "disconnect", label: "Agent disconnect (2 min)", seconds: 120, hint: "'No connection', gap in history" },
];

function LabInner() {
  const scenarios = useSeeker((s) => s.data?.scenarios ?? []);
  const settings = useSeeker((s) => s.settings);
  const computers = useSeeker((s) => s.computers);
  const inject = useSeeker((s) => s.inject);
  const toast = useSeeker((s) => s.toast);
  const log = useSeeker((s) => s.log);
  const params = useSearchParams();
  const [results, setResults] = useState<Record<string, LabResult>>({});
  const [running, setRunning] = useState<string | null>(null);
  const [target, setTarget] = useState("kelsier-desktop");

  const run = useCallback(async (ids: string[]) => {
    if (!settings) return;
    for (const id of ids) {
      setRunning(id);
      await new Promise((r) => setTimeout(r, 260)); // let the UI show progress
      const res = RUNNERS[id](settings);
      setResults((prev) => ({ ...prev, [id]: res }));
      log(res.pass ? "ok" : "crit", "lab", `${id}: ${res.pass ? "PASS" : "FAIL"} · ${res.actual}`);
    }
    setRunning(null);
  }, [settings, log]);

  useEffect(() => { if (params.get("run") === "all" && settings) run(scenarios.map((s) => s.id)); }, [params, settings]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = Object.values(results);
  const passed = done.filter((r) => r.pass).length;
  const copy = async () => {
    const rows = scenarios.map((s) => `| ${s.title} | ${s.expected} | ${results[s.id] ? `${results[s.id].pass ? "PASS" : "FAIL"}: ${results[s.id].actual}` : "not run"} | ${s.requirement} |`);
    const md = ["| Scenario | Expected | Actual | Requirement |", "|---|---|---|---|", ...rows].join("\n");
    try { await navigator.clipboard.writeText(md); toast({ kind: "ok", title: "Results copied", body: "Markdown table for the thesis test table." }); }
    catch { toast({ kind: "warn", title: "Clipboard blocked", body: "Your browser did not allow copying." }); }
  };

  return (
    <>
      <PageHeader kicker="// test scenarios · thesis appendix 3" title="Lab">
        {done.length > 0 && <Badge tone={passed === done.length ? "ok" : "crit"}>{passed}/{done.length} passed</Badge>}
        <Button variant="outline" onClick={copy} disabled={!done.length}><ClipboardCopy size={14} />Copy results</Button>
        <Button variant="primary" onClick={() => run(scenarios.map((s) => s.id))} disabled={!!running}><Play size={14} />Run all</Button>
      </PageHeader>

      <div className="mb-6 rounded-xl border border-line bg-ink/70 p-4 text-sm text-dim">
        Each scenario generates raw 5-second measurements (or a command sequence) and runs them through the <span className="text-fg">same analysis and command engine</span> the live app uses. Expected results come from the thesis; the actual result is whatever the engine returns.
        Command scenarios use simulated agent responses, not a real restart or shutdown.
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-3">
          {scenarios.map((s, i) => <ScenarioCard key={s.id} n={i + 1} s={s} result={results[s.id]} running={running === s.id} onRun={() => run([s.id])} />)}
        </div>

        <div className="space-y-6">
          <Panel title="Play live on a computer" icon={<Radio size={14} />} accent>
            <p className="mb-3 text-xs text-mute">Inject a situation into the running simulation and watch the computer page react. Tip: set the speed to 10x.</p>
            <select value={target} onChange={(e) => setTarget(e.target.value)} className="mb-3 h-9 w-full rounded-lg border border-line bg-ink px-2 text-sm outline-none focus:border-bronze/60">
              {computers.filter((c) => c.status === "online").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <div className="space-y-2">
              {LIVE.map((l) => (
                <button key={l.kind} onClick={() => { inject(target, l.kind, l.seconds); toast({ kind: "info", title: `Injected: ${l.label}`, body: l.hint, href: `/computers/${target}` }); }}
                  className="flex w-full items-center gap-3 rounded-lg border border-line bg-panel-2 px-3 py-2 text-left transition-colors hover:border-bronze/50">
                  <PlayCircle size={15} className="shrink-0 text-bronze" />
                  <span className="min-w-0 flex-1"><span className="block text-sm">{l.label}</span><span className="block text-[10.5px] text-mute">{l.hint}</span></span>
                </button>
              ))}
            </div>
            <Link href={`/computers/${target}`} className="mt-3 block text-center text-xs text-bronze hover:underline">Open computer page →</Link>
          </Panel>
          <Panel title="Thresholds in use" icon={<FlaskConical size={14} />}>
            {settings && (
              <ul className="space-y-1.5 font-mono text-[11.5px] text-dim">
                <li>CPU idle &lt; {settings.thresholds.cpuIdleMin}%</li>
                <li>RAM available &lt; {settings.thresholds.ramAvailMin}%</li>
                <li>Disk latency &gt; {settings.thresholds.diskLatencyMax} ms</li>
                <li>GPU &gt; {settings.thresholds.gpuTempMax} °C + clock −{settings.thresholds.gpuClockDropPct}%</li>
                <li>Window {settings.window.minMatches}/{settings.window.samples} · missing ≤ {settings.window.maxMissing}</li>
                <li>Command expiry {settings.commands.expirySeconds} s</li>
              </ul>
            )}
            <Link href="/settings" className="mt-3 block text-xs text-bronze hover:underline">Change in Settings</Link>
          </Panel>
        </div>
      </div>
    </>
  );
}

function ScenarioCard({ n, s, result, running, onRun }: { n: number; s: Scenario; result?: LabResult; running: boolean; onRun: () => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (result) setOpen(true); }, [result]);
  return (
    <article className={clsx("panel overflow-hidden", result && (result.pass ? "border-ok/30" : "border-crit/40"))}>
      <div className="flex items-start gap-4 p-4">
        <div className={clsx("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-mono text-sm",
          running ? "animate-pulse border-bronze/50 text-bronze" : result ? (result.pass ? "border-ok/40 bg-ok/10 text-ok" : "border-crit/40 bg-crit/10 text-crit") : "border-line-2 text-mute")}>
          {running ? "…" : result ? (result.pass ? <Check size={16} /> : <X size={16} />) : n}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{s.title}</h3><Badge tone="mute">{s.requirement}</Badge><Badge tone={s.kind === "command" ? "info" : s.kind === "analysis" ? "bronze" : "violet"}>{s.kind}</Badge></div>
          <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
            <div><span className="label">input</span><p className="mt-0.5 text-dim">{s.input}</p></div>
            <div><span className="label">expected</span><p className="mt-0.5 text-dim">{s.expected}</p></div>
          </div>
          {result && <div className={clsx("mt-3 rounded-lg border px-3 py-2 text-sm", result.pass ? "border-ok/30 bg-ok/[0.06]" : "border-crit/30 bg-crit/[0.06]")}><span className={clsx("label mr-2", result.pass ? "!text-ok" : "!text-crit")}>actual · {result.pass ? "pass" : "fail"}</span>{result.actual}</div>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <Button size="sm" variant="outline" onClick={onRun} disabled={running}><Play size={12} />Run</Button>
          {result && <button onClick={() => setOpen(!open)} className="flex items-center gap-1 text-[11px] text-mute hover:text-fg">evidence <ChevronDown size={12} className={clsx("transition-transform", open && "rotate-180")} /></button>}
        </div>
      </div>
      {result && open && (
        <div className="grid animate-fade-in gap-4 border-t border-line bg-ink/60 p-4 lg:grid-cols-2">
          <div>
            <div className="label mb-2">evidence</div>
            <ul className="space-y-1.5">{result.evidence.map((e) => <li key={e} className="flex gap-2 text-xs text-dim"><Check size={12} className="mt-0.5 shrink-0 text-bronze" />{e}</li>)}</ul>
            {result.window && <div className="mt-4"><WindowStrip results={result.window} label="window at the key moment" /></div>}
            {result.chart && (
              <div className="mt-4 h-28">
                <ResponsiveContainer>
                  <AreaChart data={result.chart.points} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                    <XAxis dataKey="t" hide />
                    <YAxis tick={{ fill: "#6b7787", fontSize: 9 }} stroke="#1f2935" domain={[0, "auto"]} />
                    {result.chart.threshold !== undefined && <ReferenceLine y={result.chart.threshold} stroke="#ff5f6d" strokeDasharray="4 4" />}
                    <Area dataKey="v" stroke="#d39253" fill="#d39253" fillOpacity={0.15} isAnimationActive={false} connectNulls={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
          <div>
            <div className="label mb-2">engine log</div>
            <div className="code max-h-56 overflow-y-auto p-3 leading-6 text-dim">{result.log.map((l, i) => <div key={i}><span className="text-bronze">›</span> {l}</div>)}</div>
            <div className="mt-2 font-mono text-[10.5px] text-mute">ran {new Date(result.ranAt).toLocaleTimeString()}</div>
          </div>
        </div>
      )}
    </article>
  );
}

export default function LabPage() {
  return <Suspense><LabInner /></Suspense>;
}
