"use client";
import { Calculator, Database, Lock, Network, Server, Workflow } from "lucide-react";
import { useState } from "react";
import { Badge, KV, Meter, PageHeader, Panel } from "@/components/ui";
import { dateTime, duration } from "@/lib/format";
import { useSeeker } from "@/store/seeker";

const SERVICES = [
  ["seeker-api", "REST API over HTTPS: agents and web panel"],
  ["analyzer", "Rolling-window rules, events, recommendations"],
  ["aggregator", "Raw 5 s samples → 1-minute rows after 7 days"],
  ["commands", "Command queue, expiry, status checks"],
  ["wol", "Wake-on-LAN magic packets (UDP broadcast)"],
] as const;

export default function ServerPage() {
  const server = useSeeker((s) => s.data?.server);
  const computers = useSeeker((s) => s.computers);
  const simNow = useSeeker((s) => s.simNow);
  if (!server) return null;
  const temp = server.cpuTemp + Math.sin(simNow / 9000) * 1.4;
  return (
    <>
      <PageHeader kicker="// always-on server" title="Raspberry Pi">
        <Badge tone="ok" dot>online · up {duration(simNow - Date.parse(server.uptimeSince))}</Badge>
      </PageHeader>

      <Panel title="Architecture" icon={<Workflow size={14} />} accent className="mb-6"><Architecture online={computers.filter((c) => c.status === "online").length} total={computers.length} /></Panel>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Hardware" icon={<Server size={14} />}>
          <KV k="Model" v={server.model} mono={false} />
          <KV k="Hostname" v={server.hostname} />
          <KV k="OS" v={server.os} mono={false} />
          <KV k="Software" v={server.version} />
          <KV k="CPU temperature" v={`${temp.toFixed(1)} °C`} />
          <div className="mt-3 space-y-2.5">
            <Meter label="CPU load" value={server.cpuLoad + Math.abs(Math.sin(simNow / 5000)) * 6} tone="ok" />
            <Meter label={`RAM ${server.ramUsedMb} / ${server.ramTotalMb} MB`} value={(server.ramUsedMb / server.ramTotalMb) * 100} tone="ok" />
            <Meter label={`${server.storage.device} · ${server.storage.usedGb} / ${server.storage.totalGb} GB`} value={(server.storage.usedGb / server.storage.totalGb) * 100} tone="ok" />
          </div>
        </Panel>

        <Panel title="Network & security" icon={<Lock size={14} />}>
          <KV k="Address" v={server.ip} />
          <KV k="Link" v={server.network} mono={false} />
          <KV k="Access" v="LAN only (VPN for outside)" mono={false} />
          <KV k="TLS" v={server.tls.enabled ? "TLS 1.3 enabled" : "off"} />
          <KV k="Certificate valid until" v={dateTime(server.tls.validUntil)} />
          <KV k="Passwords" v="Argon2id (≥ 19 MiB, t=2, p=1)" />
          <KV k="Agent keys" v="random, one per computer, stored as hash" mono={false} />
        </Panel>

        <Panel title="Services" icon={<Network size={14} />}>
          <ul className="space-y-2.5">
            {SERVICES.map(([name, what]) => (
              <li key={name} className="flex items-start gap-3">
                <span className="led led-ok mt-1.5 animate-pulse-slow" />
                <div><div className="font-mono text-sm">{name}</div><div className="text-xs text-mute">{what}</div></div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title={`SQLite database · ${server.db.sizeMb} MB`} icon={<Database size={14} />}>
          <table className="w-full text-sm">
            <thead><tr className="text-left"><th className="label pb-2 font-normal">Table</th><th className="label pb-2 font-normal">Keeps</th><th className="label pb-2 text-right font-normal">Rows</th></tr></thead>
            <tbody>
              {Object.entries(server.db.tables).map(([t, n]) => (
                <tr key={t} className="border-t border-line/60"><td className="py-2 font-mono text-[12.5px] text-bronze-2">{t}</td><td className="py-2 text-xs text-mute">{TABLE_INFO[t]}</td><td className="py-2 text-right font-mono text-xs tabular-nums">{n.toLocaleString()}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-[11px] text-mute">metrics, metrics_minute, events, recommendations and commands reference computers by computer_id; commands also reference users (the author).</p>
        </Panel>
        <StorageCalc />
      </div>
    </>
  );
}

const TABLE_INFO: Record<string, string> = {
  users: "administrator, password hash", computers: "name, MAC, profile, key hash", metrics: "5 s samples, last 7 days",
  metrics_minute: "avg / min / max per minute", events: "possible performance problems", recommendations: "text, rule trace, events", commands: "id, status, expiry, result",
};

/** The thesis storage estimate, as a small calculator. */
function StorageCalc() {
  const [pcs, setPcs] = useState(4);
  const [hours, setHours] = useState(24);
  const raw = (hours * 3600) / 5; // samples per day per PC
  const rawMb = (raw * 200 * 7) / 1e6;
  const minuteMbYear = (hours * 60 * 600 * 365) / 1e6;
  const yearPerPc = rawMb + minuteMbYear;
  return (
    <Panel title="Storage estimate" icon={<Calculator size={14} />}>
      <div className="grid grid-cols-2 gap-4">
        <label className="text-xs text-mute">Computers<input type="range" min={1} max={20} value={pcs} onChange={(e) => setPcs(+e.target.value)} className="mt-2 w-full accent-[#d39253]" /><span className="font-mono text-sm text-fg">{pcs}</span></label>
        <label className="text-xs text-mute">Hours on per day<input type="range" min={1} max={24} value={hours} onChange={(e) => setHours(+e.target.value)} className="mt-2 w-full accent-[#d39253]" /><span className="font-mono text-sm text-fg">{hours} h</span></label>
      </div>
      <div className="code mt-4 space-y-1 p-3 leading-6 text-dim">
        <div>samples/day = {hours} h × 3600 / 5 = <span className="text-fg">{raw.toLocaleString()}</span></div>
        <div>raw (7 days) = {raw.toLocaleString()} × 200 B × 7 ≈ <span className="text-fg">{rawMb.toFixed(1)} MB</span></div>
        <div>minute rows/year = {hours * 60} × 600 B × 365 ≈ <span className="text-fg">{minuteMbYear.toFixed(0)} MB</span></div>
        <div className="border-t border-line pt-1">per computer per year ≈ <span className="text-bronze-2">{yearPerPc.toFixed(0)} MB</span> · all ≈ <span className="text-bronze-2">{((yearPerPc * pcs) / 1000).toFixed(2)} GB</span></div>
      </div>
      <p className="mt-2 text-[11px] text-mute">Estimate for metric records only (thesis 4.5): indexes, events and process lists are not included. 24 h and 1 computer gives about 340 MB per year.</p>
    </Panel>
  );
}

/** Animated data-flow diagram: agents push metrics, commands return in the response, Wake-on-LAN goes out. */
function Architecture({ online, total }: { online: number; total: number }) {
  return (
    <div className="overflow-x-auto">
      <svg viewBox="0 0 900 250" className="mx-auto min-w-[640px] max-w-4xl" role="img" aria-label="Seeker architecture">
        <defs>
          <marker id="ar" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#d39253" /></marker>
          <marker id="ab" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#5ab4ff" /></marker>
        </defs>
        <style>{`.flow{stroke-dasharray:6 6;animation:dash 1.2s linear infinite}@keyframes dash{to{stroke-dashoffset:-24}}`}</style>
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(20 ${20 + i * 72})`}>
            <rect width="200" height="56" rx="10" fill="#0e131a" stroke="#2a3644" />
            <text x="16" y="24" fill="#dbe3ec" fontFamily="var(--font-jetbrains)" fontSize="13">{["KELSIER-DESKTOP", "SAZED-LAPTOP", "OFFICE-PC"][i]}</text>
            <text x="16" y="42" fill="#6b7787" fontSize="11">agent · psutil · NVML · LHM</text>
          </g>
        ))}
        <rect x="350" y="60" width="220" height="130" rx="14" fill="#131a23" stroke="#d39253" strokeWidth="1.5" />
        <text x="460" y="92" textAnchor="middle" fill="#f0b47a" fontFamily="var(--font-jetbrains)" fontSize="14" letterSpacing="2">RASPBERRY PI</text>
        <text x="460" y="116" textAnchor="middle" fill="#9aa6b4" fontSize="12">REST API · SQLite</text>
        <text x="460" y="136" textAnchor="middle" fill="#9aa6b4" fontSize="12">analyzer · command queue</text>
        <text x="460" y="166" textAnchor="middle" fill="#6b7787" fontSize="11">{online}/{total} agents online</text>
        <rect x="680" y="60" width="200" height="60" rx="10" fill="#0e131a" stroke="#2a3644" />
        <text x="780" y="86" textAnchor="middle" fill="#dbe3ec" fontSize="13">Web panel</text>
        <text x="780" y="104" textAnchor="middle" fill="#6b7787" fontSize="11">browser on PC or phone</text>
        <rect x="680" y="150" width="200" height="60" rx="10" fill="#0e131a" stroke="#2a3644" strokeDasharray="4 4" />
        <text x="780" y="176" textAnchor="middle" fill="#dbe3ec" fontSize="13">MEDIA-SERVER (off)</text>
        <text x="780" y="194" textAnchor="middle" fill="#6b7787" fontSize="11">network adapter · WoL</text>
        {[0, 1, 2].map((i) => <path key={i} className="flow" d={`M220 ${48 + i * 72} C290 ${48 + i * 72} 290 125 348 125`} stroke="#d39253" strokeWidth="1.5" fill="none" markerEnd="url(#ar)" />)}
        <text x="232" y="16" fill="#d39253" fontSize="11">HTTPS · JSON · every 5 s</text>
        <path className="flow" d="M680 90 L572 100" stroke="#5ab4ff" strokeWidth="1.5" fill="none" markerEnd="url(#ab)" />
        <text x="590" y="78" fill="#5ab4ff" fontSize="11">REST API</text>
        <path className="flow" d="M572 160 L678 180" stroke="#ff5f6d" strokeWidth="1.5" fill="none" strokeDasharray="4 6" />
        <text x="586" y="200" fill="#ff5f6d" fontSize="11">magic packet</text>
        <text x="232" y="240" fill="#6b7787" fontSize="11">commands return in the response → no open port on the computers</text>
      </svg>
    </div>
  );
}
