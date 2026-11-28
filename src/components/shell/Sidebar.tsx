"use client";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { useSeeker } from "@/store/seeker";
import { Logo } from "./Logo";
import { NAV } from "./nav";

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  const events = useSeeker((s) => s.events);
  const recs = useSeeker((s) => s.recommendations);
  const commands = useSeeker((s) => s.commands);
  const computers = useSeeker((s) => s.computers);
  const server = useSeeker((s) => s.data?.server);

  const counts = useMemo(() => ({
    events: events.filter((e) => e.end === null).length,
    recs: recs.filter((r) => r.state === "new").length,
    commands: commands.filter((c) => ["pending", "sent", "accepted"].includes(c.status)).length,
  }), [events, recs, commands]);
  const online = computers.filter((c) => c.status === "online").length;

  return (
    <nav className="flex h-full flex-col">
      <div className="px-5 pt-5 pb-6"><Logo /></div>
      <div className="label px-5 pb-2">Navigation</div>
      <ul className="flex-1 space-y-0.5 px-3">
        {NAV.map((item) => {
          const active = item.href === "/" ? path === "/" : path.startsWith(item.href);
          const n = item.key ? counts[item.key] : 0;
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link href={item.href} onClick={onNavigate} title={item.hint}
                className={clsx("group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                  active ? "bg-bronze/[0.09] text-bronze-2" : "text-dim hover:bg-white/[0.04] hover:text-fg")}>
                {active && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-bronze shadow-[0_0_10px_#d39253]" />}
                <Icon size={17} className={active ? "text-bronze" : "text-mute group-hover:text-dim"} />
                <span className="flex-1">{item.label}</span>
                {n > 0 && (
                  <span className={clsx("min-w-5 rounded-md px-1.5 text-center font-mono text-[10.5px] leading-5",
                    item.key === "events" ? "bg-crit/15 text-crit" : item.key === "commands" ? "bg-info/15 text-info" : "bg-bronze/15 text-bronze-2")}>{n}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="m-3 rounded-xl border border-line bg-ink p-3">
        <div className="flex items-center gap-2">
          <span className="led led-ok animate-pulse-slow" />
          <span className="font-mono text-xs text-fg">{server?.hostname ?? "seeker-pi"}</span>
        </div>
        <div className="mt-2 font-mono text-[11px] leading-5 text-mute">
          <div>{server?.ip ?? "192.168.1.10"} · LAN only</div>
          <div>{online}/{computers.length} agents online</div>
        </div>
      </div>
    </nav>
  );
}
