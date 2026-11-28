// Loads the dummy JSON data and shifts every timestamp by whole weeks, so the dataset's "now"
// (meta.generatedAt, a Saturday 20:00 in Tbilisi) lands in the current week. Shifting by whole weeks
// keeps weekdays and times of day intact ("every weekday at 09:00", "in the evening"); the app's
// simulated clock then starts at that moment. Call loadDemoData() on the client only.
import type {
  Command, Computer, DemoData, MetricKey, MetricPoint, PerfEvent, ProcessInfo, Recommendation,
  Scenario, ServerInfo, Settings,
} from "./types";

import meta from "@/data/meta.json";
import computersJson from "@/data/computers.json";
import serverJson from "@/data/server.json";
import historyJson from "@/data/history.json";
import processesJson from "@/data/processes.json";
import eventsJson from "@/data/events.json";
import recommendationsJson from "@/data/recommendations.json";
import commandsJson from "@/data/commands.json";
import scenariosJson from "@/data/scenarios.json";
import settingsJson from "@/data/settings.json";

/** Column-wise history as stored in history.json. */
interface HistoryFile {
  start: string;
  stepMs: number;
  series: Record<MetricKey, (number | null)[]>;
}

const METRICS: MetricKey[] = ["cpu", "ramAvail", "swap", "diskRead", "diskWrite", "netIn", "netOut", "cpuTemp", "gpuUtil", "gpuTemp", "gpuClock", "gpuMem"];

export function loadDemoData(now: number = Date.now()): DemoData {
  const WEEK = 7 * 864e5;
  const base = Date.parse(meta.generatedAt);
  const offset = Math.max(0, Math.floor((now - base) / WEEK)) * WEEK;
  const start = base + offset; // simulated "now": the most recent dataset weekday/time
  const shift = (s: string) => new Date(Date.parse(s) + offset).toISOString();
  const shiftOpt = (s: string | null) => (s === null ? null : shift(s));

  const computers = (computersJson as Computer[]).map((c) => ({ ...c, lastSeen: shift(c.lastSeen), bootTime: shift(c.bootTime) }));

  const history: Record<string, MetricPoint[]> = {};
  for (const [id, h] of Object.entries(historyJson as Record<string, HistoryFile>)) {
    const start = Date.parse(h.start) + offset;
    const n = h.series.cpu.length;
    history[id] = Array.from({ length: n }, (_, i) => {
      const p = { t: new Date(start + i * h.stepMs).toISOString() } as MetricPoint;
      for (const k of METRICS) p[k] = h.series[k][i];
      return p;
    });
  }

  const processes: DemoData["processes"] = {};
  for (const [id, p] of Object.entries(processesJson as Record<string, { topCpu: ProcessInfo[]; topRam: ProcessInfo[] }>)) {
    const fix = (x: ProcessInfo) => ({ ...x, created: shift(x.created) });
    processes[id] = { topCpu: p.topCpu.map(fix), topRam: p.topRam.map(fix) };
  }

  const server = serverJson as ServerInfo;
  return {
    generatedAt: new Date(start).toISOString(),
    computers,
    server: { ...server, uptimeSince: shift(server.uptimeSince), tls: { ...server.tls, validUntil: shift(server.tls.validUntil) } },
    history,
    processes,
    events: (eventsJson as PerfEvent[]).map((e) => ({ ...e, start: shift(e.start), end: shiftOpt(e.end) })),
    recommendations: (recommendationsJson as Recommendation[]).map((r) => ({ ...r, date: shift(r.date) })),
    commands: (commandsJson as Command[]).map((c) => ({
      ...c, created: shift(c.created), expires: shift(c.expires), finished: shiftOpt(c.finished),
      params: c.params && c.params.created ? { ...c.params, created: shift(c.params.created) } : c.params,
      history: c.history.map((h) => ({ ...h, at: shift(h.at) })),
    })),
    scenarios: scenariosJson as Scenario[],
    settings: settingsJson as Settings,
    user: meta.user as DemoData["user"],
  };
}
