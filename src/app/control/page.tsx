"use client";
import { Fingerprint, Hourglass, ListChecks, Power, Repeat2, ScanLine, ShieldCheck, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import { CmdBadge, CommandRow, PowerButtons, ProcessTable, StatusPill, useLatest } from "@/components/domain";
import { Badge, Empty, PageHeader, Panel, Tabs } from "@/components/ui";
import { STATUS_LABEL } from "@/lib/engine";
import type { CommandStatus, CommandType } from "@/lib/types";
import { useSeeker } from "@/store/seeker";

export default function ControlPage() {
  const computers = useSeeker((s) => s.computers);
  const commands = useSeeker((s) => s.commands);
  const [type, setType] = useState<"all" | CommandType>("all");
  const [pc, setPc] = useState(computers.find((c) => c.id === "sazed-laptop")?.id ?? computers[0]?.id);

  const inFlight = useMemo(() => commands.filter((c) => ["pending", "sent", "accepted"].includes(c.status)), [commands]);
  const log = useMemo(() => commands.filter((c) => type === "all" || c.type === type).sort((a, b) => b.created.localeCompare(a.created)), [commands, type]);
  const counts = useMemo(() => commands.reduce<Partial<Record<CommandStatus, number>>>((acc, c) => ({ ...acc, [c.status]: (acc[c.status] ?? 0) + 1 }), {}), [commands]);

  return (
    <>
      <PageHeader kicker="// remote management" title="Control">
        <Badge tone="info" dot>{inFlight.length} in progress</Badge>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-2">
        {computers.map((c) => (
          <div key={c.id} className="panel p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono font-semibold">{c.name}</div>
                <div className="mt-0.5 text-xs text-mute">{c.ip} · {c.mac}</div>
              </div>
              <StatusPill status={c.status} />
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs text-mute"><Zap size={12} className={c.wol.supported ? "text-bronze" : "text-mute"} />{c.wol.supported ? `Wake-on-LAN from ${c.wol.states.join(", ")}` : "Wake-on-LAN not available"}</div>
            <div className="mt-3"><PowerButtons c={c} size="sm" /></div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <Panel title="In progress" icon={<Repeat2 size={14} />} bodyClass="py-1">
            {inFlight.length === 0 ? <Empty title="No commands in progress" body="Commands appear here from 'pending' until a final status." /> : inFlight.map((c) => <CommandRow key={c.id} cmd={c} />)}
          </Panel>

          <EndProcess pc={pc} setPc={setPc} />

          <Panel title="Command log" icon={<ListChecks size={14} />} bodyClass="py-1"
            actions={<Tabs size="sm" value={type} onChange={setType} options={[{ value: "all", label: "all" }, { value: "wake", label: "wake" }, { value: "restart", label: "restart" }, { value: "shutdown", label: "shutdown" }, { value: "kill_process", label: "process" }]} />}>
            {log.length === 0 ? <Empty title="No commands" /> : log.map((c) => <CommandRow key={c.id} cmd={c} />)}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Status overview" icon={<Power size={14} />}>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(STATUS_LABEL) as CommandStatus[]).map((s) => <span key={s} className="flex items-center gap-1.5"><CmdBadge status={s} /><span className="font-mono text-xs text-mute">{counts[s] ?? 0}</span></span>)}
            </div>
          </Panel>
          <Panel title="How commands stay safe" icon={<ShieldCheck size={14} />}>
            <ul className="space-y-3.5 text-sm text-dim">
              <li className="flex gap-3"><Fingerprint size={16} className="mt-0.5 shrink-0 text-bronze" /><span>Every command has a <b className="text-fg">unique id</b>. If a response is lost it is resent with the same id; the agent keeps executed ids in a local file, so a command never runs twice, even after a restart.</span></li>
              <li className="flex gap-3"><Hourglass size={16} className="mt-0.5 shrink-0 text-bronze" /><span>Commands <b className="text-fg">expire after 2 minutes</b>. An old shutdown can never run hours later.</span></li>
              <li className="flex gap-3"><ScanLine size={16} className="mt-0.5 shrink-0 text-bronze" /><span>Ending a process checks <b className="text-fg">PID + name + creation time</b>, because a PID can be reused by a new process.</span></li>
              <li className="flex gap-3"><Repeat2 size={16} className="mt-0.5 shrink-0 text-bronze" /><span>An identical repeated report is ignored; a valid change (accepted → done) is applied.</span></li>
              <li className="flex gap-3"><Power size={16} className="mt-0.5 shrink-0 text-bronze" /><span>A restart is confirmed by a <b className="text-fg">new boot time</b>. A shutdown can only be <i>probably done</i>. Unconfirmed results are shown as such, not as success.</span></li>
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}

function EndProcess({ pc, setPc }: { pc: string; setPc: (id: string) => void }) {
  const computers = useSeeker((s) => s.computers);
  const c = computers.find((x) => x.id === pc);
  const { sample } = useLatest(pc);
  const lc = useSeeker((s) => s.live[pc]);
  const procs = useMemo(() => {
    const src = sample ?? lc?.procs;
    if (!src || c?.status !== "online") return [];
    return [...src.topRam].sort((a, b) => b.rssMb - a.rssMb);
  }, [sample, lc, c?.status]);
  if (!c) return null;
  return (
    <Panel title="End a process" icon={<ScanLine size={14} />} actions={
      <select value={pc} onChange={(e) => setPc(e.target.value)} className="h-8 rounded-lg border border-line bg-ink px-2 text-xs text-dim outline-none focus:border-bronze/60">
        {computers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>}>
      <ProcessTable computer={c} procs={procs} sortBy="ram" />
      {c.id === "sazed-laptop" && procs.some((p) => p.name === "ms-teams.exe") && (
        <p className="mt-3 rounded-lg border border-bronze/25 bg-bronze/[0.06] p-2.5 text-xs text-dim">Try it: <span className="font-mono text-bronze-2">ms-teams.exe</span> is leaking memory. End it and watch available RAM recover on the computer page.</p>
      )}
    </Panel>
  );
}
