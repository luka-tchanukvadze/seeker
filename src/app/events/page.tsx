"use client";
import clsx from "clsx";
import { Activity, Filter } from "lucide-react";
import { useMemo, useState } from "react";
import { EventRow, RULE_ICON } from "@/components/domain";
import { EventDrawer } from "@/components/EventDrawer";
import { Badge, Empty, PageHeader, Panel, Tabs } from "@/components/ui";
import { RULE_INFO, RULES } from "@/lib/engine";
import { dateTime, day } from "@/lib/format";
import type { PerfEvent, RuleId } from "@/lib/types";
import { useSeeker } from "@/store/seeker";

const RULE_BAR: Record<RuleId, string> = { CPU: "bg-info", RAM: "bg-bronze", DISK: "bg-violet", GPU: "bg-crit" };
type Period = "24h" | "7d" | "30d";
const PERIOD_MS: Record<Period, number> = { "24h": 864e5, "7d": 7 * 864e5, "30d": 30 * 864e5 };

export default function EventsPage() {
  const events = useSeeker((s) => s.events);
  const computers = useSeeker((s) => s.computers);
  const settings = useSeeker((s) => s.settings);
  const simNow = useSeeker((s) => s.simNow);
  const [rules, setRules] = useState<RuleId[]>([...RULES]);
  const [pc, setPc] = useState("all");
  const [state, setState] = useState<"all" | "active" | "ended" | "incomplete">("all");
  const [period, setPeriod] = useState<Period>("30d");
  const [open, setOpen] = useState<PerfEvent | null>(null);

  const from = simNow - PERIOD_MS[period];
  const list = useMemo(() => events
    .filter((e) => rules.includes(e.rule) && (pc === "all" || e.computerId === pc) && Date.parse(e.start) >= from)
    .filter((e) => state === "all" || (state === "active" ? e.end === null : state === "ended" ? e.end !== null && e.complete : !e.complete))
    .sort((a, b) => b.start.localeCompare(a.start)), [events, rules, pc, state, from]);
  const byRule = useMemo(() => Object.fromEntries(RULES.map((r) => [r, events.filter((e) => e.rule === r && Date.parse(e.start) >= from).length])) as Record<RuleId, number>, [events, from]);

  return (
    <>
      <PageHeader kicker="// analyzer" title="Events">
        <Tabs value={period} onChange={setPeriod} options={[{ value: "24h", label: "24 h" }, { value: "7d", label: "7 days" }, { value: "30d", label: "30 days" }]} />
      </PageHeader>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {RULES.map((r) => {
          const Icon = RULE_ICON[r];
          const on = rules.includes(r);
          return (
            <button key={r} onClick={() => setRules(on ? rules.filter((x) => x !== r) : [...rules, r])}
              className={clsx("panel panel-hover p-4 text-left transition-opacity", !on && "opacity-40")}>
              <div className="flex items-center justify-between"><span className="label">{RULE_INFO[r].name}</span><Icon size={15} className="text-mute" /></div>
              <div className="mt-2 font-mono text-2xl font-semibold">{byRule[r]}</div>
              <div className="mt-1 text-[11px] text-mute">{settings ? RULE_INFO[r].condition(settings) : ""}</div>
            </button>
          );
        })}
      </div>

      <Timeline events={events.filter((e) => rules.includes(e.rule))} from={from} to={simNow} onOpen={setOpen} />

      <Panel className="mt-6" title={`${list.length} events`} icon={<Activity size={14} />} bodyClass="py-1"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Filter size={13} className="text-mute" />
            <select value={pc} onChange={(e) => setPc(e.target.value)} className="h-8 rounded-lg border border-line bg-ink px-2 text-xs text-dim outline-none focus:border-bronze/60">
              <option value="all">All computers</option>
              {computers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <Tabs size="sm" value={state} onChange={setState} options={[{ value: "all", label: "all" }, { value: "active", label: "active" }, { value: "ended", label: "ended" }, { value: "incomplete", label: "incomplete" }]} />
          </div>
        }>
        {list.length === 0 ? <Empty icon={<Activity size={20} />} title="No events match these filters" body="Try a longer period, or run a scenario in the Lab." /> : list.map((e) => <EventRow key={e.id} e={e} onOpen={setOpen} />)}
      </Panel>
      <EventDrawer event={open} onClose={() => setOpen(null)} />
    </>
  );
}

/** Swimlane per computer: each event is a bar on the time axis. */
function Timeline({ events, from, to, onOpen }: { events: PerfEvent[]; from: number; to: number; onOpen: (e: PerfEvent) => void }) {
  const computers = useSeeker((s) => s.computers);
  const span = to - from;
  const ticks = useMemo(() => {
    const n = span > 2 * 864e5 ? Math.min(8, Math.round(span / 864e5)) : 6;
    return Array.from({ length: n + 1 }, (_, i) => from + (span * i) / n);
  }, [from, span]);
  const x = (t: number) => `${Math.max(0, Math.min(100, ((t - from) / span) * 100))}%`;
  return (
    <div className="panel overflow-x-auto p-4">
      <div className="min-w-[640px]">
        <div className="mb-2 ml-36 flex justify-between font-mono text-[10px] text-mute">
          {ticks.map((t) => <span key={t}>{span > 2 * 864e5 ? day(t) : new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>)}
        </div>
        {computers.map((c) => (
          <div key={c.id} className="flex items-center gap-3 border-t border-line/60 py-2.5">
            <div className="w-[132px] shrink-0 truncate font-mono text-xs text-dim">{c.name}</div>
            <div className="relative h-6 flex-1 rounded-md bg-white/[0.025]">
              {events.filter((e) => e.computerId === c.id && (e.end ? Date.parse(e.end) : to) >= from).map((e) => {
                const s = Date.parse(e.start), en = e.end ? Date.parse(e.end) : to;
                return (
                  <button key={e.id} onClick={() => onOpen(e)} title={`${e.rule} · ${dateTime(e.start)}`}
                    className={clsx("absolute top-1 h-4 min-w-[5px] rounded-sm opacity-80 transition hover:opacity-100 hover:ring-1 hover:ring-fg", RULE_BAR[e.rule], e.end === null && "animate-pulse", !e.complete && "bg-[repeating-linear-gradient(45deg,transparent_0_3px,rgb(0_0_0/0.35)_3px_6px)]")}
                    style={{ left: x(s), width: `calc(${x(en)} - ${x(s)})` }} />
                );
              })}
            </div>
          </div>
        ))}
        <div className="mt-3 flex flex-wrap gap-3 border-t border-line pt-3">
          {RULES.map((r) => <span key={r} className="flex items-center gap-1.5 font-mono text-[10.5px] text-mute"><span className={clsx("h-2 w-3 rounded-sm", RULE_BAR[r])} />{r}</span>)}
          <Badge tone="mute">striped = incomplete data</Badge>
        </div>
      </div>
    </div>
  );
}
