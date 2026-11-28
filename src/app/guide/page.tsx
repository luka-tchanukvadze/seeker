"use client";
import clsx from "clsx";
import { Check, Copy, Info } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Badge, PageHeader } from "@/components/ui";
import { useSeeker } from "@/store/seeker";

interface Step { id: string; title: string; time: string; body: ReactNode }

function Code({ children, lang = "bash" }: { children: string; lang?: string }) {
  const toast = useSeeker((s) => s.toast);
  return (
    <div className="code group relative my-3">
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5"><span className="font-mono text-[10.5px] text-mute">{lang}</span>
        <button onClick={() => navigator.clipboard?.writeText(children).then(() => toast({ kind: "ok", title: "Copied" }), () => undefined)} className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-mute hover:bg-white/5 hover:text-fg"><Copy size={12} />copy</button>
      </div>
      <pre className="overflow-x-auto p-3 leading-6 text-dim"><code>{children}</code></pre>
    </div>
  );
}

const Note = ({ children }: { children: ReactNode }) => <div className="my-3 flex gap-2 rounded-lg border border-info/25 bg-info/[0.06] p-3 text-xs text-dim"><Info size={14} className="mt-0.5 shrink-0 text-info" /><div>{children}</div></div>;

const STEPS: Step[] = [
  { id: "need", title: "What you need", time: "-", body: (
    <ul className="list-disc space-y-1 pl-5 text-sm text-dim">
      <li>A Raspberry Pi 5 (4 GB or more), power supply (5 V / 5 A USB-C), microSD card or SSD.</li>
      <li>An Ethernet cable to your router (recommended for a server that is always on).</li>
      <li>The computers you want to monitor, on the same home network. Wake-on-LAN needs a wired connection.</li>
    </ul>) },
  { id: "pi", title: "Prepare the Raspberry Pi", time: "15 min", body: (<>
    <p className="text-sm text-dim">Flash Raspberry Pi OS (64-bit) with Raspberry Pi Imager. In the Imager settings, set the hostname <code className="font-mono text-bronze-2">seeker-pi</code>, create a user and enable SSH. Then give the Pi a fixed address in your router (DHCP reservation).</p>
    <Code>{`ssh admin@seeker-pi.local\nsudo apt update && sudo apt full-upgrade -y\nsudo apt install -y python3-venv git sqlite3`}</Code></>) },
  { id: "server", title: "Install the Seeker server", time: "10 min", body: (<>
    <Note>This step shows the planned installation of the Python server described in the thesis. The public demo you are using runs entirely in the browser with simulated data.</Note>
    <Code>{`git clone https://github.com/<your-account>/seeker.git\ncd seeker/server\npython3 -m venv .venv && source .venv/bin/activate\npip install -r requirements.txt\nsudo cp seeker-server.service /etc/systemd/system/\nsudo systemctl enable --now seeker-server`}</Code></>) },
  { id: "https", title: "Turn on HTTPS", time: "5 min", body: (<>
    <p className="text-sm text-dim">Agents and the web panel talk to the server over HTTPS (TLS), so passwords and agent keys never travel in plain text. Create a certificate for <code className="font-mono text-bronze-2">seeker.local</code> with a small local certificate authority and trust it on your devices.</p>
    <Code>{`# example with mkcert (local certificate authority)\nmkcert -install\nmkcert seeker.local seeker-pi.local 192.168.1.10`}</Code></>) },
  { id: "admin", title: "Create the administrator", time: "1 min", body: (<>
    <p className="text-sm text-dim">The first version has one administrator. The password is stored only as an Argon2id hash (at least 19 MiB memory, 2 iterations, parallelism 1).</p>
    <Code>{`seeker-server create-admin --username vin`}</Code></>) },
  { id: "add", title: "Add a computer and copy its key", time: "1 min", body: (
    <p className="text-sm text-dim">Open <b className="text-fg">Settings → Computers → Add computer</b>, enter the name and MAC address, and copy the agent key. The key is shown once and works only for that computer.</p>) },
  { id: "agent", title: "Install the agent", time: "5 min", body: (<>
    <p className="text-sm text-dim"><b className="text-fg">Windows:</b> install the agent as a service and paste the key. For temperatures, also install LibreHardwareMonitor (psutil cannot read temperatures on Windows). If disk latency stays empty, enable the disk counters:</p>
    <Code lang="powershell">{`diskperf -y`}</Code>
    <p className="text-sm text-dim"><b className="text-fg">Linux:</b> install the agent with pip and run it as a systemd service.</p>
    <Code>{`seeker-agent configure --server https://seeker.local --key sk_...\nsudo systemctl enable --now seeker-agent`}</Code>
    <Note>The agent always starts the connection and receives commands in the server&apos;s response, so no port has to be opened on the computer.</Note></>) },
  { id: "wol", title: "Enable Wake-on-LAN", time: "10 min", body: (<>
    <ol className="list-decimal space-y-1.5 pl-5 text-sm text-dim">
      <li>In the BIOS/UEFI, enable <i>Wake on LAN</i> (sometimes called <i>Power on by PCI-E</i>).</li>
      <li>Windows, Device Manager → network adapter → Power Management: allow this device to wake the computer, and only with a magic packet.</li>
      <li>Windows officially supports wake from sleep (S3) and hibernation (S4). Fast startup and full shutdown (S5) work only if your BIOS allows it; turn fast startup off if wake from shutdown fails.</li>
    </ol>
    <p className="mt-3 text-sm text-dim">Linux: check and enable magic-packet wake on the wired adapter.</p>
    <Code>{`sudo ethtool eth0 | grep Wake-on\nsudo ethtool -s eth0 wol g`}</Code>
    <Note>Wi-Fi laptops usually cannot be woken this way. Seeker shows Wake-on-LAN as &quot;not available&quot; for them.</Note></>) },
  { id: "check", title: "Check that everything works", time: "5 min", body: (
    <ul className="list-disc space-y-1 pl-5 text-sm text-dim">
      <li>Overview: the computer appears as <i>online</i> within a few seconds.</li>
      <li>Put the computer to sleep and press <b className="text-fg">Wake</b> on the Control page. If the agent does not reconnect within 5 minutes, the status is &quot;could not be confirmed&quot;.</li>
      <li>Run the scenarios in the <b className="text-fg">Lab</b> to see how events and recommendations are created.</li>
    </ul>) },
  { id: "vpn", title: "Optional: access from outside", time: "15 min", body: (
    <p className="text-sm text-dim">Seeker is meant for the home network only. To use it from outside, connect through a VPN (for example WireGuard on your router) instead of opening the server to the internet.</p>) },
];

