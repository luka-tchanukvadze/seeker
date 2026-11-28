"use client";
import clsx from "clsx";
import { Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSeeker } from "@/store/seeker";
import { timeSec } from "@/lib/format";

const LEVEL = { info: "text-mute", ok: "text-ok", warn: "text-warn", crit: "text-crit", cmd: "text-info" } as const;

/** Bottom panel with the live agent and server log. */
export function Terminal() {
  const logs = useSeeker((s) => s.logs);
  const setTerminal = useSeeker((s) => s.setTerminal);
  const [filter, setFilter] = useState<"all" | "warn" | "cmd">("all");
  const [cleared, setCleared] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => logs.filter((l) => l.id > cleared && (filter === "all" || (filter === "warn" ? l.level === "warn" || l.level === "crit" : l.level === "cmd"))).slice(-200), [logs, filter, cleared]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [shown.length]);

  return (
    <div className="flex h-56 flex-col border-t border-line bg-[#05080b]/95 backdrop-blur">
      <div className="flex items-center gap-3 border-b border-line px-4 py-1.5">
        <span className="font-mono text-[11px] text-bronze">seeker@pi:~$ tail -f agent.log</span>
        <div className="ml-auto flex items-center gap-1">
          {(["all", "warn", "cmd"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={clsx("rounded px-2 py-0.5 font-mono text-[10.5px]", filter === f ? "bg-white/10 text-fg" : "text-mute hover:text-fg")}>{f === "warn" ? "warnings" : f === "cmd" ? "commands" : "all"}</button>
          ))}
          <button onClick={() => setCleared(logs[logs.length - 1]?.id ?? 0)} className="rounded p-1 text-mute hover:text-fg" aria-label="Clear"><Trash2 size={13} /></button>
          <button onClick={() => setTerminal(false)} className="rounded p-1 text-mute hover:text-fg" aria-label="Close"><X size={14} /></button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-2 font-mono text-[11.5px] leading-[1.65]">
        {shown.map((l) => (
          <div key={l.id} className="flex gap-3">
            <span className="shrink-0 text-line-2">{timeSec(l.t)}</span>
            <span className={clsx("w-24 shrink-0 truncate", l.src === "lab" ? "text-violet" : "text-dim")}>{l.src}</span>
            <span className={LEVEL[l.level]}>{l.msg}</span>
          </div>
        ))}
        <div ref={end} className="text-bronze"><span className="animate-blink">▍</span></div>
      </div>
    </div>
  );
}
