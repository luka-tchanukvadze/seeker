"use client";
// Global state and the live simulation. Every 5 simulated seconds each online computer produces a
// sample; the engine rules run on a rolling window; events, recommendations and command statuses
// change exactly as described in the thesis model. Simulated time can run at 1x, 10x or 60x.
import { create } from "zustand";
import type {
  Command, CommandType, Computer, ComputerStatus, DemoData, MetricKey, PerfEvent, ProcessInfo,
  Recommendation, RuleId, Settings,
} from "@/lib/types";
import { loadDemoData } from "@/lib/data";
import {
  applyReport, deliver, evaluateRule, evaluateWindow, lastKnown, makeSample, RULE_INFO, RULES,
  sameProcess, selectRamRecommendation, windowCleared, type Override, type OverrideKind, type Sample,
} from "@/lib/engine";

const SAMPLE_MS = 5000;
const KEEP_SAMPLES = 72; // 6 minutes of live data
const PROTECTED = ["MsMpEng.exe", "svchost.exe", "dwm.exe", "csrss.exe", "System"];

export interface LogLine { id: number; t: number; level: "info" | "ok" | "warn" | "crit" | "cmd"; src: string; msg: string }
export interface Toast { id: number; kind: "ok" | "warn" | "crit" | "info"; title: string; body?: string; href?: string }

interface Transition { kind: "rebooting" | "booting" | "shutting-down"; until: number; cmdId?: string; succeeds: boolean }

export interface LiveComputer {
  status: ComputerStatus;
  bootTime: string;
  samples: Sample[];
  nextSampleAt: number;
  lastSampleAt: number;
  override: Override | null;
  results: Record<RuleId, (boolean | null)[]>;
  active: Partial<Record<RuleId, string>>;
  base: Partial<Record<MetricKey, number | null>>;
  procs: { topCpu: ProcessInfo[]; topRam: ProcessInfo[] };
  transition: Transition | null;
  gpuMaxClock: number | null;
}

interface State {
  ready: boolean;
  data: DemoData | null;
  computers: Computer[];
  live: Record<string, LiveComputer>;
  events: PerfEvent[];
  recommendations: Recommendation[];
  commands: Command[];
  settings: Settings | null;
  simNow: number;
  speed: 0 | 1 | 10 | 60;
  logs: LogLine[];
  toasts: Toast[];
  loggedIn: boolean;
  terminalOpen: boolean;
  paletteOpen: boolean;
  booted: boolean;

  init: () => void;
  tick: (realMs: number) => void;
  setSpeed: (s: State["speed"]) => void;
  issueCommand: (computerId: string, type: CommandType, params?: Command["params"]) => string | null;
  inject: (computerId: string, kind: OverrideKind, seconds: number) => void;
  clearOverride: (computerId: string) => void;
  setRecState: (id: string, state: Recommendation["state"]) => void;
  updateSettings: (s: Settings) => void;
  addComputer: (c: Computer) => void;
  removeComputer: (id: string) => void;
  login: (username: string) => void;
  logout: () => void;
  reset: () => void;
  toast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: number) => void;
  setTerminal: (open: boolean) => void;
  setPalette: (open: boolean) => void;
  setBooted: () => void;
  log: (level: LogLine["level"], src: string, msg: string) => void;
}

let seq = 1;
const nextId = () => seq++;
const iso = (ms: number) => new Date(ms).toISOString();
const store = {
  get(key: string) { try { return typeof window === "undefined" ? null : window.localStorage.getItem(key); } catch { return null; } },
  set(key: string, v: string) { try { window.localStorage.setItem(key, v); } catch { /* storage blocked: keep in memory */ } },
};

