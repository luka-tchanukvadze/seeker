// Seeker analysis and command engine: pure functions that implement the thesis model (chapter 4).
// The live simulation (store) and the Lab test harness both use these same functions, so the Lab
// results are real outputs of the rules, not hard-coded answers.
import type {
  Command, CommandStatus, MetricKey, MetricPoint, ProcessInfo, RuleId, RuleTraceRow, Settings,
} from "./types";

// ------------------------------------------------------------------ samples
export interface Sample {
  t: number; // ms
  values: Record<MetricKey, number | null>;
  topCpu: ProcessInfo[];
  topRam: ProcessInfo[];
}

export const METRICS: MetricKey[] = ["cpu", "ramAvail", "swap", "diskRead", "diskWrite", "netIn", "netOut", "cpuTemp", "gpuUtil", "gpuTemp", "gpuClock", "gpuMem"];

/** Live overrides used by the Lab "play live" buttons and by power actions. */
export type OverrideKind = "spike" | "ram-shortage" | "disk-slow" | "gpu-hot" | "disconnect" | "gpu-sensor";
export interface Override { kind: OverrideKind; until: number }

/** Small deterministic-ish noise around a base value. */
export function jitter(base: number, spread: number, rnd: () => number = Math.random) {
  return base + (rnd() * 2 - 1) * spread;
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r1 = (v: number) => Math.round(v * 10) / 10;

/** Generates one 5-second sample around a baseline (last known values), applying an override. */
export function makeSample(
  t: number, base: Partial<Record<MetricKey, number | null>>, unavailable: MetricKey[],
  procs: { topCpu: ProcessInfo[]; topRam: ProcessInfo[] }, override: Override | null, rnd: () => number = Math.random,
): Sample {
  // Noise scales with the value, so an idle 1.5% CPU does not jump to 0% or 8%.
  const v = (k: MetricKey, spread: number, lo = 0, hi = 100) => {
    const b = base[k];
    return b === null || b === undefined ? null : r1(clamp(jitter(b, Math.min(spread, Math.max(0.3, Math.abs(b) * 0.3)), rnd), lo, hi));
  };
  const values: Record<MetricKey, number | null> = {
    cpu: v("cpu", 6), ramAvail: v("ramAvail", 1.2), swap: v("swap", 0.8),
    diskRead: v("diskRead", 0.8, 0.1, 500), diskWrite: v("diskWrite", 1, 0.1, 500),
    netIn: v("netIn", 120, 0, 1e6), netOut: v("netOut", 40, 0, 1e6),
    cpuTemp: v("cpuTemp", 2, 20, 105), gpuUtil: v("gpuUtil", 6), gpuTemp: v("gpuTemp", 1.5, 20, 105),
    gpuClock: v("gpuClock", 40, 0, 3200), gpuMem: v("gpuMem", 1.5),
  };
  if (override && t < override.until) {
    switch (override.kind) {
      case "spike": values.cpu = r1(jitter(99, 1, rnd)); break;
      case "ram-shortage": values.ramAvail = r1(jitter(6, 1.8, rnd)); values.swap = r1(jitter(52, 4, rnd)); break;
      case "disk-slow": values.diskRead = r1(jitter(46, 9, rnd)); values.diskWrite = r1(jitter(39, 7, rnd)); break;
      case "gpu-hot":
        if (values.gpuUtil !== null) { values.gpuUtil = r1(jitter(97, 2, rnd)); values.gpuTemp = r1(jitter(87.5, 0.8, rnd)); values.gpuClock = Math.round(jitter(1830, 30, rnd)); }
        break;
      case "gpu-sensor": values.gpuTemp = null; values.cpuTemp = null; break;
      default: break;
    }
  }
  for (const k of unavailable) values[k] = null;
  const wobble = (p: ProcessInfo) => ({ ...p, cpu: r1(clamp(jitter(p.cpu, Math.max(0.3, p.cpu * 0.25), rnd), 0, 100)) });
  return { t, values, topCpu: procs.topCpu.map(wobble), topRam: procs.topRam.map(wobble) };
}

// ------------------------------------------------------------------ rules (thesis Table "ანალიზის წესები")
export const RULES: RuleId[] = ["CPU", "RAM", "DISK", "GPU"];

export const RULE_INFO: Record<RuleId, { name: string; condition: (s: Settings) => string; cause: string; metric: MetricKey; unit: string }> = {
  CPU: { name: "Processor", condition: (s) => `CPU idle time below ${s.thresholds.cpuIdleMin}%`, cause: "Possible processor overload", metric: "cpu", unit: "%" },
  RAM: { name: "Memory", condition: (s) => `Available RAM below ${s.thresholds.ramAvailMin}%`, cause: "Possible memory shortage", metric: "ramAvail", unit: "%" },
  DISK: { name: "Disk", condition: (s) => `Read or write latency above ${s.thresholds.diskLatencyMax} ms`, cause: "Possible disk overload", metric: "diskRead", unit: "ms" },
  GPU: { name: "GPU", condition: (s) => `GPU above ${s.thresholds.gpuTempMax} °C with the clock down ${s.thresholds.gpuClockDropPct}%+ under load`, cause: "Possible GPU overheating", metric: "gpuTemp", unit: "°C" },
};

/**
 * Evaluates one rule on one sample. Returns null when the rule cannot be evaluated
 * (a value it needs is unavailable; thesis requirement F8: the dependent rule is skipped).
 */
export function evaluateRule(rule: RuleId, v: Sample["values"], s: Settings, gpuMaxClock: number | null): boolean | null {
  const th = s.thresholds;
  switch (rule) {
    case "CPU": return v.cpu === null ? null : 100 - v.cpu < th.cpuIdleMin;
    case "RAM": return v.ramAvail === null ? null : v.ramAvail < th.ramAvailMin;
    case "DISK":
      if (v.diskRead === null && v.diskWrite === null) return null;
      return (v.diskRead ?? 0) > th.diskLatencyMax || (v.diskWrite ?? 0) > th.diskLatencyMax;
    case "GPU":
      if (v.gpuTemp === null || v.gpuClock === null || v.gpuUtil === null || !gpuMaxClock) return null;
      return v.gpuTemp > th.gpuTempMax && v.gpuUtil > 80 && v.gpuClock < gpuMaxClock * (1 - th.gpuClockDropPct / 100);
  }
}

export interface WindowState { matches: number; missing: number; evaluated: boolean; triggered: boolean }

/**
 * Rolling window over the last N samples (thesis 4.6): an event starts when at least `minMatches`
 * of the last `samples` match; a window with more than `maxMissing` missing values is not evaluated.
 */
export function evaluateWindow(results: (boolean | null)[], s: Settings): WindowState {
  const w = results.slice(-s.window.samples);
  const matches = w.filter((x) => x === true).length;
  const missing = s.window.samples - w.filter((x) => x !== null).length;
  const evaluated = missing <= s.window.maxMissing;
  return { matches, missing, evaluated, triggered: evaluated && matches >= s.window.minMatches };
}

/** An active event ends once the condition has not held for a full window (one minute). */
export function windowCleared(results: (boolean | null)[], s: Settings): boolean {
  const w = results.slice(-s.window.samples);
  return w.length >= s.window.samples && w.every((x) => x !== true);
}

// ------------------------------------------------------------------ RAM recommendation (thesis Table "RAM-ის რეკომენდაციის შერჩევა")
export interface RamFacts {
  growingProcess: { name: string; fromMb: number; toMb: number } | null;
  onlyWithManyPrograms: boolean;
  eventDays: number;      // distinct days with a RAM event in the lookback period
  swapOccupied: boolean;
}

export interface RamDecision { row: 1 | 2 | 3 | 4; recommendation: string | null; trace: RuleTraceRow[] }

/** Rows are checked in order and the first matching row wins (so a growing process beats a hardware upgrade). */
export function selectRamRecommendation(f: RamFacts, s: Settings): RamDecision {
  const rows: { row: 1 | 2 | 3 | 4; condition: string; test: () => [boolean, string]; rec: string | null }[] = [
    {
      row: 1, condition: "One process uses a large share of memory and keeps growing",
      test: () => f.growingProcess
        ? [true, `${f.growingProcess.name} grew from ${(f.growingProcess.fromMb / 1024).toFixed(1)} GB to ${(f.growingProcess.toMb / 1024).toFixed(1)} GB.`]
        : [false, "No process grew steadily."],
      rec: "Check or restart the growing process",
    },
    {
      row: 2, condition: "Shortage appears only when many programs are open at once",
      test: () => [f.onlyWithManyPrograms, f.onlyWithManyPrograms ? "Shortage only with many programs open." : "Shortage also with the usual programs."],
      rec: "Close programs you do not need",
    },
    {
      row: 3, condition: `Shortage on usual programs on at least ${s.recommendation.minDays} of the last ${s.recommendation.lookbackDays} days, and swap is occupied`,
      test: () => {
        const ok = f.eventDays >= s.recommendation.minDays && f.swapOccupied;
        return [ok, `${f.eventDays} of ${s.recommendation.lookbackDays} days; swap ${f.swapOccupied ? "occupied" : "not occupied"}.`];
      },
      rec: "Consider adding more RAM",
    },
    { row: 4, condition: "Other cases (for example, only during occasional demanding work)", test: () => [true, "No other row matched: the event stays in the history."], rec: null },
  ];
  const trace: RuleTraceRow[] = [];
  let chosen: RamDecision | null = null;
  for (const r of rows) {
    if (chosen) { trace.push({ row: r.row, condition: r.condition, result: false, detail: `Not reached: row ${chosen.row} matched.` }); continue; }
    const [ok, detail] = r.test();
    trace.push({ row: r.row, condition: r.condition, result: ok, detail });
    if (ok) chosen = { row: r.row, recommendation: r.rec, trace: [] };
  }
  return { ...(chosen as RamDecision), trace };
}

// ------------------------------------------------------------------ commands (thesis 4.7)
export const STATUS_LABEL: Record<CommandStatus, string> = {
  pending: "Pending", sent: "Sent", accepted: "Accepted", done: "Done", failed: "Failed",
  expired: "Expired", probably_done: "Probably done", not_confirmed: "Could not be confirmed",
};
export const FINAL: CommandStatus[] = ["done", "failed", "expired", "probably_done", "not_confirmed"];
const ALLOWED: Record<CommandStatus, CommandStatus[]> = {
  // Wake-on-LAN has no agent to deliver to: pending goes straight to done or not_confirmed.
  pending: ["sent", "expired", "done", "not_confirmed"],
  sent: ["accepted", "done", "failed", "expired"],
  accepted: ["done", "probably_done", "not_confirmed"],
  done: [], failed: [], expired: [], probably_done: [], not_confirmed: [],
};

export type ReportOutcome = "applied" | "ignored-duplicate" | "rejected-transition";

/**
 * Applies a status report from the agent. An identical repeated report (same id and status) is
 * ignored; a valid transition (e.g. accepted -> done) is applied; anything else is rejected.
 */
export function applyReport(c: Command, status: CommandStatus, at: number, note: string): { cmd: Command; outcome: ReportOutcome } {
  if (c.status === status) return { cmd: c, outcome: "ignored-duplicate" };
  if (!ALLOWED[c.status].includes(status)) return { cmd: c, outcome: "rejected-transition" };
  const iso = new Date(at).toISOString();
  return {
    cmd: { ...c, status, finished: FINAL.includes(status) ? iso : c.finished, history: [...c.history, { status, at: iso, note }] },
    outcome: "applied",
  };
}

/** The agent asks for commands. Expired commands are never delivered (the agent checks too). */
export function deliver(c: Command, at: number): Command {
  if (c.status !== "pending") return c;
  if (at > Date.parse(c.expires)) return applyReport(c, "expired", at, "Not received within the expiry time").cmd;
  return applyReport(c, "sent", at, "Delivered in the agent's response").cmd;
}

/** Before ending a process the agent checks that the PID still belongs to the same process. */
export function sameProcess(target: { pid?: number; name?: string; created?: string }, p: ProcessInfo) {
  return p.pid === target.pid && p.name === target.name && p.created === target.created;
}

// ------------------------------------------------------------------ history helpers
export function lastKnown(points: MetricPoint[]): Partial<Record<MetricKey, number | null>> {
  for (let i = points.length - 1; i >= 0; i--) if (points[i].cpu !== null) return points[i];
  return {};
}
