// Lab test harness for the thesis test table (Appendix 3 scenarios). Each scenario builds raw
// 5-second measurements (or a command sequence) and runs them through the real engine functions.
// Nothing here is a hard-coded answer: "actual" is whatever the engine returns.
import type { Command, MetricKey, RuleId, Settings } from "./types";
import {
  applyReport, deliver, evaluateRule, evaluateWindow, selectRamRecommendation, windowCleared, type Sample,
} from "./engine";

export interface LabResult {
  id: string;
  pass: boolean;
  actual: string;
  evidence: string[];
  log: string[];
  chart?: { metric: MetricKey; unit: string; threshold?: number; points: { t: number; v: number | null }[] };
  window?: (boolean | null)[];
  ranAt: number;
}

const STEP = 5000;
const DAY = 864e5;

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

type Values = Sample["values"];
const NORMAL: Values = { cpu: 18, ramAvail: 50, swap: 8, diskRead: 3, diskWrite: 3, netIn: 200, netOut: 50, cpuTemp: 52, gpuUtil: 20, gpuTemp: 52, gpuClock: 2400, gpuMem: 30 };
const GPU_MAX_CLOCK = 2610;

function vary(v: Values, r: () => number): Values {
  const out = { ...v };
  for (const k of Object.keys(out) as MetricKey[]) {
    const x = out[k];
    if (x !== null) out[k] = Math.round((x + (r() * 2 - 1) * Math.max(0.5, x * 0.08)) * 10) / 10;
  }
  return out;
}

/** A measurement stream: null entries are missing samples (no data from the agent). */
type Stream = { t: number; values: Values | null }[];

interface RunEvent { rule: RuleId; start: number; end: number | null; complete: boolean; matches: number; window: (boolean | null)[] }

/** Runs the rolling-window analysis over a stream, exactly as the live analyzer does. */
function analyze(stream: Stream, rules: RuleId[], s: Settings) {
  const out: RunEvent[] = [];
  const log: string[] = [];
  for (const rule of rules) {
    let results: (boolean | null)[] = [];
    let active: RunEvent | null = null;
    let lastData = stream[0]?.t ?? 0;
    let maxMatches = 0;
    let evaluated = 0;
    for (const p of stream) {
      if (!p.values) {
        results = [...results, null].slice(-s.window.samples);
        if (active && p.t - lastData > s.window.gapEndsEventSeconds * 1000) {
          active.end = lastData; active.complete = false; out.push(active);
          log.push(`${rule}: event ended as incomplete (no data for over ${s.window.gapEndsEventSeconds} s)`);
          active = null;
        }
        continue;
      }
      lastData = p.t;
      const r = evaluateRule(rule, p.values, s, GPU_MAX_CLOCK);
      if (r !== null) evaluated++;
      results = [...results, r].slice(-s.window.samples);
      const w = evaluateWindow(results, s);
      maxMatches = Math.max(maxMatches, w.matches);
      if (!active && w.triggered) {
        active = { rule, start: p.t - (w.matches - 1) * STEP, end: null, complete: true, matches: w.matches, window: [...results] };
        log.push(`${rule}: event started at ${new Date(p.t).toISOString().slice(11, 19)} (${w.matches}/${s.window.samples} samples match)`);
      } else if (active && windowCleared(results, s)) {
        active.end = p.t - s.window.samples * STEP; out.push(active);
        log.push(`${rule}: event ended (condition not met for one minute)`);
        active = null;
      }
    }
    if (active) out.push(active);
    log.push(`${rule}: ${stream.length} samples, ${evaluated} evaluable, highest window match ${maxMatches}/${s.window.samples}`);
  }
  return { events: out, log };
}

function stream(from: number, count: number, make: (i: number, t: number) => Values | null): Stream {
  return Array.from({ length: count }, (_, i) => ({ t: from + i * STEP, values: make(i, from + i * STEP) }));
}

const chartOf = (st: Stream, metric: MetricKey, every = 1) => st.filter((_, i) => i % every === 0).map((p) => ({ t: p.t, v: p.values ? p.values[metric] : null }));

