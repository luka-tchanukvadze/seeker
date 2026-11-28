"use client";
// Components tied to the Seeker model: computers, events, recommendations, commands.
import clsx from "clsx";
import { AlertTriangle, Check, ChevronRight, CircleSlash, Clock, Cpu, Gpu, HardDrive, MemoryStick, Power, RotateCcw, Skull, X, Zap } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Command, CommandType, Computer, MetricKey, PerfEvent, ProcessInfo, Recommendation, RuleId } from "@/lib/types";
import { useSeeker } from "@/store/seeker";
import { FINAL, RULE_INFO, STATUS_LABEL, type Sample } from "@/lib/engine";
import { ago, CMD_TONE, dateTime, duration, mb, PROFILE_LABEL, STATUS_LED, STATUS_TEXT, timeSec, tone } from "@/lib/format";
import { Badge, Button, Meter, Modal, Sparkline, type Tone } from "./ui";

// ------------------------------------------------------------------ live values
/** Latest values for a computer: the last live sample, else the last history point. */
export function useLatest(id: string): { values: Record<MetricKey, number | null> | null; sample: Sample | null } {
  const lc = useSeeker((s) => s.live[id]);
  const history = useSeeker((s) => s.data?.history[id]);
  const status = useSeeker((s) => s.computers.find((c) => c.id === id)?.status);
  return useMemo(() => {
    if (status === "offline") return { values: null, sample: null };
    const last = lc?.samples[lc.samples.length - 1];
    if (last) return { values: last.values, sample: last };
    const h = history?.[history.length - 1];
    return { values: h && h.cpu !== null ? h : null, sample: null };
  }, [lc, history, status]);
}

export const RULE_ICON: Record<RuleId, typeof Cpu> = { CPU: Cpu, RAM: MemoryStick, DISK: HardDrive, GPU: Gpu };
const RULE_TONE: Record<RuleId, Tone> = { CPU: "info", RAM: "bronze", DISK: "violet", GPU: "crit" };

export function RuleBadge({ rule }: { rule: RuleId }) {
  const Icon = RULE_ICON[rule];
  return <Badge tone={RULE_TONE[rule]}><Icon size={11} />{rule}</Badge>;
}

export function StatusPill({ status }: { status: Computer["status"] }) {
  return (
    <span className="inline-flex items-center gap-2 font-mono text-[11px] text-dim">
      <span className={clsx("led", STATUS_LED[status], status !== "offline" && "animate-pulse-slow")} />{STATUS_TEXT[status]}
    </span>
  );
}

export function CmdBadge({ status }: { status: Command["status"] }) {
  return <Badge tone={CMD_TONE[status]} dot>{STATUS_LABEL[status]}</Badge>;
}