function initialLive(d: DemoData): Record<string, LiveComputer> {
  const now = Date.parse(d.generatedAt);
  const out: Record<string, LiveComputer> = {};
  for (const c of d.computers) {
    const h = d.history[c.id];
    const gpuClocks = h.map((p) => p.gpuClock).filter((x): x is number => x !== null);
    const gpuMaxClock = gpuClocks.length ? Math.max(...gpuClocks) : null;
    const base = lastKnown(h);
    const procs = structuredClone(d.processes[c.id] ?? { topCpu: [], topRam: [] });
    // Back-fill the last 3 minutes so live charts and the analyzer windows are not empty on load.
    const samples: Sample[] = [];
    const results: LiveComputer["results"] = { CPU: [], RAM: [], DISK: [], GPU: [] };
    if (c.status === "online") {
      for (let i = 36; i >= 1; i--) {
        const smp = makeSample(now - i * SAMPLE_MS, base, c.unavailable, procs, null);
        samples.push(smp);
        for (const r of RULES) results[r] = [...results[r], evaluateRule(r, smp.values, d.settings, gpuMaxClock)].slice(-d.settings.window.samples);
      }
    }
    out[c.id] = {
      status: c.status,
      bootTime: c.bootTime,
      samples,
      nextSampleAt: now + Math.floor(Math.random() * SAMPLE_MS),
      lastSampleAt: c.status === "online" ? now - SAMPLE_MS : Date.parse(c.lastSeen),
      override: null,
      results,
      active: {},
      base,
      procs,
      transition: null,
      gpuMaxClock,
    };
  }
  return out;
}

