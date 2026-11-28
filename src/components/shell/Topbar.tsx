"use client";
import clsx from "clsx";
import { Bell, ChevronDown, LogOut, Menu, Pause, Play, Search, SquareTerminal } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSeeker } from "@/store/seeker";
import { ago } from "@/lib/format";
import { NAV } from "./nav";

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const path = usePathname();
  const router = useRouter();
  const simNow = useSeeker((s) => s.simNow);
  const speed = useSeeker((s) => s.speed);
  const setSpeed = useSeeker((s) => s.setSpeed);
  const setPalette = useSeeker((s) => s.setPalette);
  const terminalOpen = useSeeker((s) => s.terminalOpen);
  const setTerminal = useSeeker((s) => s.setTerminal);
  const events = useSeeker((s) => s.events);
  const computers = useSeeker((s) => s.computers);
  const user = useSeeker((s) => s.data?.user);
  const logout = useSeeker((s) => s.logout);
  const [bellOpen, setBellOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [seenAt, setSeenAt] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) { setBellOpen(false); setUserOpen(false); } };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, []);

  const recent = useMemo(() => [...events].sort((a, b) => b.start.localeCompare(a.start)).slice(0, 7), [events]);
  const unseen = recent.filter((e) => Date.parse(e.start) > seenAt && Date.parse(e.start) > simNow - 24 * 3600e3).length;
  const title = NAV.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href)))?.label ?? "Seeker";
  const name = (id: string) => computers.find((c) => c.id === id)?.name ?? id;
  const d = new Date(simNow || Date.now());

  return (
    <header ref={ref} className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-void/80 px-4 backdrop-blur-md lg:px-6">
      <button className="rounded-md p-1.5 text-dim hover:bg-white/5 lg:hidden" onClick={onMenu} aria-label="Open menu"><Menu size={18} /></button>
      <div className="hidden font-mono text-xs text-mute sm:block">seeker <span className="text-line-2">/</span> <span className="text-fg">{title.toLowerCase()}</span></div>

      <button onClick={() => setPalette(true)} className="ml-auto flex h-9 items-center gap-2 rounded-lg border border-line bg-ink px-3 text-xs text-mute transition-colors hover:border-line-2 hover:text-dim sm:ml-6 sm:w-64 lg:ml-auto">
        <Search size={14} /> <span className="hidden sm:inline">Search or run a command…</span>
        <kbd className="ml-auto hidden rounded border border-line-2 px-1.5 font-mono text-[10px] sm:inline">Ctrl K</kbd>
      </button>

      {/* Simulated clock and speed: the demo engine runs on its own clock. */}
      <div className="hidden items-center gap-2 rounded-lg border border-line bg-ink px-2 py-1 md:flex" title="Simulated time. Speed it up to see events and commands progress faster.">
        <span className={clsx("led", speed === 0 ? "led-warn" : "led-ok animate-pulse-slow")} />
        <span className="font-mono text-xs tabular-nums text-fg">{d.toLocaleDateString([], { weekday: "short" })} {d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
        <div className="flex">
          <button onClick={() => setSpeed(speed === 0 ? 1 : 0)} className="rounded p-1 text-mute hover:text-fg" aria-label={speed === 0 ? "Resume" : "Pause"}>{speed === 0 ? <Play size={13} /> : <Pause size={13} />}</button>
          {([1, 10, 60] as const).map((s) => (
            <button key={s} onClick={() => setSpeed(s)} className={clsx("rounded px-1.5 font-mono text-[11px]", speed === s ? "bg-bronze/15 text-bronze-2" : "text-mute hover:text-fg")}>{s}x</button>
          ))}
        </div>
      </div>

      <button onClick={() => setTerminal(!terminalOpen)} className={clsx("rounded-lg p-2 transition-colors hover:bg-white/5", terminalOpen ? "text-bronze-2" : "text-dim")} title="Agent log (`)" aria-label="Toggle agent log"><SquareTerminal size={17} /></button>

      <div className="relative">
        <button onClick={() => { setBellOpen(!bellOpen); setUserOpen(false); setSeenAt(simNow); }} className="relative rounded-lg p-2 text-dim hover:bg-white/5" aria-label="Notifications">
          <Bell size={17} />
          {unseen > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-crit shadow-[0_0_8px_#ff5f6d]" />}
        </button>
        {bellOpen && (
          <div className="panel absolute right-0 top-11 w-80 animate-slide-up overflow-hidden !p-0">
            <div className="border-b border-line px-4 py-2.5 label">Recent events</div>
            <ul className="max-h-80 overflow-y-auto">
              {recent.map((e) => (
                <li key={e.id}>
                  <Link href="/events" onClick={() => setBellOpen(false)} className="block border-b border-line/60 px-4 py-2.5 hover:bg-white/[0.03]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm">{name(e.computerId)} · {e.rule}</span>
                      <span className="font-mono text-[10.5px] text-mute">{ago(e.start, simNow)}</span>
                    </div>
                    <div className="mt-0.5 line-clamp-1 text-xs text-mute">{e.cause}</div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="relative">
        <button onClick={() => { setUserOpen(!userOpen); setBellOpen(false); }} className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 hover:bg-white/5">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-bronze-2 to-bronze-deep font-mono text-xs font-bold text-void">{(user?.displayName ?? "A")[0]}</span>
          <span className="hidden text-sm sm:inline">{user?.displayName ?? "Admin"}</span>
          <ChevronDown size={14} className="text-mute" />
        </button>
        {userOpen && (
          <div className="panel absolute right-0 top-11 w-56 animate-slide-up !p-0">
            <div className="border-b border-line px-4 py-3">
              <div className="text-sm">{user?.displayName}</div>
              <div className="font-mono text-[11px] text-mute">{user?.email}</div>
              <div className="font-mono text-[11px] text-mute">@{user?.username} · administrator</div>
            </div>
            <Link href="/settings" onClick={() => setUserOpen(false)} className="block px-4 py-2 text-sm text-dim hover:bg-white/[0.04] hover:text-fg">Account settings</Link>
            <button onClick={() => { logout(); router.push("/login"); }} className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-crit hover:bg-crit/10"><LogOut size={14} /> Sign out</button>
          </div>
        )}
      </div>
    </header>
  );
}