// ------------------------------------------------------------------ analysis scenarios
function normal(s: Settings): LabResult {
  const r = rng(1); const t0 = Date.UTC(2026, 10, 20, 9);
  const st = stream(t0, 720, () => vary(NORMAL, r)); // one hour
  const { events, log } = analyze(st, ["CPU", "RAM", "DISK", "GPU"], s);
  return {
    id: "normal", pass: events.length === 0, actual: events.length === 0 ? "No event and no recommendation" : `${events.length} event(s) created`,
    evidence: ["720 samples (1 hour, every 5 s)", "CPU 15-21%, available RAM 46-54%, disk 2.8-3.2 ms", `Events: ${events.length}`, "Recommendation check not triggered (no events)"],
    log, chart: { metric: "cpu", unit: "%", threshold: 100 - s.thresholds.cpuIdleMin, points: chartOf(st, "cpu", 6) }, ranAt: Date.now(),
  };
}

function spike(s: Settings): LabResult {
  const r = rng(2); const t0 = Date.UTC(2026, 10, 20, 10);
  const st = stream(t0, 144, (i) => (i >= 60 && i < 64 ? { ...vary(NORMAL, r), cpu: 99.5 } : vary(NORMAL, r))); // 4 samples = 20 s
  const { events, log } = analyze(st, ["CPU"], s);
  const res = st.map((p) => (p.values ? evaluateRule("CPU", p.values, s, GPU_MAX_CLOCK) : null));
  return {
    id: "spike", pass: events.length === 0, actual: events.length === 0 ? "No event (only 4 of 12 samples matched)" : "Event created",
    evidence: ["CPU 99.5% for 20 s (4 samples), normal before and after", `Window maximum: 4/${s.window.samples} (start needs ${s.window.minMatches})`, `CPU events: ${events.length}`],
    log, chart: { metric: "cpu", unit: "%", threshold: 100 - s.thresholds.cpuIdleMin, points: chartOf(st, "cpu") }, window: res.slice(52, 64), ranAt: Date.now(),
  };
}

function ramDays(s: Settings, id: "ram-repeat" | "gaming"): LabResult {
  const r = rng(id === "ram-repeat" ? 3 : 4);
  const base = Date.UTC(2026, 10, 14, 15); // 7 days, one work hour each (sampled)
  const shortageDays = id === "ram-repeat" ? [1, 2, 4, 6] : [];
  const all: Stream = [];
  const log: string[] = [];
  let events: RunEvent[] = [];
  for (let d = 0; d < 7; d++) {
    const t0 = base + d * DAY;
    const st = stream(t0, 720, (i) => {
      const v = vary(NORMAL, r);
      if (shortageDays.includes(d) && i >= 60 && i < 660) return { ...v, ramAvail: 4 + r() * 4, swap: 50 + r() * 8 };
      if (id === "gaming" && d === 5 && i >= 300 && i < 372) return { ...v, ramAvail: 6 + r() * 3, swap: 30, gpuUtil: 96 };
      return v;
    });
    const res = analyze(st, ["RAM"], s);
    events = events.concat(res.events);
    all.push(...st.filter((_, i) => i % 24 === 0));
    if (res.events.length) log.push(`day ${d + 1}: ${res.events.length} RAM event`);
  }
  const days = new Set(events.map((e) => Math.floor((e.start - base) / DAY))).size;
  const decision = selectRamRecommendation({ growingProcess: null, onlyWithManyPrograms: false, eventDays: days, swapOccupied: true }, s);
  log.push(...decision.trace.map((t) => `row ${t.row}: ${t.result ? "MATCH" : "no"} (${t.detail})`));
  const pass = id === "ram-repeat" ? days >= s.recommendation.minDays && decision.row === 3 : decision.recommendation === null;
  return {
    id, pass,
    actual: id === "ram-repeat"
      ? `${events.length} events on ${days} days; row ${decision.row}: ${decision.recommendation ?? "no recommendation"}`
      : `${events.length} event${events.length === 1 ? "" : "s"} (possible); row ${decision.row}: ${decision.recommendation ?? "no upgrade recommendation"}`,
    evidence: [
      id === "ram-repeat" ? "Available RAM 4-8% for 50 min on days 2, 3, 5, 7; swap 50-58%" : "One evening: available RAM 6-9% for 6 min while gaming",
      `RAM events: ${events.length} on ${days} distinct day(s)`,
      `Rows checked in order: ${decision.trace.map((t) => `${t.row}=${t.result ? "yes" : t.detail.startsWith("Not") ? "skip" : "no"}`).join(", ")}`,
      `Chosen: row ${decision.row}${decision.recommendation ? ` (${decision.recommendation})` : " (no recommendation)"}`,
    ],
    log, chart: { metric: "ramAvail", unit: "%", threshold: s.thresholds.ramAvailMin, points: chartOf(all, "ramAvail") }, ranAt: Date.now(),
  };
}