export default function GuidePage() {
  const [done, setDone] = useState<string[]>([]);
  const [active, setActive] = useState(STEPS[0].id);
  useEffect(() => { try { setDone(JSON.parse(localStorage.getItem("seeker.guide") ?? "[]")); } catch { /* ignore */ } }, []);
  const toggle = (id: string) => {
    const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id];
    setDone(next);
    try { localStorage.setItem("seeker.guide", JSON.stringify(next)); } catch { /* storage blocked */ }
  };
  const pct = Math.round((done.length / STEPS.length) * 100);

  return (
    <>
      <PageHeader kicker="// installation" title="Setup guide"><Badge tone={pct === 100 ? "ok" : "bronze"}>{done.length}/{STEPS.length} done</Badge></PageHeader>
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <nav className="panel h-fit p-3 lg:sticky lg:top-20">
          <div className="mb-3 h-1 overflow-hidden rounded-full bg-white/5"><div className="h-full bg-bronze transition-all" style={{ width: `${pct}%` }} /></div>
          <ol className="space-y-0.5">
            {STEPS.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} onClick={() => setActive(s.id)} className={clsx("flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm", active === s.id ? "bg-bronze/10 text-bronze-2" : "text-dim hover:text-fg")}>
                  <span className={clsx("flex h-5 w-5 shrink-0 items-center justify-center rounded-md border font-mono text-[10px]", done.includes(s.id) ? "border-ok/50 bg-ok/15 text-ok" : "border-line-2 text-mute")}>{done.includes(s.id) ? <Check size={11} /> : i + 1}</span>
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="space-y-4">
          {STEPS.map((s, i) => (
            <section key={s.id} id={s.id} className={clsx("panel scroll-mt-20 p-5", done.includes(s.id) && "border-ok/25")}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3"><span className="font-mono text-sm text-bronze">{String(i + 1).padStart(2, "0")}</span><h2 className="font-semibold">{s.title}</h2></div>
                <div className="flex items-center gap-2"><span className="font-mono text-[11px] text-mute">{s.time}</span>
                  <button onClick={() => toggle(s.id)} className={clsx("flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs", done.includes(s.id) ? "border-ok/40 bg-ok/10 text-ok" : "border-line-2 text-dim hover:border-bronze/50")}><Check size={12} />{done.includes(s.id) ? "Done" : "Mark done"}</button>
                </div>
              </div>
              <div className="mt-3">{s.body}</div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
