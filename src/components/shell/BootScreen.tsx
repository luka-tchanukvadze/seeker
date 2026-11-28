"use client";
import { useEffect, useState } from "react";
import { useSeeker } from "@/store/seeker";
import { LogoMark } from "./Logo";

/** Short start-up sequence shown once per browser session. Any key or click skips it. */
export function BootScreen() {
  const setBooted = useSeeker((s) => s.setBooted);
  const computers = useSeeker((s) => s.computers);
  const server = useSeeker((s) => s.data?.server);
  const online = computers.filter((c) => c.status === "online").length;
  const lines = [
    `[ ok ] seeker-server 0.9.0 on ${server?.hostname ?? "seeker-pi"} (${server?.model ?? "Raspberry Pi 5"})`,
    `[ ok ] SQLite database opened · ${server?.db.sizeMb ?? 0} MB · raw samples kept ${server?.db.rawDays ?? 7} days`,
    "[ ok ] TLS 1.3 certificate loaded · LAN only",
    `[ ok ] ${online}/${computers.length} agents connected · rolling window 12 × 5 s`,
    "[ ok ] analyzer ready: CPU · RAM · DISK · GPU rules",
    "burning bronze… seeker online",
  ];
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (shown >= lines.length) { const t = setTimeout(setBooted, 450); return () => clearTimeout(t); }
    const t = setTimeout(() => setShown((n) => n + 1), shown === 0 ? 250 : 230);
    return () => clearTimeout(t);
  }, [shown, lines.length, setBooted]);
  useEffect(() => {
    const skip = () => setBooted();
    window.addEventListener("keydown", skip);
    return () => window.removeEventListener("keydown", skip);
  }, [setBooted]);

  return (
    <div onClick={setBooted} className="bg-grid fixed inset-0 z-[100] flex cursor-pointer items-center justify-center bg-void p-6">
      <div className="w-full max-w-xl">
        <div className="mb-6 flex items-center gap-3">
          <LogoMark size={40} />
          <div>
            <div className="glow-bronze font-mono text-2xl font-semibold tracking-[0.3em] text-bronze-2">SEEKER</div>
            <div className="font-mono text-[11px] tracking-[0.2em] text-mute">COMPUTER MONITORING & CONTROL</div>
          </div>
        </div>
        <div className="code min-h-48 p-4 leading-7">
          {lines.slice(0, shown).map((l, i) => (
            <div key={i} className={i === lines.length - 1 ? "text-bronze-2" : "text-dim"}>
              {l.startsWith("[ ok ]") ? <><span className="text-ok">[ ok ]</span>{l.slice(6)}</> : l}
            </div>
          ))}
          <span className="animate-blink text-bronze">▍</span>
        </div>
        <div className="mt-3 text-center font-mono text-[11px] text-mute">press any key to skip</div>
      </div>
    </div>
  );
}