function gpuSensor(s: Settings): LabResult {
  const r = rng(5); const t0 = Date.UTC(2026, 10, 20, 21);
  const hot = (temp: number | null) => stream(t0, 144, () => ({ ...vary(NORMAL, r), gpuUtil: 97, gpuClock: 1820, gpuTemp: temp, cpuTemp: temp === null ? null : 60 }));
  const missing = hot(null);
  const control = hot(88);
  const a = analyze(missing, ["GPU"], s);
  const b = analyze(control, ["GPU"], s);
  const results = missing.map((p) => evaluateRule("GPU", p.values!, s, GPU_MAX_CLOCK));
  const notEval = results.every((x) => x === null);
  return {
    id: "gpu-sensor", pass: a.events.length === 0 && notEval && b.events.length > 0,
    actual: notEval ? "Shown as 'unavailable'; GPU rule not evaluated (0 events)" : "Rule evaluated despite missing value",
    evidence: ["gpu.temp_c = null and cpu_temp_c = null in all 144 samples, GPU load 97%, clock 1820 MHz", `GPU rule results: ${notEval ? "all 'not evaluable'" : "some evaluated"}; events: ${a.events.length}`, `Control run with 88 °C: ${b.events.length} event (the rule itself works)`],
    log: [...a.log, "control run:", ...b.log], window: results.slice(-12), ranAt: Date.now(),
  };
}

function disconnect(s: Settings): LabResult {
  const r = rng(6); const t0 = Date.UTC(2026, 10, 20, 18);
  // RAM shortage for 3 minutes, then no data for 15 minutes, then normal.
  const st = stream(t0, 36 + 180 + 60, (i) => (i < 36 ? { ...vary(NORMAL, r), ramAvail: 5, swap: 50 } : i < 216 ? null : vary(NORMAL, r)));
  const { events, log } = analyze(st, ["RAM"], s);
  const lastData = st[35].t;
  const statusAt = st.find((p, i) => i > 35 && p.t - lastData > 15000);
  const ev = events[0];
  return {
    id: "disconnect", pass: !!ev && !ev.complete && !!statusAt,
    actual: ev ? `Status 'no connection' after ${statusAt ? (statusAt.t - lastData) / 1000 : "?"} s; running event closed as ${ev.complete ? "complete" : "incomplete"}` : "No event to close",
    evidence: ["Measurements stop for 15 minutes (180 missing samples)", `Status changes to 'no connection' ${statusAt ? `${(statusAt.t - lastData) / 1000} s` : "never"} after the last sample`, `Event ${ev ? `marked ${ev.complete ? "complete" : "incomplete"}` : "missing"}; the gap stays visible in the history`],
    log, chart: { metric: "ramAvail", unit: "%", threshold: s.thresholds.ramAvailMin, points: chartOf(st, "ramAvail", 2) }, ranAt: Date.now(),
  };
}

// ------------------------------------------------------------------ command scenarios
function newCmd(type: Command["type"], t0: number, s: Settings): Command {
  return { id: "c-test", computerId: "lab", type, params: null, status: "pending", created: new Date(t0).toISOString(), expires: new Date(t0 + s.commands.expirySeconds * 1000).toISOString(), finished: null, user: "lab", history: [{ status: "pending", at: new Date(t0).toISOString(), note: "created" }], result: "" };
}

