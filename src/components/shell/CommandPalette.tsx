"use client";
import clsx from "clsx";
import { ArrowRight, Cpu, FastForward, LogOut, Power, Search, SquareTerminal, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSeeker } from "@/store/seeker";
import { NAV } from "./nav";

interface Action { id: string; group: string; label: string; hint?: string; icon: ReactNode; run: () => void }

/** Ctrl+K palette: jump to pages and computers, or run common actions. */
export function CommandPalette() {
  const open = useSeeker((s) => s.paletteOpen);
  const setOpen = useSeeker((s) => s.setPalette);
  const computers = useSeeker((s) => s.computers);
  const setSpeed = useSeeker((s) => s.setSpeed);
  const setTerminal = useSeeker((s) => s.setTerminal);
  const terminalOpen = useSeeker((s) => s.terminalOpen);
  const issue = useSeeker((s) => s.issueCommand);
  const toast = useSeeker((s) => s.toast);
  const logout = useSeeker((s) => s.logout);
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);

  const actions = useMemo<Action[]>(() => {
    const go = (href: string) => () => router.push(href);
    const list: Action[] = NAV.map((n) => ({ id: `nav-${n.href}`, group: "Go to", label: n.label, hint: n.hint, icon: <n.icon size={15} />, run: go(n.href) }));
    for (const c of computers) list.push({ id: `pc-${c.id}`, group: "Computers", label: c.name, hint: `${c.owner} · ${c.os} · ${c.status}`, icon: <Cpu size={15} />, run: go(`/computers/${c.id}`) });
    for (const c of computers.filter((x) => x.status === "offline" && x.wol.supported)) {
      list.push({ id: `wake-${c.id}`, group: "Actions", label: `Wake ${c.name}`, hint: "Send a Wake-on-LAN magic packet", icon: <Zap size={15} />, run: () => { issue(c.id, "wake"); toast({ kind: "info", title: `Magic packet sent to ${c.name}`, body: "Waiting for the agent to reconnect…" }); router.push("/control"); } });
    }
    list.push(
      { id: "lab-all", group: "Actions", label: "Run all test scenarios", hint: "Lab: expected vs actual", icon: <Power size={15} />, run: go("/lab?run=all") },
      { id: "speed-60", group: "Simulation", label: "Speed 60x", hint: "One minute per second", icon: <FastForward size={15} />, run: () => setSpeed(60) },
      { id: "speed-1", group: "Simulation", label: "Speed 1x (real time)", icon: <FastForward size={15} />, run: () => setSpeed(1) },
      { id: "term", group: "Simulation", label: terminalOpen ? "Hide agent log" : "Show agent log", hint: "`", icon: <SquareTerminal size={15} />, run: () => setTerminal(!terminalOpen) },
      { id: "logout", group: "Account", label: "Sign out", icon: <LogOut size={15} />, run: () => { logout(); router.push("/login"); } },
    );
    return list;
  }, [computers, router, issue, toast, setSpeed, setTerminal, terminalOpen, logout]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? actions.filter((a) => `${a.label} ${a.hint ?? ""} ${a.group}`.toLowerCase().includes(t)) : actions;
  }, [actions, q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(!useSeeker.getState().paletteOpen); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);
  useEffect(() => { if (open) { setQ(""); setSel(0); } }, [open]);

  if (!open) return null;
  const run = (a: Action) => { setOpen(false); a.run(); };
  let lastGroup = "";
  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-black/70 backdrop-blur-sm" onClick={() => setOpen(false)} />
      <div className="panel brackets relative w-full max-w-xl animate-slide-up overflow-hidden !p-0">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={16} className="text-bronze" />
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} placeholder="Type a page, computer or action…"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, shown.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
              if (e.key === "Enter" && shown[sel]) run(shown[sel]);
              if (e.key === "Escape") setOpen(false);
            }}
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-mute" />
          <kbd className="rounded border border-line-2 px-1.5 font-mono text-[10px] text-mute">esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto py-1.5">
          {shown.length === 0 && <li className="px-4 py-6 text-center text-sm text-mute">No matches.</li>}
          {shown.map((a, i) => {
            const header = a.group !== lastGroup ? a.group : null; lastGroup = a.group;
            return (
              <li key={a.id}>
                {header && <div className="label px-4 pb-1 pt-2.5">{header}</div>}
                <button onMouseEnter={() => setSel(i)} onClick={() => run(a)}
                  className={clsx("flex w-full items-center gap-3 px-4 py-2 text-left", i === sel ? "bg-bronze/10 text-bronze-2" : "text-dim")}>
                  <span className={i === sel ? "text-bronze" : "text-mute"}>{a.icon}</span>
                  <span className="text-sm">{a.label}</span>
                  {a.hint && <span className="ml-auto truncate pl-4 text-xs text-mute">{a.hint}</span>}
                  {i === sel && <ArrowRight size={14} className="shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