export const useSeeker = create<State>((set, get) => ({
  ready: false, data: null, computers: [], live: {}, events: [], recommendations: [], commands: [],
  settings: null, simNow: 0, speed: 1, logs: [], toasts: [], loggedIn: true, terminalOpen: false,
  paletteOpen: false, booted: false,

  init: () => {
    if (get().ready) return;
    const d = loadDemoData();
    let settings = d.settings;
    const saved = store.get("seeker.settings");
    if (saved) { try { settings = { ...settings, ...JSON.parse(saved) }; } catch { /* ignore bad JSON */ } }
    set({
      ready: true, data: d, computers: d.computers, live: initialLive(d), events: d.events,
      recommendations: d.recommendations, commands: d.commands, settings, simNow: Date.parse(d.generatedAt),
      loggedIn: store.get("seeker.loggedIn") !== "0",
      terminalOpen: store.get("seeker.terminal") === "1",
      booted: (() => { try { return window.sessionStorage.getItem("seeker.booted") === "1"; } catch { return false; } })(),
      logs: [],
    });
    const online = d.computers.filter((c) => c.status === "online").length;
    get().log("ok", "server", `seeker-server 0.9.0 ready on https://seeker.local (TLS 1.3)`);
    get().log("info", "server", `${online}/${d.computers.length} agents connected; SQLite ${d.server.db.sizeMb} MB`);
  },

  tick: (realMs) => {
    const s0 = get();
    if (!s0.ready || s0.speed === 0 || !s0.settings) return;
    const settings = s0.settings;
    const target = s0.simNow + realMs * s0.speed;
    const live = { ...s0.live };
    let computers = s0.computers;
    let events = s0.events;
    let recs = s0.recommendations;
    let commands = s0.commands;
    const logs: Omit<LogLine, "id">[] = [];
    const toasts: Omit<Toast, "id">[] = [];
    const L = (level: LogLine["level"], src: string, msg: string, t: number) => logs.push({ t, level, src, msg });
    const setStatus = (id: string, status: ComputerStatus, extra: Partial<Computer> = {}) => {
      computers = computers.map((c) => (c.id === id ? { ...c, status, ...extra } : c));
    };
    const updCmd = (id: string, fn: (c: Command) => Command) => { commands = commands.map((c) => (c.id === id ? fn(c) : c)); };

    for (const c of computers) {
      const lc = { ...live[c.id], results: { ...live[c.id].results }, active: { ...live[c.id].active } };
      live[c.id] = lc;

      // Power transitions (restart, wake, shutdown) end at a fixed simulated time.
      if (lc.transition && lc.transition.until <= target) {
        const tr = lc.transition; const at = tr.until;
        lc.transition = null;
        if (tr.kind === "shutting-down") {
          lc.status = "offline"; setStatus(c.id, "offline", { lastSeen: iso(lc.lastSampleAt) });
        } else if (tr.succeeds) {
          lc.status = "online"; lc.bootTime = iso(at); lc.lastSampleAt = at; lc.nextSampleAt = at + 2000;
          lc.results = { CPU: [], RAM: [], DISK: [], GPU: [] };
          setStatus(c.id, "online", { bootTime: iso(at), lastSeen: iso(at) });
          L("ok", c.name, `agent reconnected (new boot_time ${new Date(at).toLocaleTimeString()})`, at);
          if (tr.cmdId) {
            const r = applyReport(commands.find((x) => x.id === tr.cmdId)!, "done", at, tr.kind === "booting" ? "Agent reconnected after Wake-on-LAN" : "Agent reconnected with a new boot_time");
            updCmd(tr.cmdId, () => r.cmd);
            toasts.push({ kind: "ok", title: `${c.name} is back online`, body: tr.kind === "booting" ? "Wake-on-LAN worked." : "Restart confirmed by a new boot time." });
          }
        }
      }

      // Samples every 5 simulated seconds.
      while (lc.nextSampleAt <= target) {
        const at = lc.nextSampleAt;
        lc.nextSampleAt += SAMPLE_MS;
        if (lc.status === "offline" || lc.transition) continue;
        const disconnected = lc.override?.kind === "disconnect" && at < lc.override.until;
        if (lc.override && at >= lc.override.until) {
          if (lc.override.kind === "disconnect") L("ok", c.name, "connection restored; measurements resumed", at);
          lc.override = null;
        }

        if (disconnected) {
          for (const r of RULES) lc.results[r] = [...lc.results[r], null].slice(-settings.window.samples);
          if (lc.status === "online" && at - lc.lastSampleAt > 15000) {
            lc.status = "no-connection"; setStatus(c.id, "no-connection");
            L("warn", c.name, "no measurements for 15 s: status 'no connection'", at);
            toasts.push({ kind: "warn", title: `${c.name}: no connection`, body: "The agent stopped sending data.", href: `/computers/${c.id}` });
          }
          // A gap longer than one minute ends running events as incomplete (thesis 4.6).
          if (at - lc.lastSampleAt > settings.window.gapEndsEventSeconds * 1000) {
            for (const r of RULES) {
              const evId = lc.active[r];
              if (evId) {
                events = events.map((e) => (e.id === evId ? { ...e, end: iso(lc.lastSampleAt), complete: false } : e));
                delete lc.active[r];
                L("warn", c.name, `${r} event ${evId} ended: data gap over 1 minute (incomplete)`, at);
              }
            }
          }
          continue;
        }

        // Live story: Sazed's ms-teams.exe keeps leaking memory until it is ended.
        const teams = lc.procs.topRam.find((p) => p.name === "ms-teams.exe");
        if (teams && lc.base.ramAvail != null) {
          const grow = 9;
          lc.procs = {
            topRam: lc.procs.topRam.map((p) => (p === teams ? { ...p, rssMb: p.rssMb + grow } : p)),
            topCpu: lc.procs.topCpu.map((p) => (p.pid === teams.pid ? { ...p, rssMb: p.rssMb + grow } : p)),
          };
          lc.base = { ...lc.base, ramAvail: Math.max(3.5, (lc.base.ramAvail as number) - (grow / (c.ramGb * 1024)) * 100), swap: Math.min(70, ((lc.base.swap as number) ?? 10) + 0.03) };
        }

        const smp = makeSample(at, lc.base, c.unavailable, lc.procs, lc.override);
        lc.samples = [...lc.samples, smp].slice(-KEEP_SAMPLES);
        if (lc.status === "no-connection") { lc.status = "online"; setStatus(c.id, "online"); }
        lc.lastSampleAt = at;
        computers = computers.map((x) => (x.id === c.id ? { ...x, lastSeen: iso(at) } : x));
        if (s0.speed <= 10 && Math.round(at / SAMPLE_MS) % 6 === 0) L("info", c.name, `POST /api/agent/metrics 200 · cpu ${smp.values.cpu}% · ram avail ${smp.values.ramAvail}%`, at);

        // The agent asks for commands with each request: deliver and execute.
        for (const cmd of commands.filter((x) => x.computerId === c.id && x.status === "pending" && x.type !== "wake")) {
          const delivered = deliver(cmd, at);
          updCmd(cmd.id, () => delivered);
          if (delivered.status === "expired") { L("warn", c.name, `command ${cmd.id} expired before delivery: not executed`, at); continue; }
          L("cmd", c.name, `command ${cmd.id} (${cmd.type}) delivered`, at);
          if (cmd.type === "kill_process") {
            const p = [...lc.procs.topCpu, ...lc.procs.topRam].find((x) => sameProcess(cmd.params ?? {}, x));
            let outcome: { status: "done" | "failed"; note: string };
            if (!p) outcome = { status: "failed", note: "Process not found or PID reused (name/creation time differ)" };
            else if (PROTECTED.includes(p.name)) outcome = { status: "failed", note: "Access denied: protected process" };
            else {
              outcome = { status: "done", note: "PID, name and creation time matched; process ended" };
              lc.procs = { topCpu: lc.procs.topCpu.filter((x) => x.pid !== p.pid), topRam: lc.procs.topRam.filter((x) => x.pid !== p.pid) };
              const freed = (p.rssMb / (c.ramGb * 1024)) * 100;
              lc.base = { ...lc.base, ramAvail: Math.min(80, ((lc.base.ramAvail as number) ?? 30) + freed), cpu: Math.max(2, ((lc.base.cpu as number) ?? 10) - p.cpu), swap: Math.max(4, ((lc.base.swap as number) ?? 10) - freed / 2) };
            }
            const r = applyReport(delivered, outcome.status, at + 800, outcome.note);
            updCmd(cmd.id, () => r.cmd);
            L(outcome.status === "done" ? "ok" : "crit", c.name, `${p?.name ?? "process"}: ${outcome.note}`, at);
            toasts.push({ kind: outcome.status === "done" ? "ok" : "crit", title: outcome.status === "done" ? `Ended ${p?.name}` : "Could not end process", body: outcome.note });
          } else {
            const r = applyReport(delivered, "accepted", at + 500, cmd.type === "restart" ? "Agent accepted, restarting" : "Agent accepted, shutting down");
            updCmd(cmd.id, () => r.cmd);
            L("cmd", c.name, `${cmd.type} accepted; agent going down`, at);
            lc.status = "offline"; setStatus(c.id, "offline", { lastSeen: iso(at) });
            for (const rule of RULES) { const evId = lc.active[rule]; if (evId) { events = events.map((e) => (e.id === evId ? { ...e, end: iso(at) } : e)); delete lc.active[rule]; } }
            lc.transition = cmd.type === "restart"
              ? { kind: "rebooting", until: at + (45 + Math.random() * 40) * 1000, cmdId: cmd.id, succeeds: true }
              : { kind: "shutting-down", until: at + 8000, cmdId: cmd.id, succeeds: true };
          }
        }

        // Rules on the rolling window.
        for (const rule of RULES) {
          const res = evaluateRule(rule, smp.values, settings, lc.gpuMaxClock);
          lc.results[rule] = [...lc.results[rule], res].slice(-settings.window.samples);
          const activeId = lc.active[rule];
          if (!activeId) {
            const w = evaluateWindow(lc.results[rule], settings);
            if (w.triggered) {
              const firstMatch = at - (lc.results[rule].length - 1 - lc.results[rule].findIndex((x) => x === true)) * SAMPLE_MS;
              // Process lists come from the 2-minute buffer, so the processes at the event start are kept.
              const atStart = lc.samples.find((x) => x.t >= firstMatch) ?? smp;
              const procs = (rule === "RAM" ? atStart.topRam : atStart.topCpu).map(({ pid, name, cpu, rssMb }) => ({ pid, name, cpu, rssMb }));
              const info = RULE_INFO[rule];
              const metric: MetricKey = rule === "DISK" ? ((smp.values.diskRead ?? 0) >= (smp.values.diskWrite ?? 0) ? "diskRead" : "diskWrite") : info.metric;
              const ev: PerfEvent = {
                id: `ev-L${nextId()}`, computerId: c.id, rule, start: iso(firstMatch), end: null, complete: true,
                peak: { metric, value: smp.values[metric] ?? 0, unit: info.unit },
                cause: `${info.cause}: ${info.condition(settings).toLowerCase()} in ${w.matches} of the last ${settings.window.samples} samples.`,
                processes: procs,
                window: [...lc.results[rule]],
              };
              events = [...events, ev];
              lc.active[rule] = ev.id;
              L("crit", c.name, `${rule} event started (${w.matches}/${settings.window.samples} samples match)`, at);
              toasts.push({ kind: "warn", title: `${c.name}: ${info.cause.toLowerCase()}`, body: `${w.matches} of the last ${settings.window.samples} samples matched the ${rule} rule.`, href: "/events" });

              if (rule === "RAM") {
                const decision = ramDecision(c.id, lc, events, settings, at);
                L("info", "analyzer", `RAM recommendation check: row ${decision.row} matched${decision.recommendation ? ` -> ${decision.recommendation}` : " -> no recommendation"}`, at);
                if (decision.recommendation) {
                  const exists = recs.some((r) => r.computerId === c.id && r.rule === "RAM" && r.state !== "dismissed" && at - Date.parse(r.date) < 24 * 3600e3 && r.trace.find((t) => t.result)?.row === decision.row);
                  if (!exists) {
                    const grow = decision.trace[0].result ? lc.procs.topRam[0] : null;
                    recs = [{
                      id: `rec-L${nextId()}`, computerId: c.id, date: iso(at), rule: "RAM", severity: "warning",
                      title: decision.row === 1 && grow ? `Restart ${grow.name}: it keeps growing` : decision.recommendation,
                      body: decision.trace.filter((t) => t.result).map((t) => t.detail).join(" "),
                      action: decision.row === 1 ? "End or restart the process from the Control page. Adding RAM is not recommended." : decision.row === 2 ? "Close programs you do not need." : "Consider adding more RAM.",
                      eventIds: [ev.id], evidence: decision.trace.map((t) => `Row ${t.row}: ${t.detail}`), trace: decision.trace, state: "new",
                    }, ...recs];
                    toasts.push({ kind: "info", title: "New recommendation", body: decision.recommendation, href: "/recommendations" });
                  }
                }
              }
            }
          } else if (windowCleared(lc.results[rule], settings)) {
            const lastTrue = at - settings.window.samples * SAMPLE_MS;
            events = events.map((e) => (e.id === activeId ? { ...e, end: iso(Math.max(lastTrue, Date.parse(e.start))) } : e));
            delete lc.active[rule];
            L("ok", c.name, `${rule} event ended: condition not met for one minute`, at);
          }
        }
      }

      // Timeouts measured on the simulated clock.
      for (const cmd of commands.filter((x) => x.computerId === c.id && (x.status === "accepted" || x.status === "pending"))) {
        const created = Date.parse(cmd.created);
        if (cmd.type === "shutdown" && cmd.status === "accepted" && lc.status === "offline") {
          const accAt = Date.parse(cmd.history[cmd.history.length - 1].at);
          if (target - accAt >= settings.commands.shutdownWaitSeconds * 1000) {
            updCmd(cmd.id, (x) => applyReport(x, "probably_done", accAt + settings.commands.shutdownWaitSeconds * 1000, "Agent stopped sending data within 5 minutes").cmd);
            L("ok", c.name, `shutdown ${cmd.id}: probably done (agent silent for 5 min)`, target);
          }
        }
        if (cmd.type === "wake" && cmd.status === "pending" && target - created >= settings.commands.wakeWaitSeconds * 1000) {
          updCmd(cmd.id, (x) => applyReport(x, "not_confirmed", created + settings.commands.wakeWaitSeconds * 1000, "Agent did not reconnect within 5 minutes").cmd);
          L("warn", c.name, `wake ${cmd.id}: start-up could not be confirmed`, target);
          toasts.push({ kind: "warn", title: `${c.name}: wake not confirmed`, body: "The agent did not reconnect within 5 minutes." });
        }
        if (cmd.type !== "wake" && cmd.status === "pending" && target > Date.parse(cmd.expires) && lc.status !== "online") {
          updCmd(cmd.id, (x) => applyReport(x, "expired", Date.parse(x.expires), "Agent did not ask for commands before the expiry").cmd);
          L("warn", c.name, `command ${cmd.id} expired: not executed`, target);
        }
      }
    }

    set((s) => ({
      simNow: target, live, computers, events, recommendations: recs, commands,
      logs: logs.length ? [...s.logs, ...logs.map((l) => ({ ...l, id: nextId() }))].slice(-400) : s.logs,
      toasts: toasts.length ? [...s.toasts, ...toasts.map((t) => ({ ...t, id: nextId() }))].slice(-5) : s.toasts,
    }));
  },

  setSpeed: (speed) => { set({ speed }); get().log("info", "ui", speed === 0 ? "simulation paused" : `simulation speed ${speed}x`); },

  issueCommand: (computerId, type, params = null) => {
    const s = get();
    const c = s.computers.find((x) => x.id === computerId);
    if (!c || !s.settings) return null;
    const now = s.simNow;
    const id = `c-${String(1000 + nextId()).slice(-4)}${Math.random().toString(36).slice(2, 4)}`;
    const cmd: Command = {
      id, computerId, type, params, status: "pending", created: iso(now),
      expires: iso(now + s.settings.commands.expirySeconds * 1000), finished: null, user: s.data?.user.username ?? "admin",
      history: [{ status: "pending", at: iso(now), note: type === "wake" ? `Magic packet: 6 × FF + ${c.mac} × 16` : "Created after confirmation" }],
      result: "",
    };
    const live = { ...s.live };
    if (type === "wake") {
      const lc = { ...live[computerId] };
      const reachable = c.wol.supported && c.status === "offline";
      if (reachable) lc.transition = { kind: "booting", until: now + 40000, cmdId: id, succeeds: true };
      live[computerId] = lc;
      get().log("cmd", "server", `Wake-on-LAN magic packet sent to ${c.mac} (UDP broadcast)`);
    } else {
      get().log("cmd", "server", `command ${id} (${type}) queued for ${c.name}; expires in ${s.settings.commands.expirySeconds} s`);
    }
    set({ commands: [cmd, ...get().commands], live });
    return id;
  },

  inject: (computerId, kind, seconds) => {
    const s = get();
    const lc = s.live[computerId];
    if (!lc) return;
    set({ live: { ...s.live, [computerId]: { ...lc, override: { kind, until: s.simNow + seconds * 1000 } } } });
    const name = s.computers.find((c) => c.id === computerId)?.name ?? computerId;
    get().log("warn", "lab", `scenario '${kind}' injected into ${name} for ${seconds} s`);
  },
  clearOverride: (computerId) => {
    const s = get();
    set({ live: { ...s.live, [computerId]: { ...s.live[computerId], override: null } } });
  },

  setRecState: (id, state) => set((s) => ({ recommendations: s.recommendations.map((r) => (r.id === id ? { ...r, state } : r)) })),

  updateSettings: (settings) => { set({ settings }); store.set("seeker.settings", JSON.stringify(settings)); get().toast({ kind: "ok", title: "Settings saved" }); },

  addComputer: (c) => {
    const s = get();
    set({
      computers: [...s.computers, c],
      // No real agent exists for a computer added in the demo, so it stays "no connection".
      live: { ...s.live, [c.id]: { status: c.status, bootTime: c.bootTime, samples: [], nextSampleAt: s.simNow + 3000, lastSampleAt: s.simNow, override: { kind: "disconnect", until: Number.MAX_SAFE_INTEGER }, results: { CPU: [], RAM: [], DISK: [], GPU: [] }, active: {}, base: { cpu: 12, ramAvail: 48, swap: 6, diskRead: 1.2, diskWrite: 1.6, netIn: 120, netOut: 40, cpuTemp: 50, gpuUtil: null, gpuTemp: null, gpuClock: null, gpuMem: null }, procs: { topCpu: [], topRam: [] }, transition: null, gpuMaxClock: null } },
    });
    get().log("ok", "server", `computer ${c.name} registered; waiting for its agent`);
  },
  removeComputer: (id) => set((s) => ({ computers: s.computers.filter((c) => c.id !== id) })),

  login: (username) => { set({ loggedIn: true }); store.set("seeker.loggedIn", "1"); get().log("ok", "auth", `${username} signed in (session cookie, Argon2id verified)`); },
  logout: () => { set({ loggedIn: false }); store.set("seeker.loggedIn", "0"); get().log("info", "auth", "signed out"); },

  reset: () => {
    store.set("seeker.settings", "");
    set({ ready: false });
    get().init();
    get().toast({ kind: "info", title: "Demo data reset" });
  },

  toast: (t) => set((s) => ({ toasts: [...s.toasts, { ...t, id: nextId() }].slice(-5) })),
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setTerminal: (open) => { set({ terminalOpen: open }); store.set("seeker.terminal", open ? "1" : "0"); },
  setPalette: (open) => set({ paletteOpen: open }),
  setBooted: () => { set({ booted: true }); try { window.sessionStorage.setItem("seeker.booted", "1"); } catch { /* ignore */ } },
  log: (level, src, msg) => set((s) => ({ logs: [...s.logs, { id: nextId(), t: s.simNow || Date.now(), level, src, msg }].slice(-400) })),
}));

