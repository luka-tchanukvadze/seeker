"use client";
import clsx from "clsx";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useSeeker } from "@/store/seeker";
import { BootScreen } from "./BootScreen";
import { CommandPalette } from "./CommandPalette";
import { LogoMark } from "./Logo";
import { Sidebar } from "./Sidebar";
import { Terminal } from "./Terminal";
import { Toasts } from "./Toasts";
import { Topbar } from "./Topbar";

/** Loads the demo data, runs the simulation clock and renders the app frame. */
export function AppShell({ children }: { children: ReactNode }) {
  const ready = useSeeker((s) => s.ready);
  const init = useSeeker((s) => s.init);
  const tick = useSeeker((s) => s.tick);
  const loggedIn = useSeeker((s) => s.loggedIn);
  const booted = useSeeker((s) => s.booted);
  const terminalOpen = useSeeker((s) => s.terminalOpen);
  const setTerminal = useSeeker((s) => s.setTerminal);
  const path = usePathname();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const isLogin = path === "/login";

  useEffect(() => { init(); }, [init]);
  useEffect(() => {
    if (!ready) return;
    const id = setInterval(() => tick(1000), 1000);
    return () => clearInterval(id);
  }, [ready, tick]);
  useEffect(() => {
    if (!ready) return;
    if (!loggedIn && !isLogin) router.replace("/login");
    if (loggedIn && isLogin) router.replace("/");
  }, [ready, loggedIn, isLogin, router]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === "`" && !["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) { e.preventDefault(); setTerminal(!useSeeker.getState().terminalOpen); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setTerminal]);
  useEffect(() => { setDrawer(false); }, [path]);

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-void">
        <div className="flex items-center gap-3 font-mono text-sm text-mute"><LogoMark size={24} /> loading seeker…</div>
      </div>
    );
  }
  if (isLogin || !loggedIn) return <div className="bg-grid min-h-dvh">{isLogin ? children : null}<Toasts /></div>;

  return (
    <div className="bg-grid flex h-dvh overflow-hidden">
      {!booted && <BootScreen />}
      <aside className="hidden w-64 shrink-0 border-r border-line bg-ink/80 lg:block"><Sidebar /></aside>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 animate-slide-up border-r border-line bg-ink"><Sidebar onNavigate={() => setDrawer(false)} /></aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setDrawer(true)} />
        <main className={clsx("flex-1 overflow-y-auto px-4 py-6 lg:px-8")}>
          <div className="mx-auto max-w-[1400px] animate-fade-in">{children}</div>
        </main>
        {terminalOpen && <Terminal />}
      </div>
      <CommandPalette />
      <Toasts />
    </div>
  );
}
