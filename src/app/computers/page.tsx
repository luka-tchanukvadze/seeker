"use client";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { StatusPill, useLatest } from "@/components/domain";
import { Badge, PageHeader } from "@/components/ui";
import { ago, PROFILE_LABEL } from "@/lib/format";
import type { Computer } from "@/lib/types";
import { useSeeker } from "@/store/seeker";

function Row({ c }: { c: Computer }) {
  const { values } = useLatest(c.id);
  const simNow = useSeeker((s) => s.simNow);
  const cell = (v: number | null | undefined, unit: string, d = 0) => (v === null || v === undefined ? <span className="text-mute">n/a</span> : `${v.toFixed(d)}${unit}`);
  return (
    <Link href={`/computers/${c.id}`} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-line/60 px-4 py-3.5 last:border-0 hover:bg-white/[0.02] lg:grid-cols-[1.4fr_1fr_0.9fr_repeat(3,0.6fr)_auto]">
      <div className="min-w-0">
        <div className="font-mono text-sm font-semibold">{c.name}</div>
        <div className="truncate text-xs text-mute">{c.owner} · {c.cpu.model} · {c.ramGb} GB · {c.gpu?.model ?? "no NVIDIA GPU"}</div>
      </div>
      <div className="hidden text-xs text-dim lg:block"><div>{c.os}</div><div className="font-mono text-[11px] text-mute">{c.ip}</div></div>
      <div className="hidden lg:block"><Badge tone="mute">{PROFILE_LABEL[c.profile]}</Badge></div>
      <div className="hidden font-mono text-xs lg:block"><div className="label">cpu</div>{cell(values?.cpu, "%")}</div>
      <div className="hidden font-mono text-xs lg:block"><div className="label">ram free</div>{cell(values?.ramAvail, "%", 1)}</div>
      <div className="hidden font-mono text-xs lg:block"><div className="label">seen</div>{c.status === "online" ? "now" : ago(c.lastSeen, simNow)}</div>
      <div className="flex items-center gap-3"><StatusPill status={c.status} /><ChevronRight size={15} className="text-mute group-hover:text-bronze" /></div>
    </Link>
  );
}

export default function Computers() {
  const computers = useSeeker((s) => s.computers);
  return (
    <>
      <PageHeader kicker="// agents" title="Computers">
        <Link href="/settings#computers" className="inline-flex h-9 items-center rounded-lg border border-line-2 bg-panel-2 px-3.5 text-sm hover:border-bronze/50 hover:text-bronze-2">+ Add computer</Link>
      </PageHeader>
      <div className="panel overflow-hidden">{computers.map((c) => <Row key={c.id} c={c} />)}</div>
      <p className="mt-3 px-1 text-xs text-mute">Each computer runs a small agent that sends measurements every 5 seconds over HTTPS and receives commands in the response, so no port is opened on the computer.</p>
    </>
  );
}
