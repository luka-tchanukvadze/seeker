"use client";
import { Activity, ArrowRight, Cpu, Database, Leaf, Lightbulb, Power, Server, Thermometer } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ComputerCard, EventRow, RecommendationCard, useLatest } from "@/components/domain";
import { EventDrawer } from "@/components/EventDrawer";
import { Badge, Meter, PageHeader, Panel, Stat } from "@/components/ui";
import { ago, duration } from "@/lib/format";
import type { PerfEvent } from "@/lib/types";
import { useSeeker } from "@/store/seeker";

export default function Overview() {
  const computers = useSeeker((s) => s.computers);
  const events = useSeeker((s) => s.events);
  const recs = useSeeker((s) => s.recommendations);
  const commands = useSeeker((s) => s.commands);
  const server = useSeeker((s) => s.data?.server);
  const simNow = useSeeker((s) => s.simNow);
  const [open, setOpen] = useState<PerfEvent | null>(null);

  const online = computers.filter((c) => c.status === "online").length;
  const active = events.filter((e) => e.end === null).length;
  const newRecs = recs.filter((r) => r.state === "new");
  const recent = useMemo(() => [...events].sort((a, b) => b.start.localeCompare(a.start)).slice(0, 6), [events]);
  const week = events.filter((e) => Date.parse(e.start) > simNow - 7 * 864e5).length;
  const inFlight = commands.filter((c) => ["pending", "sent", "accepted"].includes(c.status)).length;

  return (
    <>
      <PageHeader kicker="// home network · seeker-pi" title="Overview">
        <Badge tone="ok" dot>LAN only · TLS 1.3</Badge>
        <Badge tone="mute">demo · simulated data</Badge>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Computers online" value={`${online}/${computers.length}`} sub={`${computers.length - online} offline or not responding`} icon={<Cpu size={15} />} tone={online === computers.length ? "ok" : "bronze"} />
        <Stat label="Active events" value={active} sub={`${week} events in the last 7 days`} icon={<Activity size={15} />} tone={active ? "crit" : "ok"} />
        <Stat label="New recommendations" value={newRecs.length} sub="based on repeated events" icon={<Lightbulb size={15} />} tone={newRecs.length ? "bronze" : "mute"} />
        <Stat label="Commands in progress" value={inFlight} sub={`${commands.length} in the command log`} icon={<Power size={15} />} tone={inFlight ? "info" : "mute"} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            {computers.map((c) => <ComputerCard key={c.id} c={c} />)}
          </div>
          <Panel title="Latest events" icon={<Activity size={14} />} actions={<Link href="/events" className="flex items-center gap-1 text-xs text-mute hover:text-bronze">All events <ArrowRight size={12} /></Link>} bodyClass="py-1">
            {recent.map((e) => <EventRow key={e.id} e={e} onOpen={setOpen} />)}
          </Panel>
        </div>

        <div className="space-y-6">
          {server && <PiPanel />}
          <EnergyHint />
          <Panel title="New recommendations" icon={<Lightbulb size={14} />} actions={<Link href="/recommendations" className="text-xs text-mute hover:text-bronze">View all</Link>} bodyClass="space-y-3">
            {newRecs.length === 0 && <div className="text-sm text-mute">Nothing new.</div>}
            {newRecs.slice(0, 2).map((r) => <RecommendationCard key={r.id} r={r} compact />)}
          </Panel>
          <div className="px-1 font-mono text-[10.5px] leading-5 text-mute">data refreshed {ago(simNow - 1000, simNow)} · samples every 5 s · history in 1-minute and hourly aggregates</div>
        </div>
      </div>
      <EventDrawer event={open} onClose={() => setOpen(null)} />
    </>
  );
}

function PiPanel() {
  const server = useSeeker((s) => s.data!.server);
  const simNow = useSeeker((s) => s.simNow);
  // Small live wobble so the server panel feels alive.
  const temp = server.cpuTemp + Math.sin(simNow / 9000) * 1.4;
  const load = server.cpuLoad + Math.abs(Math.sin(simNow / 5000)) * 6;
  return (
    <Panel title="Raspberry Pi server" icon={<Server size={14} />} accent actions={<Link href="/server" className="text-xs text-mute hover:text-bronze">Details</Link>}>
      <div className="mb-3 flex items-center justify-between">
        <div><div className="font-mono text-sm">{server.hostname}</div><div className="text-xs text-mute">{server.model}</div></div>
        <Badge tone="ok" dot>up {duration(simNow - Date.parse(server.uptimeSince))}</Badge>
      </div>
      <div className="space-y-2.5">
        <Meter label="CPU load" value={load} tone="ok" />
        <Meter label="Memory" value={(server.ramUsedMb / server.ramTotalMb) * 100} tone="ok" hint={`${server.ramUsedMb} / ${server.ramTotalMb} MB`} />
        <Meter label={`Storage (${server.storage.device})`} value={(server.storage.usedGb / server.storage.totalGb) * 100} tone="ok" hint={`${server.storage.usedGb} / ${server.storage.totalGb} GB`} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs">
        <div className="rounded-lg border border-line bg-ink p-2"><Thermometer size={12} className="mb-1 text-bronze" /><span className="text-fg">{temp.toFixed(1)} °C</span></div>
        <div className="rounded-lg border border-line bg-ink p-2"><Database size={12} className="mb-1 text-bronze" /><span className="text-fg">{server.db.sizeMb} MB</span> <span className="text-mute">SQLite</span></div>
      </div>
    </Panel>
  );
}

/** Points out a computer left running idle: the thesis links remote power control to energy use. */
function EnergyHint() {
  const office = useSeeker((s) => s.computers.find((c) => c.id === "office-pc"));
  const history = useSeeker((s) => s.data?.history["office-pc"]);
  const simNow = useSeeker((s) => s.simNow);
  const { values } = useLatest("office-pc");
  const idleSince = useMemo(() => {
    if (!history) return null;
    for (let i = history.length - 1; i >= 0; i--) if ((history[i].cpu ?? 0) > 8) return Date.parse(history[i].t) + 3600e3;
    return null;
  }, [history]);
  if (!office || office.status !== "online" || !values || (values.cpu ?? 100) > 8 || !idleSince) return null;
  return (
    <Link href="/computers/office-pc" className="panel panel-hover block border-ok/25 p-4">
      <div className="flex items-start gap-3">
        <Leaf size={18} className="mt-0.5 text-ok" />
        <div>
          <div className="text-sm">OFFICE-PC has been idle for {duration(simNow - idleSince)}</div>
          <p className="mt-1 text-xs text-mute">CPU around {values.cpu?.toFixed(0)}% since Friday evening. You can shut it down now and wake it with Wake-on-LAN from sleep or hibernation later.</p>
        </div>
      </div>
    </Link>
  );
}
