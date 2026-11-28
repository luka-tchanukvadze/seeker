"use client";
import { Copy, Cpu, KeyRound, RotateCcw, SlidersHorizontal, Trash2, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { StatusPill } from "@/components/domain";
import { Badge, Button, Modal, PageHeader, Panel } from "@/components/ui";
import { PROFILE_LABEL } from "@/lib/format";
import type { Computer, Profile, Settings } from "@/lib/types";
import { useSeeker } from "@/store/seeker";

function NumField({ label, value, onChange, unit, min, max, hint }: { label: string; value: number; onChange: (v: number) => void; unit: string; min: number; max: number; hint?: string }) {
  const bad = value < min || value > max || Number.isNaN(value);
  return (
    <label className="block">
      <span className="text-xs text-dim">{label}</span>
      <div className="mt-1 flex items-center rounded-lg border border-line bg-ink focus-within:border-bronze/60">
        <input type="number" value={Number.isNaN(value) ? "" : value} min={min} max={max} onChange={(e) => onChange(parseFloat(e.target.value))} className="h-9 w-full bg-transparent px-3 font-mono text-sm outline-none" aria-invalid={bad} />
        <span className="pr-3 font-mono text-xs text-mute">{unit}</span>
      </div>
      <span className={bad ? "text-[11px] text-crit" : "text-[11px] text-mute"}>{bad ? `Allowed: ${min}-${max}` : hint}</span>
    </label>
  );
}

export default function SettingsPage() {
  const saved = useSeeker((s) => s.settings);
  const update = useSeeker((s) => s.updateSettings);
  const reset = useSeeker((s) => s.reset);
  const [draft, setDraft] = useState<Settings | null>(saved);
  useEffect(() => setDraft(saved), [saved]);
  if (!draft || !saved) return null;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setDraft({ ...draft, [k]: v });
  const th = draft.thresholds, w = draft.window, cm = draft.commands;
  const invalid = [th.cpuIdleMin, th.ramAvailMin].some((x) => !(x >= 1 && x <= 50)) || !(th.diskLatencyMax >= 5 && th.diskLatencyMax <= 200) || !(w.minMatches >= 1 && w.minMatches <= w.samples) || !(cm.expirySeconds >= 30 && cm.expirySeconds <= 600);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  return (
    <>
      <PageHeader kicker="// configuration" title="Settings">
        {dirty && <Badge tone="warn">unsaved changes</Badge>}
        <Button onClick={() => setDraft(saved)} disabled={!dirty}>Discard</Button>
        <Button variant="primary" onClick={() => update(draft)} disabled={!dirty || invalid}>Save</Button>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Analysis thresholds" icon={<SlidersHorizontal size={14} />}>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumField label="CPU idle time below" unit="%" value={th.cpuIdleMin} min={1} max={50} onChange={(v) => set("thresholds", { ...th, cpuIdleMin: v })} hint="Microsoft: under 10% is critical" />
            <NumField label="Available RAM below" unit="%" value={th.ramAvailMin} min={1} max={50} onChange={(v) => set("thresholds", { ...th, ramAvailMin: v })} hint="Microsoft: under 10% is a warning" />
            <NumField label="Disk read/write latency above" unit="ms" value={th.diskLatencyMax} min={5} max={200} onChange={(v) => set("thresholds", { ...th, diskLatencyMax: v })} hint="Microsoft: over 25 ms warning, 50 ms critical" />
            <NumField label="GPU temperature above" unit="°C" value={th.gpuTempMax} min={60} max={105} onChange={(v) => set("thresholds", { ...th, gpuTempMax: v })} hint="Start value; to be set in testing" />
            <NumField label="GPU clock drop of at least" unit="%" value={th.gpuClockDropPct} min={5} max={60} onChange={(v) => set("thresholds", { ...th, gpuClockDropPct: v })} hint="Compared with the highest clock seen" />
          </div>
          <p className="mt-4 text-[11px] text-mute">Start values come from Microsoft&apos;s Windows performance guide, which targets servers; check them on home computers.</p>
        </Panel>

        <Panel title="Rolling window & commands" icon={<SlidersHorizontal size={14} />}>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumField label="Samples in the window" unit="× 5 s" value={w.samples} min={6} max={60} onChange={(v) => set("window", { ...w, samples: v })} hint="12 samples = 1 minute" />
            <NumField label="Matches needed to start" unit="samples" value={w.minMatches} min={1} max={w.samples} onChange={(v) => set("window", { ...w, minMatches: v })} hint="10 of 12" />
            <NumField label="Missing samples allowed" unit="samples" value={w.maxMissing} min={0} max={6} onChange={(v) => set("window", { ...w, maxMissing: v })} hint="more = window not evaluated" />
            <NumField label="Command expiry" unit="s" value={cm.expirySeconds} min={30} max={600} onChange={(v) => set("commands", { ...cm, expirySeconds: v })} hint="Old commands never run late" />
            <NumField label="Restart confirmation" unit="s" value={cm.restartConfirmSeconds} min={60} max={1800} onChange={(v) => set("commands", { ...cm, restartConfirmSeconds: v })} hint="Wait for a new boot time" />
            <NumField label="Shutdown / wake wait" unit="s" value={cm.shutdownWaitSeconds} min={60} max={1800} onChange={(v) => set("commands", { ...cm, shutdownWaitSeconds: v, wakeWaitSeconds: v })} hint="Then 'probably done' / 'not confirmed'" />
          </div>
        </Panel>
      </div>

      <ComputersSection />

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <AccountSection />
        <Panel title="Demo data" icon={<RotateCcw size={14} />}>
          <p className="text-sm text-dim">Reset all computers, events, recommendations, commands and settings to the original demo data.</p>
          <Button className="mt-4" variant="danger" onClick={reset}><RotateCcw size={14} />Reset demo</Button>
        </Panel>
      </div>
    </>
  );
}

function ComputersSection() {
  const computers = useSeeker((s) => s.computers);
  const add = useSeeker((s) => s.addComputer);
  const remove = useSeeker((s) => s.removeComputer);
  const simNow = useSeeker((s) => s.simNow);
  const toast = useSeeker((s) => s.toast);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", owner: "", os: "Windows 11", mac: "", profile: "office" as Profile });
  const [token, setToken] = useState<string | null>(null);
  const macOk = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i.test(form.mac);
  const nameOk = /^[A-Za-z0-9-]{2,20}$/.test(form.name) && !computers.some((c) => c.name.toLowerCase() === form.name.toLowerCase());

  const submit = () => {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const t = "sk_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const c: Computer = {
      id: form.name.toLowerCase(), name: form.name.toUpperCase(), owner: form.owner || "Home", os: form.os, profile: form.profile,
      ip: "192.168.1." + (60 + computers.length), mac: form.mac.toUpperCase(), cpu: { model: "unknown until the agent connects", cores: 0, threads: 0 }, ramGb: 16,
      disk: { model: "unknown", type: "NVMe SSD", sizeGb: 512 }, gpu: null, wol: { supported: false, states: [], note: "Not checked yet: enable Wake-on-LAN in the BIOS and test it." },
      status: "no-connection", lastSeen: new Date(simNow).toISOString(), bootTime: new Date(simNow).toISOString(), agentVersion: "-", tokenHint: "…" + t.slice(-4),
      unavailable: ["gpuUtil", "gpuTemp", "gpuClock", "gpuMem"],
    };
    add(c);
    setToken(t);
  };

  return (
    <Panel title="Computers" icon={<Cpu size={14} />} className="mt-6" bodyClass="py-1" actions={<Button size="sm" variant="outline" onClick={() => { setOpen(true); setToken(null); setForm({ name: "", owner: "", os: "Windows 11", mac: "", profile: "office" }); }}>+ Add computer</Button>}>
      <div id="computers" />
      {computers.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center gap-3 border-b border-line/60 py-3 last:border-0">
          <div className="min-w-40 flex-1"><div className="font-mono text-sm">{c.name}</div><div className="text-xs text-mute">{c.mac} · key {c.tokenHint}</div></div>
          <StatusPill status={c.status} />
          <Badge tone="mute">{PROFILE_LABEL[c.profile]}</Badge>
          <button onClick={() => { remove(c.id); toast({ kind: "info", title: `${c.name} removed`, body: "Its agent key no longer works." }); }} className="rounded-md p-1.5 text-mute hover:bg-crit/10 hover:text-crit" aria-label={`Remove ${c.name}`}><Trash2 size={14} /></button>
        </div>
      ))}
      <Modal open={open} onClose={() => setOpen(false)} title={token ? "Agent key created" : "Add computer"}
        footer={token ? <Button variant="primary" onClick={() => setOpen(false)}>Done</Button> : <><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" disabled={!macOk || !nameOk} onClick={submit}>Create agent key</Button></>}>
        {token ? (
          <div className="space-y-3 text-sm">
            <p className="text-dim">Copy this key into the agent configuration on <span className="font-mono text-fg">{form.name.toUpperCase()}</span>. It is shown <b className="text-fg">only once</b>: the server stores only its hash.</p>
            <div className="code flex items-center gap-2 break-all p-3 text-bronze-2">{token}<button onClick={() => navigator.clipboard?.writeText(token).then(() => toast({ kind: "ok", title: "Key copied" }), () => undefined)} className="ml-auto shrink-0 rounded p-1 text-mute hover:text-fg" aria-label="Copy key"><Copy size={14} /></button></div>
            <p className="text-xs text-mute">The key works only for this computer. Until the agent connects, the status is &quot;no connection&quot;.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {([["name", "Computer name", "GAMING-PC"], ["owner", "Owner", "Kelsier"], ["mac", "MAC address (for Wake-on-LAN)", "AA:BB:CC:DD:EE:FF"]] as const).map(([k, label, ph]) => (
              <label key={k} className={k === "mac" ? "sm:col-span-2" : ""}>
                <span className="text-xs text-dim">{label}</span>
                <input value={form[k]} placeholder={ph} onChange={(e) => setForm({ ...form, [k]: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-line bg-ink px-3 font-mono text-sm outline-none focus:border-bronze/60" />
                {k === "mac" && form.mac && !macOk && <span className="text-[11px] text-crit">Format: AA:BB:CC:DD:EE:FF</span>}
                {k === "name" && form.name && !nameOk && <span className="text-[11px] text-crit">2-20 letters, digits or dashes; must be unique</span>}
              </label>
            ))}
            <label><span className="text-xs text-dim">Operating system</span>
              <select value={form.os} onChange={(e) => setForm({ ...form, os: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-line bg-ink px-2 text-sm outline-none">{["Windows 11", "Windows 10", "Ubuntu 24.04 LTS", "Debian 12"].map((o) => <option key={o}>{o}</option>)}</select></label>
            <label><span className="text-xs text-dim">Usage profile</span>
              <select value={form.profile} onChange={(e) => setForm({ ...form, profile: e.target.value as Profile })} className="mt-1 h-9 w-full rounded-lg border border-line bg-ink px-2 text-sm outline-none">{(Object.keys(PROFILE_LABEL) as Profile[]).map((p) => <option key={p} value={p}>{PROFILE_LABEL[p]}</option>)}</select></label>
          </div>
        )}
      </Modal>
    </Panel>
  );
}

function AccountSection() {
  const user = useSeeker((s) => s.data?.user);
  const toast = useSeeker((s) => s.toast);
  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  const ok = pw.current.length > 0 && pw.next.length >= 12 && pw.next === pw.again;
  return (
    <Panel title="Account" icon={<UserRound size={14} />}>
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-bronze-2 to-bronze-deep font-mono font-bold text-void">{user?.displayName[0]}</span>
        <div><div>{user?.displayName}</div><div className="font-mono text-xs text-mute">{user?.email}</div><div className="font-mono text-xs text-mute">@{user?.username} · administrator (single admin in v1)</div></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {(["current", "next", "again"] as const).map((k) => (
          <label key={k}><span className="text-xs text-dim">{k === "current" ? "Current password" : k === "next" ? "New password" : "Repeat new"}</span>
            <input type="password" autoComplete={k === "current" ? "current-password" : "new-password"} value={pw[k]} onChange={(e) => setPw({ ...pw, [k]: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-line bg-ink px-3 text-sm outline-none focus:border-bronze/60" /></label>
        ))}
      </div>
      <div className="mt-2 text-[11px] text-mute">{pw.next && pw.next.length < 12 ? "Use at least 12 characters." : pw.again && pw.next !== pw.again ? "Passwords do not match." : "Stored only as an Argon2id hash."}</div>
      <Button className="mt-3" variant="outline" disabled={!ok} onClick={() => { setPw({ current: "", next: "", again: "" }); toast({ kind: "ok", title: "Password changed", body: "Demo: nothing is sent anywhere." }); }}><KeyRound size={14} />Change password</Button>
    </Panel>
  );
}
