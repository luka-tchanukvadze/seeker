"use client";
import clsx from "clsx";
import { AlertTriangle, CheckCircle2, Info, OctagonAlert, X } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { useSeeker, type Toast } from "@/store/seeker";

const ICON = { ok: CheckCircle2, warn: AlertTriangle, crit: OctagonAlert, info: Info };
const COLOR = { ok: "text-ok border-ok/30", warn: "text-warn border-warn/30", crit: "text-crit border-crit/30", info: "text-info border-info/30" };

function Item({ t }: { t: Toast }) {
  const dismiss = useSeeker((s) => s.dismissToast);
  useEffect(() => { const id = setTimeout(() => dismiss(t.id), 6000); return () => clearTimeout(id); }, [t.id, dismiss]);
  const Icon = ICON[t.kind];
  const body = (
    <div className={clsx("panel flex w-80 animate-slide-up items-start gap-3 !rounded-xl border-l-2 px-3.5 py-3", COLOR[t.kind])}>
      <Icon size={17} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-sm text-fg">{t.title}</div>
        {t.body && <div className="mt-0.5 text-xs text-dim">{t.body}</div>}
      </div>
      <button onClick={(e) => { e.preventDefault(); dismiss(t.id); }} className="text-mute hover:text-fg" aria-label="Dismiss"><X size={14} /></button>
    </div>
  );
  return t.href ? <Link href={t.href} onClick={() => dismiss(t.id)}>{body}</Link> : body;
}

export function Toasts() {
  const toasts = useSeeker((s) => s.toasts);
  return <div className="pointer-events-none fixed right-4 top-16 z-[60] flex flex-col gap-2 [&>*]:pointer-events-auto">{toasts.map((t) => <Item key={t.id} t={t} />)}</div>;
}