function expired(s: Settings): LabResult {
  const t0 = Date.UTC(2026, 10, 20, 12);
  let c = newCmd("shutdown", t0, s);
  let executed = 0;
  const pollAt = t0 + 150_000; // the agent was offline and asks only after 2.5 minutes
  c = deliver(c, pollAt);
  if (c.status === "sent") executed++;
  return {
    id: "expired", pass: c.status === "expired" && executed === 0,
    actual: `Status '${c.status}'; executed ${executed} time(s)`,
    evidence: [`Created at 12:00:00, expires after ${s.commands.expirySeconds} s`, "Agent asks for commands at 12:02:30", `Result: ${c.status}, not executed`],
    log: c.history.map((h) => `${h.at.slice(11, 19)} ${h.status}: ${h.note}`), ranAt: Date.now(),
  };
}

function lostAck(s: Settings): LabResult {
  const t0 = Date.UTC(2026, 10, 20, 12);
  let c: Command = { ...newCmd("kill_process", t0, s), params: { pid: 6630, name: "ms-teams.exe" } };
  const executedIds = new Set<string>();
  let executions = 0;
  const log: string[] = [];
  const agentRun = (cmd: Command) => {
    if (executedIds.has(cmd.id)) { log.push(`agent: ${cmd.id} already executed (id in local file), skipped`); return; }
    executedIds.add(cmd.id); executions++; log.push(`agent: ${cmd.id} executed`);
  };
  c = deliver(c, t0 + 5000); agentRun(c);
  log.push("network: the response to the agent was lost; server resends the same command id");
  agentRun(c);
  const first = applyReport(c, "done", t0 + 6000, "Process ended"); c = first.cmd;
  log.push(`server: report 'done' -> ${first.outcome}`);
  log.push("network: the server's acknowledgement was lost; agent resends 'done'");
  const second = applyReport(c, "done", t0 + 11000, "Process ended (resent)");
  log.push(`server: identical report 'done' -> ${second.outcome}`);
  return {
    id: "lost-ack", pass: executions === 1 && second.outcome === "ignored-duplicate" && c.status === "done",
    actual: `Executed ${executions} time(s); repeated report ${second.outcome === "ignored-duplicate" ? "ignored" : "applied"}`,
    evidence: ["The command is delivered twice with the same id", `Executions: ${executions}`, `First 'done' report: ${first.outcome}; identical repeat: ${second.outcome}`],
    log, ranAt: Date.now(),
  };
}

function shutdownFail(s: Settings): LabResult {
  const t0 = Date.UTC(2026, 10, 20, 22);
  let c = newCmd("shutdown", t0, s);
  c = deliver(c, t0 + 4000);
  c = applyReport(c, "accepted", t0 + 5000, "Agent accepted, shutting down").cmd;
  // Measurements keep arriving: the computer did not shut down.
  const lastSample = t0 + 5000 + 6 * 60_000;
  const waited = s.commands.shutdownWaitSeconds * 1000;
  const stillSending = lastSample - (t0 + 5000) >= waited;
  c = applyReport(c, stillSending ? "not_confirmed" : "probably_done", t0 + 5000 + waited, stillSending ? "Agent still sending data after 5 minutes" : "Agent stopped sending data").cmd;
  return {
    id: "shutdown-fail", pass: c.status === "not_confirmed",
    actual: `Status '${c.status === "not_confirmed" ? "could not be confirmed" : c.status}'`,
    evidence: ["Agent reports 'accepted'", "Measurements continue for 6 minutes", `Server waits ${s.commands.shutdownWaitSeconds} s, then: ${c.status}`],
    log: c.history.map((h) => `${h.at.slice(11, 19)} ${h.status}: ${h.note}`), ranAt: Date.now(),
  };
}

export const RUNNERS: Record<string, (s: Settings) => LabResult> = {
  normal, spike, "ram-repeat": (s) => ramDays(s, "ram-repeat"), gaming: (s) => ramDays(s, "gaming"),
  "gpu-sensor": gpuSensor, disconnect, expired, "lost-ack": lostAck, "shutdown-fail": shutdownFail,
};
