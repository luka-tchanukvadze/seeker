"use client";
// Small UI kit used across all pages: panels, badges, LEDs, buttons, dialogs, gauges, sparklines.
import clsx from "clsx";
import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";

export function Panel({ title, icon, actions, children, className, bodyClass, accent }: {
  title?: ReactNode; icon?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string; accent?: boolean;
}) {
  return (
    <section className={clsx("panel", accent && "brackets", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            {icon && <span className="text-bronze">{icon}</span>}
            <h2 className="label !text-dim truncate">{title}</h2>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={clsx("p-4", bodyClass)}>{children}</div>
    </section>
  );
}

const TONES = {
  ok: "text-ok bg-ok/10 border-ok/25",
  warn: "text-warn bg-warn/10 border-warn/25",
  crit: "text-crit bg-crit/10 border-crit/25",
  info: "text-info bg-info/10 border-info/25",
  bronze: "text-bronze-2 bg-bronze/10 border-bronze/30",
  mute: "text-dim bg-white/[0.03] border-line-2",
  violet: "text-violet bg-violet/10 border-violet/25",
} as const;
export type Tone = keyof typeof TONES;

export function Badge({ tone = "mute", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={clsx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 font-mono text-[11px] leading-5", TONES[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Button({ children, onClick, variant = "ghost", size = "md", disabled, title, className, type = "button" }: {
  children: ReactNode; onClick?: () => void; variant?: "primary" | "ghost" | "danger" | "outline"; size?: "sm" | "md";
  disabled?: boolean; title?: string; className?: string; type?: "button" | "submit";
}) {
  return (
    <button
      type={type} onClick={onClick} disabled={disabled} title={title}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-lg border font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bronze disabled:cursor-not-allowed disabled:opacity-40",
        size === "sm" ? "h-8 px-3 text-xs" : "h-9 px-3.5 text-sm",
        variant === "primary" && "border-bronze/60 bg-bronze text-void hover:bg-bronze-2",
        variant === "ghost" && "border-transparent text-dim hover:bg-white/5 hover:text-fg",
        variant === "outline" && "border-line-2 bg-panel-2 text-fg hover:border-bronze/50 hover:text-bronze-2",
        variant === "danger" && "border-crit/40 bg-crit/10 text-crit hover:bg-crit/20",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Led({ tone }: { tone: "ok" | "warn" | "crit" | "off" }) {
  return <span className={clsx("led", `led-${tone}`, tone !== "off" && "animate-pulse-slow")} />;
}

export function Stat({ label, value, sub, tone, icon }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone; icon?: ReactNode }) {
  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between"><span className="label">{label}</span>{icon && <span className="text-mute">{icon}</span>}</div>
      <div className={clsx("mt-2 font-mono text-2xl font-semibold tabular-nums", tone ? TONE_TEXT[tone] : "text-fg")}>{value}</div>
      {sub && <div className="mt-1 text-xs text-mute">{sub}</div>}
    </div>
  );
}
export const TONE_TEXT: Record<Tone, string> = { ok: "text-ok", warn: "text-warn", crit: "text-crit", info: "text-info", bronze: "text-bronze-2", mute: "text-dim", violet: "text-violet" };
export const TONE_BG: Record<Tone, string> = { ok: "bg-ok", warn: "bg-warn", crit: "bg-crit", info: "bg-info", bronze: "bg-bronze", mute: "bg-mute", violet: "bg-violet" };

/** Horizontal meter with label and value. */
export function Meter({ label, value, max = 100, unit = "%", tone = "ok", unavailable, hint }: {
  label: string; value: number | null; max?: number; unit?: string; tone?: Tone; unavailable?: boolean; hint?: string;
}) {
  const pct = value === null ? 0 : Math.min(100, (value / max) * 100);
  return (
    <div title={hint}>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-xs text-dim">{label}</span>
        <span className={clsx("font-mono text-xs tabular-nums", unavailable ? "text-mute" : TONE_TEXT[tone])}>
          {unavailable || value === null ? "unavailable" : `${value.toFixed(value < 10 && unit !== "MHz" ? 1 : 0)}${unit}`}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        {!unavailable && <div className={clsx("h-full rounded-full transition-all duration-500", TONE_BG[tone])} style={{ width: `${pct}%` }} />}
      </div>
    </div>
  );
}

/** Circular gauge. */
export function Ring({ value, label, unit = "%", tone = "ok", size = 92, unavailable }: { value: number | null; label: string; unit?: string; tone?: Tone; size?: number; unavailable?: boolean }) {
  const r = (size - 12) / 2, c = 2 * Math.PI * r;
  const pct = value === null || unavailable ? 0 : Math.min(100, Math.max(0, value)) / 100;
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="absolute inset-0 -rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(255 255 255 / 0.06)" strokeWidth="6" />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round"
            className={clsx(TONE_TEXT[tone], "transition-all duration-700")} strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className={clsx("font-mono font-semibold tabular-nums", unavailable || value === null ? "text-xs text-mute" : clsx("text-lg", TONE_TEXT[tone]))}>
            {unavailable || value === null ? "n/a" : `${Math.round(value)}${unit}`}
          </span>
        </div>
      </div>
      <span className="label">{label}</span>
    </div>
  );
}

/** Tiny line chart for cards. */
export function Sparkline({ values, tone = "bronze", height = 34, max }: { values: (number | null)[]; tone?: Tone; height?: number; max?: number }) {
  const pts = values.map((v, i) => [i, v] as const).filter(([, v]) => v !== null) as [number, number][];
  if (pts.length < 2) return <div style={{ height }} className="flex items-center text-[10px] text-mute font-mono">waiting for samples…</div>;
  const w = 200, n = values.length - 1 || 1;
  const hi = max ?? Math.max(...pts.map(([, v]) => v), 1);
  const path = pts.map(([i, v], k) => `${k ? "L" : "M"}${(i / n) * w},${height - (v / hi) * (height - 4) - 2}`).join(" ");
  const area = `${path} L${(pts[pts.length - 1][0] / n) * w},${height} L${(pts[0][0] / n) * w},${height} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className={clsx("w-full", TONE_TEXT[tone])} style={{ height }}>
      <path d={area} fill="currentColor" opacity="0.12" />
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Tabs<T extends string>({ value, onChange, options, size = "md" }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; size?: "sm" | "md" }) {
  return (
    <div className="inline-flex rounded-lg border border-line bg-ink p-0.5" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={clsx("rounded-md font-mono transition-colors", size === "sm" ? "px-2 py-1 text-[11px]" : "px-3 py-1.5 text-xs",
            value === o.value ? "bg-panel-3 text-bronze-2 shadow-[inset_0_0_0_1px_rgb(211_146_83/0.35)]" : "text-mute hover:text-fg")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className={clsx("panel brackets relative w-full animate-slide-up !rounded-b-none sm:!rounded-b-[14px]", wide ? "max-w-3xl" : "max-w-lg")}>
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h3 className="font-semibold">{title}</h3>
          <button onClick={onClose} className="rounded-md p-1 text-mute hover:bg-white/5 hover:text-fg" aria-label="Close"><X size={16} /></button>
        </header>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

export function Empty({ icon, title, body }: { icon?: ReactNode; title: string; body?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
      {icon && <div className="text-mute">{icon}</div>}
      <div className="text-sm text-dim">{title}</div>
      {body && <div className="max-w-sm text-xs text-mute">{body}</div>}
    </div>
  );
}

export function KV({ k, v, mono = true }: { k: ReactNode; v: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line/60 py-1.5 last:border-0">
      <span className="text-xs text-mute">{k}</span>
      <span className={clsx("text-right text-sm text-fg", mono && "font-mono text-[12.5px]")}>{v}</span>
    </div>
  );
}

export function PageHeader({ title, kicker, children }: { title: string; kicker?: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {kicker && <div className="label !text-bronze">{kicker}</div>}
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