// ------------------------------------------------------------------ computer card (overview)
export function ComputerCard({ c }: { c: Computer }) {
  const { values } = useLatest(c.id);
  const lc = useSeeker((s) => s.live[c.id]);
  const events = useSeeker((s) => s.events);
  const simNow = useSeeker((s) => s.simNow);
  const active = useMemo(() => events.filter((e) => e.computerId === c.id && e.end === null), [events, c.id]);
  const cpuSeries = useMemo(() => (lc?.samples ?? []).map((s) => s.values.cpu), [lc]);
  const unavailable = (k: MetricKey) => c.unavailable.includes(k);
  const transition = lc?.transition;
  const diskLat = values ? Math.max(values.diskRead ?? 0, values.diskWrite ?? 0) : null;

  return (
    <Link href={`/computers/${c.id}`} className={clsx("panel panel-hover group block p-4", active.length && "brackets")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[15px] font-semibold tracking-wide">{c.name}</span>
            <ChevronRight size={14} className="text-mute transition-transform group-hover:translate-x-0.5 group-hover:text-bronze" />
          </div>
          <div className="mt-0.5 truncate text-xs text-mute">{c.owner} · {c.os}</div>
        </div>
        <StatusPill status={c.status} />
      </div>

      {transition ? (
        <div className="mt-4 flex h-[132px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-2 text-center">
          <RotateCcw size={18} className="animate-spin text-bronze [animation-duration:2s]" />
          <div className="font-mono text-xs text-dim">{transition.kind === "rebooting" ? "restarting…" : transition.kind === "booting" ? "waking up (Wake-on-LAN)…" : "shutting down…"}</div>
        </div>
      ) : c.status === "offline" ? (
        <div className="mt-4 flex h-[132px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line-2 text-center">
          <Power size={18} className="text-mute" />
          <div className="text-sm text-dim">Offline</div>
          <div className="font-mono text-[11px] text-mute">last seen {ago(c.lastSeen, simNow)}</div>
          {c.wol.supported && <div className="mt-1 font-mono text-[11px] text-bronze">Wake-on-LAN available</div>}
        </div>
      ) : (
        <>
          <div className="mt-3"><Sparkline values={cpuSeries} tone="bronze" height={36} max={100} /></div>
          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
            <Meter label="CPU" value={values?.cpu ?? null} tone={tone("cpu", values?.cpu ?? null)} />
            <Meter label="RAM available" value={values?.ramAvail ?? null} tone={tone("ramAvail", values?.ramAvail ?? null)} />
            <Meter label="Disk latency" value={diskLat} max={60} unit=" ms" tone={tone("disk", diskLat)} />
            {c.gpu ? <Meter label="GPU temp" value={values?.gpuTemp ?? null} max={100} unit="°C" tone={tone("gpuTemp", values?.gpuTemp ?? null)} />
              : <Meter label="CPU temp" value={values?.cpuTemp ?? null} max={100} unit="°C" tone={tone("temp", values?.cpuTemp ?? null)} unavailable={unavailable("cpuTemp")} hint="LibreHardwareMonitor not installed" />}
          </div>
        </>
      )}

      <div className="mt-3 flex min-h-6 flex-wrap items-center gap-1.5 border-t border-line pt-3">
        <Badge tone="mute">{PROFILE_LABEL[c.profile]}</Badge>
        {active.map((e) => <Badge key={e.id} tone="crit" dot>{e.rule} event</Badge>)}
        {c.status === "no-connection" && <Badge tone="warn" dot>no data</Badge>}
      </div>
    </Link>
  );
}

// ------------------------------------------------------------------ rolling window strip
export function WindowStrip({ results, label }: { results: (boolean | null)[]; label?: string }) {
  const cells = [...Array(Math.max(0, 12 - results.length)).fill(undefined), ...results.slice(-12)] as (boolean | null | undefined)[];
  const matches = results.slice(-12).filter((x) => x === true).length;
  return (
    <div>
      {label && <div className="mb-1 flex justify-between"><span className="label">{label}</span><span className="font-mono text-[10.5px] text-mute">{matches}/12</span></div>}
      <div className="grid grid-cols-12 gap-1">
        {cells.map((x, i) => (
          <div key={i} title={x === undefined ? "no sample yet" : x === null ? "not evaluable (missing value)" : x ? "condition met" : "condition not met"}
            className={clsx("h-4 rounded-[3px] border transition-colors",
              x === true ? "border-crit/60 bg-crit/40" : x === false ? "border-line-2 bg-white/[0.04]" : x === null ? "border-dashed border-warn/50 bg-transparent" : "border-line bg-transparent")} />
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ processes
export function ProcessTable({ computer, procs, sortBy }: { computer: Computer; procs: ProcessInfo[]; sortBy: "cpu" | "ram" }) {
  const [target, setTarget] = useState<ProcessInfo | null>(null);
  const simNow = useSeeker((s) => s.simNow);
  const issue = useSeeker((s) => s.issueCommand);
  const toast = useSeeker((s) => s.toast);
  const total = computer.ramGb * 1024;
  if (!procs.length) return <div className="py-6 text-center text-sm text-mute">No process data{computer.status !== "online" ? " (computer is not online)" : ""}.</div>;
  return (
    <>
      <table className="w-full text-sm">
        <thead><tr className="text-left"><th className="label pb-2 font-normal">Process</th><th className="label pb-2 text-right font-normal">PID</th><th className="label pb-2 text-right font-normal">CPU</th><th className="label pb-2 text-right font-normal">RAM</th><th className="pb-2" /></tr></thead>
        <tbody>
          {procs.map((p) => (
            <tr key={p.pid} className="group border-t border-line/60">
              <td className="py-2 pr-2"><div className="font-mono text-[12.5px]">{p.name}</div><div className="text-[10.5px] text-mute">started {ago(p.created, simNow)}</div></td>
              <td className="py-2 text-right font-mono text-xs text-mute">{p.pid}</td>
              <td className={clsx("py-2 text-right font-mono text-xs tabular-nums", sortBy === "cpu" ? "text-fg" : "text-dim")}>{p.cpu.toFixed(1)}%</td>
              <td className={clsx("py-2 text-right font-mono text-xs tabular-nums", sortBy === "ram" ? "text-fg" : "text-dim")}>
                {mb(p.rssMb)}<div className="ml-auto mt-1 h-0.5 w-16 rounded bg-white/5"><div className="h-full rounded bg-bronze/70" style={{ width: `${Math.min(100, (p.rssMb / total) * 100 * 2)}%` }} /></div>
              </td>
              <td className="py-2 pl-2 text-right">
                <button onClick={() => setTarget(p)} disabled={computer.status !== "online"} className="rounded-md border border-transparent px-2 py-1 text-[11px] text-mute opacity-60 transition hover:border-crit/40 hover:text-crit group-hover:opacity-100 disabled:hidden">End</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Modal open={!!target} onClose={() => setTarget(null)} title={<span className="flex items-center gap-2"><Skull size={16} className="text-crit" />End process</span>}
        footer={<><Button onClick={() => setTarget(null)}>Cancel</Button><Button variant="danger" onClick={() => {
          if (!target) return;
          issue(computer.id, "kill_process", { pid: target.pid, name: target.name, created: target.created });
          toast({ kind: "info", title: `End ${target.name}: command queued`, body: "Delivered with the agent's next request (within 5 s).", href: "/control" });
          setTarget(null);
        }}>End process</Button></>}>
        {target && (
          <div className="space-y-3 text-sm">
            <p className="text-dim">Unsaved work in <span className="font-mono text-fg">{target.name}</span> on <span className="font-mono text-fg">{computer.name}</span> will be lost.</p>
            <div className="code space-y-1 p-3 text-dim">
              <div>pid&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;= <span className="text-fg">{target.pid}</span></div>
              <div>name&nbsp;&nbsp;&nbsp;&nbsp;= <span className="text-fg">{target.name}</span></div>
              <div>created = <span className="text-fg">{target.created}</span></div>
            </div>
            <p className="text-xs text-mute">The agent ends the process only if the PID still has the same name and creation time; a reused PID belongs to a different process and is not touched. The command expires in 2 minutes.</p>
          </div>
        )}
      </Modal>
    </>
  );
}

// ------------------------------------------------------------------ power actions
const POWER_COPY: Record<Exclude<CommandType, "kill_process">, { title: string; verb: string; body: (c: Computer) => string; danger: boolean }> = {
  wake: { title: "Wake computer", verb: "Send magic packet", danger: false, body: (c) => `A Wake-on-LAN packet (6 × FF followed by ${c.mac} repeated 16 times) is broadcast on the LAN. Supported here from: ${c.wol.states.join(", ") || "none"}. If the agent does not reconnect within 5 minutes, the status becomes "could not be confirmed".` },
  restart: { title: "Restart computer", verb: "Restart", danger: true, body: () => "The agent receives the command with its next request and reports 'accepted' before restarting. The restart is confirmed when the agent reconnects with a new boot time; otherwise after 10 minutes the status becomes 'could not be confirmed'." },
  shutdown: { title: "Shut down computer", verb: "Shut down", danger: true, body: () => "The agent reports 'accepted' and shuts down. A shutdown cannot be confirmed directly: if the agent stops sending data within 5 minutes the status becomes 'probably done'." },
};

export function PowerButtons({ c, size = "md" }: { c: Computer; size?: "sm" | "md" }) {
  const [action, setAction] = useState<Exclude<CommandType, "kill_process"> | null>(null);
  const issue = useSeeker((s) => s.issueCommand);
  const toast = useSeeker((s) => s.toast);
  const transition = useSeeker((s) => s.live[c.id]?.transition);
  const busy = !!transition;
  const wakeDisabled = c.status !== "offline" || !c.wol.supported || busy;
  const copy = action ? POWER_COPY[action] : null;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button size={size} variant="outline" disabled={wakeDisabled} onClick={() => setAction("wake")} title={!c.wol.supported ? c.wol.note : c.status !== "offline" ? "Already running" : "Wake-on-LAN"}><Zap size={14} />Wake</Button>
        <Button size={size} variant="outline" disabled={c.status !== "online" || busy} onClick={() => setAction("restart")}><RotateCcw size={14} />Restart</Button>
        <Button size={size} variant="danger" disabled={c.status !== "online" || busy} onClick={() => setAction("shutdown")}><Power size={14} />Shut down</Button>
      </div>
      <Modal open={!!action} onClose={() => setAction(null)} title={copy?.title}
        footer={<><Button onClick={() => setAction(null)}>Cancel</Button><Button variant={copy?.danger ? "danger" : "primary"} onClick={() => {
          if (!action) return;
          issue(c.id, action);
          toast({ kind: "info", title: `${copy?.title}: ${c.name}`, body: action === "wake" ? "Magic packet sent. Waiting for the agent…" : "Queued; delivered with the agent's next request.", href: "/control" });
          setAction(null);
        }}>{copy?.verb}</Button></>}>
        {copy && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-3 rounded-lg border border-line bg-ink p-3"><Cpu size={16} className="text-bronze" /><div><div className="font-mono">{c.name}</div><div className="text-xs text-mute">{c.ip} · {c.mac}</div></div></div>
            <p className="text-dim">{copy.body(c)}</p>
            {copy.danger && <p className="flex items-start gap-2 text-xs text-warn"><AlertTriangle size={14} className="mt-0.5 shrink-0" />Unsaved work on this computer may be lost.</p>}
          </div>
        )}
      </Modal>
    </>
  );
}

// ------------------------------------------------------------------ command lifecycle
const STEPS: Record<CommandType, Command["status"][]> = {
  kill_process: ["pending", "sent", "done"],
  restart: ["pending", "sent", "accepted", "done"],
  shutdown: ["pending", "sent", "accepted", "probably_done"],
  wake: ["pending", "done"],
};

export function CommandLifecycle({ cmd }: { cmd: Command }) {
  const reached = new Set(cmd.history.map((h) => h.status));
  const final = FINAL.includes(cmd.status);
  const bad = ["failed", "expired", "not_confirmed"].includes(cmd.status);
  const steps = bad ? [...STEPS[cmd.type].filter((s) => reached.has(s)), cmd.status] : STEPS[cmd.type];
  return (
    <div className="flex items-center gap-1">
      {steps.map((s, i) => {
        const done = reached.has(s);
        const current = s === cmd.status;
        return (
          <div key={s} className="flex items-center gap-1">
            {i > 0 && <div className={clsx("h-px w-4 sm:w-6", done ? "bg-bronze/60" : "bg-line-2")} />}
            <div title={cmd.history.find((h) => h.status === s)?.note ?? "waiting"}
              className={clsx("flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10.5px]",
                current && bad ? "border-warn/50 bg-warn/10 text-warn" : current && final ? "border-ok/50 bg-ok/10 text-ok" : current ? "border-bronze/50 bg-bronze/10 text-bronze-2" : done ? "border-line-2 text-dim" : "border-dashed border-line text-mute")}>
              {done && !current && <Check size={10} />}
              {current && !final && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />}
              {current && bad && (cmd.status === "failed" ? <X size={10} /> : <CircleSlash size={10} />)}
              {STATUS_LABEL[s]}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const CMD_VERB: Record<CommandType, string> = { wake: "Wake", restart: "Restart", shutdown: "Shut down", kill_process: "End process" };
export function CommandRow({ cmd, showComputer = true }: { cmd: Command; showComputer?: boolean }) {
  const [open, setOpen] = useState(false);
  const name = useSeeker((s) => s.computers.find((c) => c.id === cmd.computerId)?.name);
  const simNow = useSeeker((s) => s.simNow);
  return (
    <div className="border-b border-line/60 last:border-0">
      <button onClick={() => setOpen(!open)} className={clsx("flex w-full flex-col gap-2 py-3 text-left", showComputer && "md:flex-row md:items-center md:gap-4")}>
        <div className={clsx("flex min-w-0 items-center gap-3", showComputer && "md:w-72")}>
          <span className="font-mono text-[11px] text-mute">{cmd.id}</span>
          <span className="text-sm">{CMD_VERB[cmd.type]}{cmd.params?.name && <span className="font-mono text-dim"> {cmd.params.name}</span>}</span>
          {!showComputer && <span className="ml-auto font-mono text-[11px] text-mute">{ago(cmd.created, simNow)}</span>}
        </div>
        {showComputer && <span className="font-mono text-xs text-dim md:w-36">{name}</span>}
        <div className="flex-1 overflow-x-auto"><CommandLifecycle cmd={cmd} /></div>
        {showComputer && <span className="font-mono text-[11px] text-mute md:w-24 md:text-right">{ago(cmd.created, simNow)}</span>}
      </button>
      {open && (
        <div className="mb-3 animate-fade-in rounded-lg border border-line bg-ink p-3">
          <ol className="space-y-1.5 font-mono text-[11.5px]">
            {cmd.history.map((h, i) => (
              <li key={i} className="flex gap-3"><span className="text-mute">{timeSec(h.at)}</span><span className="w-28 shrink-0 text-bronze-2">{STATUS_LABEL[h.status]}</span><span className="text-dim">{h.note}</span></li>
            ))}
          </ol>
          <div className="mt-2 border-t border-line pt-2 text-[11px] text-mute">created by @{cmd.user} · expires {timeSec(cmd.expires)}{cmd.params?.pid && <> · pid {cmd.params.pid} · created {cmd.params.created}</>}</div>
          {cmd.result && <div className="mt-1 text-xs text-dim">{cmd.result}</div>}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ events
export function EventRow({ e, onOpen }: { e: PerfEvent; onOpen: (e: PerfEvent) => void }) {
  const name = useSeeker((s) => s.computers.find((c) => c.id === e.computerId)?.name);
  const simNow = useSeeker((s) => s.simNow);
  const end = e.end ? Date.parse(e.end) : simNow;
  return (
    <button onClick={() => onOpen(e)} className="group flex w-full items-center gap-3 border-b border-line/60 px-1 py-3 text-left last:border-0 hover:bg-white/[0.02] sm:gap-4">
      <span className={clsx("led shrink-0", e.end === null ? "led-crit animate-pulse-slow" : e.complete ? "led-off" : "led-warn")} />
      <div className="w-16 shrink-0"><RuleBadge rule={e.rule} /></div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 text-sm"><span className="font-mono">{name}</span>{e.end === null && <Badge tone="crit">active</Badge>}{!e.complete && <Badge tone="warn">incomplete data</Badge>}</div>
        <div className="mt-0.5 line-clamp-1 text-xs text-mute">{e.cause}</div>
      </div>
      <div className="hidden w-28 text-right font-mono text-xs sm:block"><div className="text-fg">{e.peak.value}{e.peak.unit}</div><div className="text-[10.5px] text-mute">peak</div></div>
      <div className="hidden w-32 text-right font-mono text-[11px] text-mute md:block"><div className="text-dim">{dateTime(e.start)}</div><div>{duration(end - Date.parse(e.start))}</div></div>
      <ChevronRight size={15} className="text-mute group-hover:text-bronze" />
    </button>
  );
}

// ------------------------------------------------------------------ recommendations
export function RecommendationCard({ r, compact }: { r: Recommendation; compact?: boolean }) {
  const [why, setWhy] = useState(false);
  const c = useSeeker((s) => s.computers.find((x) => x.id === r.computerId));
  const simNow = useSeeker((s) => s.simNow);
  const setState = useSeeker((s) => s.setRecState);
  const Icon = RULE_ICON[r.rule];
  return (
    <article className={clsx("panel p-5", r.state === "new" && "brackets", r.state === "dismissed" && "opacity-55")}>
      <div className="flex items-start gap-4">
        <div className={clsx("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border", r.severity === "warning" ? "border-warn/30 bg-warn/10 text-warn" : "border-info/30 bg-info/10 text-info")}><Icon size={18} /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{r.title}</h3>
            {r.state === "new" && <Badge tone="bronze">new</Badge>}
          </div>
          <div className="mt-1 font-mono text-[11px] text-mute">{c?.name} · {ago(r.date, simNow)} · rule {r.rule}</div>
          <p className="mt-3 text-sm leading-relaxed text-dim">{r.body}</p>
          {!compact && (
            <>
              <div className="mt-3 rounded-lg border border-bronze/25 bg-bronze/[0.06] px-3 py-2.5 text-sm"><span className="label !text-bronze mr-2">action</span>{r.action}</div>
              <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {r.evidence.map((x) => <li key={x} className="flex items-start gap-2 text-xs text-dim"><Check size={13} className="mt-0.5 shrink-0 text-ok" />{x}</li>)}
              </ul>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {r.trace.length > 0 && <Button size="sm" variant="outline" onClick={() => setWhy(!why)}>{why ? "Hide" : "Why this recommendation?"}</Button>}
                <Link href="/events" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs text-dim hover:bg-white/5 hover:text-fg"><Clock size={13} />{r.eventIds.length} event{r.eventIds.length === 1 ? "" : "s"}</Link>
                <div className="ml-auto flex gap-1">
                  {r.state !== "dismissed" ? <Button size="sm" onClick={() => setState(r.id, "dismissed")}>Dismiss</Button> : <Button size="sm" onClick={() => setState(r.id, "seen")}>Restore</Button>}
                  {r.state === "new" && <Button size="sm" onClick={() => setState(r.id, "seen")}>Mark as read</Button>}
                </div>
              </div>
              {why && (
                <ol className="mt-4 animate-fade-in space-y-2 border-t border-line pt-4">
                  <div className="label mb-2">RAM recommendation table · rows checked in order, first match wins</div>
                  {r.trace.map((t) => {
                    const notReached = t.detail.startsWith("Not reached");
                    return (
                      <li key={t.row} className={clsx("flex items-start gap-3 rounded-lg border p-3", t.result ? "border-ok/40 bg-ok/[0.06]" : notReached ? "border-dashed border-line opacity-60" : "border-line")}>
                        <span className={clsx("flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs", t.result ? "bg-ok/20 text-ok" : "bg-white/5 text-mute")}>{t.row}</span>
                        <div className="min-w-0 flex-1"><div className="text-sm">{t.condition}</div><div className="mt-0.5 text-xs text-mute">{t.detail}</div></div>
                        <span className={clsx("font-mono text-[11px]", t.result ? "text-ok" : "text-mute")}>{t.result ? "MATCH" : notReached ? "skipped" : "no"}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export function ruleCondition(rule: RuleId) {
  const s = useSeeker.getState().settings;
  return s ? RULE_INFO[rule].condition(s) : "";
}
