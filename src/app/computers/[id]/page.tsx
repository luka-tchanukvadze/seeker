"use client";
import { Activity, ArrowLeft, Cpu, KeyRound, Lightbulb, Power, ScanLine, Zap } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { CommandRow, EventRow, PowerButtons, ProcessTable, RecommendationCard, RuleBadge, StatusPill, useLatest, WindowStrip } from "@/components/domain";
import { EventDrawer } from "@/components/EventDrawer";
import { MetricChart, type Range } from "@/components/MetricChart";
import { Badge, Empty, KV, Panel, Ring, Tabs } from "@/components/ui";
import { RULE_INFO, RULES } from "@/lib/engine";
import { ago, duration, PROFILE_LABEL, tone } from "@/lib/format";
import type { MetricPoint, PerfEvent } from "@/lib/types";
import { useSeeker } from "@/store/seeker";

const NO_HISTORY: MetricPoint[] = [];

export default function ComputerPage() {
  const { id } = useParams<{ id: string }>();
  const c = useSeeker((s) => s.computers.find((x) => x.id === id));
  const lc = useSeeker((s) => s.live[id]);
  const history = useSeeker((s) => s.data?.history[id]) ?? NO_HISTORY;
  const events = useSeeker((s) => s.events);
  const recs = useSeeker((s) => s.recommendations);
  const commands = useSeeker((s) => s.commands);
  const settings = useSeeker((s) => s.settings);
  const simNow = useSeeker((s) => s.simNow);
  const { values, sample } = useLatest(id);
  const [range, setRange] = useState<Range>("live");
  const [procTab, setProcTab] = useState<"cpu" | "ram">("cpu");
  const [open, setOpen] = useState<PerfEvent | null>(null);

  const myEvents = useMemo(() => events.filter((e) => e.computerId === id).sort((a, b) => b.start.localeCompare(a.start)), [events, id]);
  const myRecs = useMemo(() => recs.filter((r) => r.computerId === id && r.state !== "dismissed"), [recs, id]);
  const myCmds = useMemo(() => commands.filter((x) => x.computerId === id).slice(0, 6), [commands, id]);
  const procs = useMemo(() => {
    const src = sample ?? (lc ? { topCpu: lc.procs.topCpu, topRam: lc.procs.topRam } : null);
    if (!src || c?.status !== "online") return { cpu: [], ram: [] };
    return { cpu: [...src.topCpu].sort((a, b) => b.cpu - a.cpu), ram: [...src.topRam].sort((a, b) => b.rssMb - a.rssMb) };
  }, [sample, lc, c?.status]);

  if (!c || !settings || !lc) {
    return <Empty title="Computer not found" body={<Link href="/computers" className="text-bronze">Back to computers</Link>} />;
  }
  const un = (k: Parameters<typeof c.unavailable.includes>[0]) => c.unavailable.includes(k);
  const diskLat = values ? Math.max(values.diskRead ?? 0, values.diskWrite ?? 0) : null;
  const common = { range, samples: lc.samples, history, now: simNow };

  return (
    <>
      <Link href="/computers" className="mb-3 inline-flex items-center gap-1.5 text-xs text-mute hover:text-bronze"><ArrowLeft size={13} />Computers</Link>
      <div className="panel brackets mb-6 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-mono text-2xl font-semibold tracking-wide">{c.name}</h1>
              <StatusPill status={c.status} />
              <Badge tone="mute">{PROFILE_LABEL[c.profile]}</Badge>
            </div>
            <div className="mt-1 text-sm text-mute">{c.owner} · {c.os} · agent {c.agentVersion}{c.status === "online" ? ` · up ${duration(simNow - Date.parse(c.bootTime))}` : ` · last seen ${ago(c.lastSeen, simNow)}`}</div>
          </div>
          <PowerButtons c={c} />
        </div>
        <div className="mt-5 grid gap-x-8 sm:grid-cols-2 xl:grid-cols-4">
          <KV k="CPU" v={`${c.cpu.model} (${c.cpu.cores}C/${c.cpu.threads}T)`} mono={false} />
          <KV k="Memory" v={`${c.ramGb} GB`} />
          <KV k="Disk" v={`${c.disk.type} · ${c.disk.sizeGb >= 1000 ? c.disk.sizeGb / 1000 + " TB" : c.disk.sizeGb + " GB"}`} />
          <KV k="GPU" v={c.gpu ? `${c.gpu.model} · ${c.gpu.vramGb} GB` : "no NVIDIA GPU (NVML n/a)"} mono={false} />
          <KV k="IP" v={c.ip} />
          <KV k="MAC" v={c.mac} />
          <KV k={<span className="flex items-center gap-1"><Zap size={11} />Wake-on-LAN</span>} v={c.wol.supported ? c.wol.states.join(" · ") : "not available"} />
          <KV k={<span className="flex items-center gap-1"><KeyRound size={11} />Agent key</span>} v={`sk_••••${c.tokenHint.slice(1)}`} />
        </div>
        <p className="mt-3 text-xs text-mute">{c.wol.note}</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Panel title="Live" icon={<Cpu size={14} />} actions={<span className="font-mono text-[10.5px] text-mute">{c.status === "online" ? "updated every 5 s" : "no live data"}</span>}>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Ring label="CPU" value={values?.cpu ?? null} tone={tone("cpu", values?.cpu ?? null)} />
              <Ring label="RAM used" value={values?.ramAvail != null ? 100 - values.ramAvail : null} tone={tone("ramAvail", values?.ramAvail ?? null)} />
              <Ring label="Disk latency" value={diskLat} unit="ms" tone={tone("disk", diskLat)} />
              {c.gpu
                ? <Ring label="GPU temp" value={values?.gpuTemp ?? null} unit="°" tone={tone("gpuTemp", values?.gpuTemp ?? null)} unavailable={values?.gpuTemp === null} />
                : <Ring label="CPU temp" value={values?.cpuTemp ?? null} unit="°" tone={tone("temp", values?.cpuTemp ?? null)} unavailable={un("cpuTemp")} />}
            </div>
          </Panel>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="label !text-dim">Metrics</h2>
            <Tabs value={range} onChange={setRange} options={[{ value: "live", label: "Live 6 min" }, { value: "24h", label: "24 h" }, { value: "7d", label: "7 days" }, { value: "30d", label: "30 days" }]} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <MetricChart {...common} title="CPU load" unit="%" max={100} series={[{ key: "cpu", label: "CPU", color: "#5ab4ff" }]} threshold={{ value: 100 - settings.thresholds.cpuIdleMin, label: "idle < 10%" }} />
            <MetricChart {...common} title="Memory" unit="%" max={100} series={[{ key: "ramAvail", label: "Available RAM", color: "#d39253" }, { key: "swap", label: "Swap occupied", color: "#a98bff" }]} threshold={{ value: settings.thresholds.ramAvailMin, label: "10%" }} />
            <MetricChart {...common} title="Disk latency" unit="ms" series={[{ key: "diskRead", label: "Read", color: "#a98bff" }, { key: "diskWrite", label: "Write", color: "#5ab4ff" }]} threshold={{ value: settings.thresholds.diskLatencyMax, label: "25 ms" }} />
            <MetricChart {...common} title="Network" unit="KB/s" series={[{ key: "netIn", label: "Received", color: "#3ddc97" }, { key: "netOut", label: "Sent", color: "#d39253" }]} />
            <MetricChart {...common} title="CPU temperature" unit="°C" series={[{ key: "cpuTemp", label: "CPU", color: "#f5b74a" }]} unavailable={un("cpuTemp")} unavailableWhy="Windows: psutil cannot read temperatures and LibreHardwareMonitor is not installed on this computer." />
            <MetricChart {...common} title="GPU" unit={c.gpu ? "% / °C" : ""} series={[{ key: "gpuUtil", label: "Load %", color: "#5ab4ff" }, { key: "gpuTemp", label: "Temp °C", color: "#ff5f6d" }, { key: "gpuMem", label: "VRAM %", color: "#d39253" }]} max={100} threshold={c.gpu ? { value: settings.thresholds.gpuTempMax, label: `${settings.thresholds.gpuTempMax} °C` } : undefined} unavailable={un("gpuUtil")} unavailableWhy="No NVIDIA GPU: NVML data is not available. VRAM on Windows (WDDM) is shown as a total, not per process." />
          </div>

          <Panel title="Top processes" icon={<ScanLine size={14} />} actions={<Tabs size="sm" value={procTab} onChange={setProcTab} options={[{ value: "cpu", label: "by CPU" }, { value: "ram", label: "by memory (RSS)" }]} />}>
            <ProcessTable computer={c} procs={procTab === "cpu" ? procs.cpu : procs.ram} sortBy={procTab} />
            <p className="mt-3 text-[11px] text-mute">The CPU rule uses the first list and the RAM rule the second. A process dropping out of a list does not mean it ended.</p>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Analyzer · rolling window" icon={<Activity size={14} />}>
            <div className="space-y-4">
              {RULES.map((r) => {
                const res = lc.results[r];
                const notEval = res.length > 0 && res.every((x) => x === null);
                return (
                  <div key={r}>
                    <div className="mb-1.5 flex items-center justify-between gap-2"><RuleBadge rule={r} />{lc.active[r] ? <Badge tone="crit" dot>event active</Badge> : notEval ? <Badge tone="warn">not evaluated</Badge> : <span className="font-mono text-[10.5px] text-mute">{res.filter((x) => x === true).length}/12 match</span>}</div>
                    <WindowStrip results={res} />
                    <div className="mt-1 text-[11px] text-mute">{notEval ? "A value this rule needs is unavailable, so the rule is skipped." : RULE_INFO[r].condition(settings)}</div>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 border-t border-line pt-3 text-[11px] text-mute">An event starts at {settings.window.minMatches} of {settings.window.samples} matching samples; more than {settings.window.maxMissing} missing samples means the window is not evaluated.</p>
          </Panel>

          <Panel title="Recommendations" icon={<Lightbulb size={14} />} bodyClass="space-y-3">
            {myRecs.length === 0 ? <div className="text-sm text-mute">No recommendations for this computer.</div> : myRecs.map((r) => <RecommendationCard key={r.id} r={r} compact />)}
          </Panel>

          <Panel title={`Events (${myEvents.length})`} icon={<Activity size={14} />} bodyClass="max-h-96 overflow-y-auto py-1">
            {myEvents.length === 0 ? <div className="py-4 text-sm text-mute">No events in the last 30 days.</div> : myEvents.map((e) => <EventRow key={e.id} e={e} onOpen={setOpen} />)}
          </Panel>

          <Panel title="Commands" icon={<Power size={14} />} bodyClass="py-1" actions={<Link href="/control" className="text-xs text-mute hover:text-bronze">Control</Link>}>
            {myCmds.length === 0 ? <div className="py-4 text-sm text-mute">No commands yet.</div> : myCmds.map((x) => <CommandRow key={x.id} cmd={x} showComputer={false} />)}
          </Panel>
        </div>
      </div>
      <EventDrawer event={open} onClose={() => setOpen(null)} />
    </>
  );
}