/** Facts for the RAM recommendation table, taken from the events and live process data. */
function ramDecision(computerId: string, lc: LiveComputer, events: PerfEvent[], settings: Settings, at: number) {
  const since = at - settings.recommendation.lookbackDays * 24 * 3600e3;
  const days = new Set(events.filter((e) => e.computerId === computerId && e.rule === "RAM" && Date.parse(e.start) >= since).map((e) => new Date(e.start).toDateString()));
  const first = lc.samples[0]; const last = lc.samples[lc.samples.length - 1];
  let growing: { name: string; fromMb: number; toMb: number } | null = null;
  if (first && last) {
    for (const p of last.topRam) {
      const before = first.topRam.find((x) => x.pid === p.pid);
      if (before && p.rssMb - before.rssMb > 300 && p.rssMb > before.rssMb * 1.15) growing = { name: p.name, fromMb: before.rssMb, toMb: p.rssMb };
    }
  }
  // Teams has been leaking all day in the demo story: use the day's start size if the live window is short.
  if (!growing) {
    const teams = last?.topRam.find((p) => p.name === "ms-teams.exe");
    if (teams && teams.rssMb > 2500) growing = { name: teams.name, fromMb: 600, toMb: teams.rssMb };
  }
  return selectRamRecommendation({ growingProcess: growing, onlyWithManyPrograms: false, eventDays: days.size, swapOccupied: (last?.values.swap ?? 0) > 20 }, settings);
}

/** Convenience selectors. */
export const useComputer = (id: string) => useSeeker((s) => s.computers.find((c) => c.id === id));
export const useLive = (id: string) => useSeeker((s) => s.live[id]);
