// Data model of the Seeker demo. It mirrors the thesis model (chapter 4): computers, metric
// history, events, recommendations, commands and settings. All dummy data lives in src/data/*.json
// and is produced by scripts/generate-data.mjs. Timestamps are ISO strings relative to
// `generatedAt`; the app shifts them so that "now" is the real current time.

export type Profile = "gaming-ai" | "office-dev" | "office";
export type ComputerStatus = "online" | "offline" | "no-connection";
export type PowerState = "S3" | "S4" | "S5";

export interface Computer {
  id: string;
  name: string;
  owner: string;
  os: string;
  profile: Profile;
  ip: string;
  mac: string;
  cpu: { model: string; cores: number; threads: number };
  ramGb: number;
  disk: { model: string; type: "NVMe SSD" | "SATA SSD" | "HDD"; sizeGb: number };
  /** null when there is no NVIDIA GPU (NVML unavailable). */
  gpu: { model: string; vramGb: number } | null;
  /** Wake-on-LAN: supported power states for this machine (thesis 2.6). */
  wol: { supported: boolean; states: PowerState[]; note: string };
  status: ComputerStatus;
  lastSeen: string;
  bootTime: string;
  agentVersion: string;
  /** Only the last characters are ever shown; the real token is stored as a hash. */
  tokenHint: string;
  /** Sensors the agent cannot read on this machine (shown as "unavailable"). */
  unavailable: MetricKey[];
}

export type MetricKey =
  | "cpu" | "ramAvail" | "swap" | "diskRead" | "diskWrite" | "netIn" | "netOut"
  | "cpuTemp" | "gpuUtil" | "gpuTemp" | "gpuClock" | "gpuMem";

/** One history point. Values are averages for the period; null = unavailable or no data. */
export interface MetricPoint {
  t: string;
  cpu: number | null;        // CPU load, %
  ramAvail: number | null;   // available RAM, %
  swap: number | null;       // swap occupied, %
  diskRead: number | null;   // average read latency, ms
  diskWrite: number | null;  // average write latency, ms
  netIn: number | null;      // KB/s
  netOut: number | null;     // KB/s
  cpuTemp: number | null;    // °C
  gpuUtil: number | null;    // %
  gpuTemp: number | null;    // °C
  gpuClock: number | null;   // MHz
  gpuMem: number | null;     // used VRAM, % of total (WDDM: approximate)
}

export interface ProcessInfo {
  pid: number;
  name: string;
  /** Creation time; with the PID it identifies the process (thesis 4.7). */
  created: string;
  cpu: number;   // %
  rssMb: number; // physical memory
}

export type RuleId = "CPU" | "RAM" | "DISK" | "GPU";

export interface PerfEvent {
  id: string;
  computerId: string;
  rule: RuleId;
  start: string;
  end: string | null; // null = still active
  /** false when a gap over one minute ended the event (thesis 4.6). */
  complete: boolean;
  peak: { metric: MetricKey; value: number; unit: string };
  cause: string;
  processes: Pick<ProcessInfo, "pid" | "name" | "cpu" | "rssMb">[];
  /** Rule results of the 12-sample window when the event started (live events only). */
  window?: (boolean | null)[];
}

/** Rows of the RAM recommendation table (thesis Table "RAM-ის რეკომენდაციის შერჩევა"). */
export interface RuleTraceRow {
  row: number;
  condition: string;
  result: boolean;
  detail: string;
}

export interface Recommendation {
  id: string;
  computerId: string;
  date: string;
  rule: RuleId;
  severity: "info" | "warning";
  title: string;
  body: string;
  action: string;
  eventIds: string[];
  evidence: string[];
  /** For RAM recommendations: the ordered check that chose this recommendation. */
  trace: RuleTraceRow[];
  state: "new" | "seen" | "dismissed";
}

export type CommandType = "restart" | "shutdown" | "kill_process" | "wake";
export type CommandStatus =
  | "pending" | "sent" | "accepted" | "done" | "failed" | "expired"
  | "probably_done" | "not_confirmed";

export interface Command {
  id: string;
  computerId: string;
  type: CommandType;
  params: { pid?: number; name?: string; created?: string } | null;
  status: CommandStatus;
  created: string;
  expires: string;
  finished: string | null;
  user: string;
  /** Status changes in order, for the lifecycle view. */
  history: { status: CommandStatus; at: string; note: string }[];
  result: string;
}

export interface ServerInfo {
  model: string;
  hostname: string;
  ip: string;
  os: string;
  version: string;
  uptimeSince: string;
  cpuTemp: number;
  cpuLoad: number;
  ramUsedMb: number;
  ramTotalMb: number;
  storage: { device: string; usedGb: number; totalGb: number };
  db: { engine: string; sizeMb: number; rawDays: number; tables: Record<string, number> };
  tls: { enabled: boolean; validUntil: string };
  network: string;
}

export interface Scenario {
  id: string;
  title: string;
  input: string;
  expected: string;
  requirement: string;
  /** Which part of the engine the scenario exercises. */
  kind: "analysis" | "command" | "connection" | "sensor";
}

export interface Settings {
  thresholds: { cpuIdleMin: number; ramAvailMin: number; diskLatencyMax: number; gpuTempMax: number; gpuClockDropPct: number };
  window: { samples: number; minMatches: number; maxMissing: number; sampleSeconds: number; gapEndsEventSeconds: number };
  commands: { expirySeconds: number; restartConfirmSeconds: number; shutdownWaitSeconds: number; wakeWaitSeconds: number };
  recommendation: { lookbackDays: number; minDays: number };
  processBufferSeconds: number;
  rawRetentionDays: number;
}

export interface DemoData {
  generatedAt: string;
  computers: Computer[];
  server: ServerInfo;
  history: Record<string, MetricPoint[]>; // hourly, last 30 days
  processes: Record<string, { topCpu: ProcessInfo[]; topRam: ProcessInfo[] }>;
  events: PerfEvent[];
  recommendations: Recommendation[];
  commands: Command[];
  scenarios: Scenario[];
  settings: Settings;
  user: { username: string; displayName: string; email: string; role: "admin" };
}
