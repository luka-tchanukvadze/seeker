// Generates the Seeker demo data (src/data/*.json) with a fixed seed, so the output is the same on
// every run. Each computer follows a scripted "story" that matches the thesis model:
//   KELSIER-DESKTOP  repeated evening RAM shortage (4 of the last 7 days, swap occupied) + one GPU overheating
//   SAZED-LAPTOP   Teams.exe memory leak (one growing process)
//   OFFICE-PC     slow HDD every weekday during the antivirus scan; CPU temperature sensor unavailable
//   MEDIA-SERVER  shut down two days ago (offline), Wake-on-LAN target
// Run: node scripts/generate-data.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data");
mkdirSync(OUT, { recursive: true });

// Fixed "now" of the dataset. The app shifts all timestamps so this moment becomes the real current time.
const NOW = Date.parse("2026-11-28T16:00:00Z"); // 20:00 in Tbilisi (UTC+4)
const H = 3600e3, M = 60e3, D = 24 * H;
const TZ = 4; // Tbilisi offset used for the daily rhythm of the stories

// Seeded PRNG (mulberry32), so the JSON never changes between runs.
let seed = 20261128;
function rnd() {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a, b) => a + (b - a) * rnd();
const r1 = (x) => Math.round(x * 10) / 10;
const iso = (ms) => new Date(ms).toISOString();
const localHour = (ms) => (new Date(ms).getUTCHours() + TZ) % 24;
const localDay = (ms) => new Date(ms + TZ * H).getUTCDay(); // 0 = Sunday
const daysAgo = (ms) => Math.floor((NOW + TZ * H - (ms + TZ * H)) / D + (localHour(NOW) < localHour(ms) ? 1 : 0));
const dayStart = (n) => { // local midnight of the day n days ago, as UTC ms
  const local = NOW + TZ * H; const midnight = local - (local % D); return midnight - n * D - TZ * H;
};
const at = (n, h, m = 0) => dayStart(n) + h * H + m * M; // n days ago at local h:m

const EMPTY = { cpu: null, ramAvail: null, swap: null, diskRead: null, diskWrite: null, netIn: null, netOut: null, cpuTemp: null, gpuUtil: null, gpuTemp: null, gpuClock: null, gpuMem: null };

// ---------------------------------------------------------------- computers
const computers = [
  {
    id: "kelsier-desktop", name: "KELSIER-DESKTOP", owner: "Kelsier", os: "Windows 11 Pro 24H2", profile: "gaming-ai",
    ip: "192.168.1.20", mac: "9C:6B:00:2A:41:7E",
    cpu: { model: "AMD Ryzen 7 7700X", cores: 8, threads: 16 }, ramGb: 16,
    disk: { model: "Samsung 980 PRO 1TB", type: "NVMe SSD", sizeGb: 1000 },
    gpu: { model: "NVIDIA GeForce RTX 4070", vramGb: 12 },
    wol: { supported: true, states: ["S3", "S4", "S5"], note: "BIOS allows wake from full shutdown (S5)." },
    status: "online", lastSeen: iso(NOW - 3e3), bootTime: iso(at(0, 10, 12)), agentVersion: "0.9.0",
    tokenHint: "…7f3a", unavailable: [],
  },
  {
    id: "sazed-laptop", name: "SAZED-LAPTOP", owner: "Sazed", os: "Windows 11 Home 24H2", profile: "office-dev",
    ip: "192.168.1.31", mac: "3C:22:FB:9A:10:C4",
    cpu: { model: "Intel Core i7-1255U", cores: 10, threads: 12 }, ramGb: 16,
    disk: { model: "WD SN740 512GB", type: "NVMe SSD", sizeGb: 512 },
    gpu: null,
    wol: { supported: false, states: [], note: "Wi-Fi only: Wake-on-LAN is not available on this laptop." },
    status: "online", lastSeen: iso(NOW - 4e3), bootTime: iso(at(0, 9, 3)), agentVersion: "0.9.0",
    tokenHint: "…c21d", unavailable: ["gpuUtil", "gpuTemp", "gpuClock", "gpuMem"],
  },
  {
    id: "office-pc", name: "OFFICE-PC", owner: "Office", os: "Windows 10 Pro 22H2", profile: "office",
    ip: "192.168.1.42", mac: "D8:BB:C1:05:77:21",
    cpu: { model: "Intel Core i5-8400", cores: 6, threads: 6 }, ramGb: 8,
    disk: { model: "Seagate Barracuda 1TB", type: "HDD", sizeGb: 1000 },
    gpu: null,
    wol: { supported: true, states: ["S3", "S4"], note: "Wakes from sleep and hibernation only; fast startup blocks wake from shutdown." },
    status: "online", lastSeen: iso(NOW - 2e3), bootTime: iso(at(1, 8, 41)), agentVersion: "0.9.0",
    tokenHint: "…0be9", unavailable: ["cpuTemp", "gpuUtil", "gpuTemp", "gpuClock", "gpuMem"],
  },
  {
    id: "media-server", name: "MEDIA-SERVER", owner: "Home", os: "Ubuntu 24.04 LTS", profile: "office",
    ip: "192.168.1.50", mac: "A8:A1:59:3E:2B:90",
    cpu: { model: "Intel N100", cores: 4, threads: 4 }, ramGb: 16,
    disk: { model: "Crucial P3 2TB", type: "NVMe SSD", sizeGb: 2000 },
    gpu: null,
    wol: { supported: true, states: ["S3", "S4", "S5"], note: "Wired Ethernet; wake from shutdown enabled in BIOS." },
    status: "offline", lastSeen: iso(at(2, 23, 31)), bootTime: iso(at(9, 7, 55)), agentVersion: "0.9.0",
    tokenHint: "…94e2", unavailable: ["gpuUtil", "gpuTemp", "gpuClock", "gpuMem"],
  },
];

// ---------------------------------------------------------------- stories
const kelsierShortageDays = [1, 2, 4, 6]; // 4 of the last 7 days (thesis Table: RAM row 3)
const isWeekday = (ms) => { const d = localDay(ms); return d >= 1 && d <= 5; };

function kelsierPoint(t) {
  const h = localHour(t), n = daysAgo(t);
  if (h >= 2 && h < 10) return null; // PC is off at night
  const evening = h >= 19 || h < 2;
  const p = {
    cpu: between(12, 32), ramAvail: between(30, 46), swap: between(8, 18),
    diskRead: between(0.6, 3), diskWrite: between(0.8, 4), netIn: between(60, 900), netOut: between(20, 160),
    cpuTemp: between(44, 62), gpuUtil: between(4, 25), gpuTemp: between(38, 52), gpuClock: between(210, 600), gpuMem: between(15, 32),
  };
  if (evening) Object.assign(p, { cpu: between(28, 48), ramAvail: between(18, 30), gpuUtil: between(20, 55), gpuTemp: between(55, 68), gpuClock: between(2400, 2610), gpuMem: between(35, 60) });
  if (n <= 6 && kelsierShortageDays.includes(n) && (h >= 19 && h <= 23)) {
    Object.assign(p, { cpu: between(42, 64), ramAvail: between(4, 8), swap: between(45, 60), diskWrite: between(4, 9), gpuMem: between(70, 88) });
  }
  if (n === 2 && h === 22) Object.assign(p, { gpuUtil: between(94, 99), gpuTemp: between(86, 88), gpuClock: between(1800, 1880) });
  return p;
}

function sazedPoint(t) {
  const h = localHour(t), n = daysAgo(t);
  const today = n === 0;
  if (!isWeekday(t) && !today) return null;
  if (h < 9 || h > (today ? 20 : 18)) return null;
  const p = {
    cpu: between(8, 30), ramAvail: between(38, 52), swap: between(6, 14),
    diskRead: between(0.4, 2), diskWrite: between(0.5, 3), netIn: between(40, 500), netOut: between(15, 220),
    cpuTemp: between(48, 70), gpuUtil: null, gpuTemp: null, gpuClock: null, gpuMem: null,
  };
  // Teams.exe leak: available RAM falls through the working day.
  if (n === 1 || n === 5 || today) {
    const progress = Math.min(1, (h - 9) / (today ? 11 : 8.5));
    p.ramAvail = 48 - progress * (today ? 30 : 42) + between(-1.5, 1.5);
    p.swap = 8 + progress * 30;
  }
  return p;
}

function officePoint(t) {
  const h = localHour(t), n = daysAgo(t);
  const workday = isWeekday(t);
  const forgottenOn = (n === 1 && h > 18) || n === 0; // left on since Friday evening: an energy-waste example
  if (!(workday && h >= 8 && h <= 18) && !forgottenOn) return null;
  const p = {
    cpu: between(6, 26), ramAvail: between(22, 36), swap: between(12, 24),
    diskRead: between(8, 16), diskWrite: between(9, 18), netIn: between(20, 300), netOut: between(10, 120),
    cpuTemp: null, gpuUtil: null, gpuTemp: null, gpuClock: null, gpuMem: null,
  };
  if (forgottenOn) Object.assign(p, { cpu: between(1, 4), diskRead: between(2, 6), diskWrite: between(2, 6), netIn: between(1, 8), netOut: between(1, 4) });
  if (workday && h === 9) Object.assign(p, { cpu: between(28, 40), diskRead: between(34, 58), diskWrite: between(30, 47) });
  return p;
}

function mediaPoint(t) {
  if (t > at(2, 23, 31)) return null; // shut down two days ago
  const h = localHour(t);
  const p = {
    cpu: between(3, 12), ramAvail: between(55, 70), swap: between(0, 3),
    diskRead: between(0.3, 1.5), diskWrite: between(0.4, 2), netIn: between(5, 90), netOut: between(10, 400),
    cpuTemp: between(38, 50), gpuUtil: null, gpuTemp: null, gpuClock: null, gpuMem: null,
  };
  if (h >= 20 && h <= 23) Object.assign(p, { cpu: between(55, 82), cpuTemp: between(58, 71), netOut: between(2500, 6000) });
  return p;
}

const story = { "kelsier-desktop": kelsierPoint, "sazed-laptop": sazedPoint, "office-pc": officePoint, "media-server": mediaPoint };

// ---------------------------------------------------------------- hourly history, 30 days
// Stored column-wise (one array per metric) to keep the file small; the app expands it to points.
const history = {};
const pointsOf = {}; // object form, used below for the server statistics
for (const c of computers) {
  const series = Object.fromEntries(Object.keys(EMPTY).map((k) => [k, []]));
  const pts = [];
  for (let i = 719; i >= 0; i--) {
    const t = NOW - i * H;
    const raw = story[c.id](t);
    const point = { ...EMPTY };
    if (raw) for (const [k, v] of Object.entries(raw)) point[k] = v === null || c.unavailable.includes(k) ? null : r1(v);
    for (const k of Object.keys(EMPTY)) series[k].push(point[k]);
    pts.push({ t, ...point });
  }
  history[c.id] = { start: iso(NOW - 719 * H), stepMs: H, series };
  pointsOf[c.id] = pts;
}

// ---------------------------------------------------------------- current processes (top 5 by CPU and by RAM)
const proc = (pid, name, createdMs, cpu, rssMb) => ({ pid, name, created: iso(createdMs), cpu, rssMb });
const processes = {
  "kelsier-desktop": {
    topCpu: [proc(14220, "chrome.exe", at(0, 10, 15), 17.8, 3920), proc(9912, "code.exe", at(0, 11, 2), 9.4, 2140), proc(20114, "ollama.exe", at(0, 18, 40), 6.1, 5230), proc(1268, "dwm.exe", at(0, 10, 12), 2.9, 180), proc(17788, "Discord.exe", at(0, 10, 20), 1.7, 610)],
    topRam: [proc(20114, "ollama.exe", at(0, 18, 40), 6.1, 5230), proc(14220, "chrome.exe", at(0, 10, 15), 17.8, 3920), proc(9912, "code.exe", at(0, 11, 2), 9.4, 2140), proc(17788, "Discord.exe", at(0, 10, 20), 1.7, 610), proc(6604, "Spotify.exe", at(0, 10, 25), 0.6, 420)],
  },
  "sazed-laptop": {
    topCpu: [proc(8812, "ms-teams.exe", at(0, 9, 5), 11.2, 2960), proc(4410, "chrome.exe", at(0, 9, 10), 8.7, 1810), proc(7730, "idea64.exe", at(0, 9, 40), 6.3, 1450), proc(2290, "MsMpEng.exe", at(0, 9, 3), 1.9, 310), proc(3016, "explorer.exe", at(0, 9, 3), 0.8, 140)],
    topRam: [proc(8812, "ms-teams.exe", at(0, 9, 5), 11.2, 2960), proc(4410, "chrome.exe", at(0, 9, 10), 8.7, 1810), proc(7730, "idea64.exe", at(0, 9, 40), 6.3, 1450), proc(2290, "MsMpEng.exe", at(0, 9, 3), 1.9, 310), proc(5102, "OUTLOOK.EXE", at(0, 9, 12), 0.4, 290)],
  },
  "office-pc": {
    topCpu: [proc(3120, "MsMpEng.exe", at(1, 8, 41), 1.4, 360), proc(4480, "OUTLOOK.EXE", at(1, 8, 50), 0.6, 410), proc(2896, "explorer.exe", at(1, 8, 41), 0.3, 120), proc(6012, "EXCEL.EXE", at(1, 11, 5), 0.2, 260), proc(1180, "svchost.exe", at(1, 8, 41), 0.2, 95)],
    topRam: [proc(4480, "OUTLOOK.EXE", at(1, 8, 50), 0.6, 410), proc(3120, "MsMpEng.exe", at(1, 8, 41), 1.4, 360), proc(6012, "EXCEL.EXE", at(1, 11, 5), 0.2, 260), proc(2896, "explorer.exe", at(1, 8, 41), 0.3, 120), proc(1180, "svchost.exe", at(1, 8, 41), 0.2, 95)],
  },
  "media-server": { topCpu: [], topRam: [] },
};

// ---------------------------------------------------------------- events
const events = [];
let ev = 0;
const addEvent = (computerId, rule, start, end, complete, peak, cause, procs) =>
  events.push({ id: `ev-${String(++ev).padStart(3, "0")}`, computerId, rule, start: iso(start), end: end === null ? null : iso(end), complete, peak, cause, processes: procs });

const kelsierRamProcs = [
  { pid: 20114, name: "ollama.exe", cpu: 7.2, rssMb: 5210 },
  { pid: 14220, name: "chrome.exe", cpu: 15.9, rssMb: 3870 },
  { pid: 9912, name: "code.exe", cpu: 8.8, rssMb: 2090 },
  { pid: 17788, name: "Discord.exe", cpu: 1.5, rssMb: 600 },
  { pid: 6604, name: "Spotify.exe", cpu: 0.5, rssMb: 410 },
];
const kelsierWindows = { 1: [19, 52, 22, 41, true, 4.6], 2: [20, 14, 23, 6, true, 4.1], 4: [19, 38, 21, 57, true, 5.3], 6: [20, 31, 23, 58, false, 6.2] };
for (const n of [6, 4, 2, 1]) {
  const [sh, sm, eh, em, complete, peak] = kelsierWindows[n];
  addEvent("kelsier-desktop", "RAM", at(n, sh, sm), at(n, eh, em), complete, { metric: "ramAvail", value: peak, unit: "%" },
    complete ? "Possible memory shortage: available RAM stayed under 10% while the usual work programs were open."
             : "Possible memory shortage. The event ended early because the data stopped for over a minute (PC was shut down).",
    kelsierRamProcs);
}
addEvent("kelsier-desktop", "GPU", at(2, 22, 10), at(2, 22, 48), true, { metric: "gpuTemp", value: 88, unit: "°C" },
  "Possible GPU overheating: 88 °C under full load while the clock dropped from about 2610 to 1830 MHz.",
  [{ pid: 25541, name: "Cyberpunk2077.exe", cpu: 31.4, rssMb: 6840 }, { pid: 20114, name: "ollama.exe", cpu: 2.1, rssMb: 1210 }]);

addEvent("sazed-laptop", "RAM", at(5, 15, 22), at(5, 16, 31), true, { metric: "ramAvail", value: 7.2, unit: "%" },
  "Possible memory shortage: one process (ms-teams.exe) kept growing through the day.",
  [{ pid: 7104, name: "ms-teams.exe", cpu: 9.8, rssMb: 3720 }, { pid: 4410, name: "chrome.exe", cpu: 6.2, rssMb: 1650 }, { pid: 7730, name: "idea64.exe", cpu: 4.4, rssMb: 1380 }]);
addEvent("sazed-laptop", "RAM", at(1, 16, 40), at(1, 17, 55), true, { metric: "ramAvail", value: 5.8, unit: "%" },
  "Possible memory shortage: ms-teams.exe grew from about 0.6 GB to 4.1 GB in 8 hours.",
  [{ pid: 6630, name: "ms-teams.exe", cpu: 12.1, rssMb: 4110 }, { pid: 4410, name: "chrome.exe", cpu: 7.0, rssMb: 1790 }, { pid: 7730, name: "idea64.exe", cpu: 5.2, rssMb: 1420 }]);

for (let n = 13; n >= 0; n--) {
  const start = at(n, 9, 4 + Math.floor(between(0, 9)));
  if (!isWeekday(start)) continue;
  const peak = r1(between(38, 58));
  addEvent("office-pc", "DISK", start, start + between(38, 52) * M, true, { metric: "diskRead", value: peak, unit: "ms" },
    "Possible disk overload: read latency over 25 ms during the scheduled antivirus scan.",
    [{ pid: 3120, name: "MsMpEng.exe", cpu: r1(between(24, 37)), rssMb: 380 }, { pid: 4480, name: "OUTLOOK.EXE", cpu: 2.1, rssMb: 400 }]);
}
events.sort((a, b) => a.start.localeCompare(b.start));
const evIds = (pc, rule) => events.filter((e) => e.computerId === pc && e.rule === rule).map((e) => e.id);
const lastWeek = (ids) => ids.filter((id) => Date.parse(events.find((e) => e.id === id).start) >= NOW - 7 * D);

// ---------------------------------------------------------------- recommendations (RAM rows follow the thesis table, first match wins)
const recommendations = [
  {
    id: "rec-001", computerId: "kelsier-desktop", date: iso(at(1, 23, 0)), rule: "RAM", severity: "warning",
    title: "Consider adding more RAM",
    body: "On 4 of the last 7 days available memory stayed under 10% for over an hour in the evening, with the same work programs open and swap space 45-60% occupied. No single process kept growing.",
    action: "Consider upgrading from 16 GB to 32 GB. Before buying, check whether you need ollama.exe and Chrome open at the same time.",
    eventIds: lastWeek(evIds("kelsier-desktop", "RAM")),
    evidence: ["4 RAM events in 7 days (minimum 3)", "Swap occupied 45-60% during events", "Same programs each time: ollama.exe, chrome.exe, code.exe", "Largest process stable at about 5.2 GB"],
    trace: [
      { row: 1, condition: "One process uses a large share of memory and keeps growing", result: false, detail: "ollama.exe stays at about 5.2 GB; no steady growth." },
      { row: 2, condition: "Shortage appears only when many programs are open at once", result: false, detail: "The same 3-5 usual programs were open each time." },
      { row: 3, condition: "Shortage on usual programs on at least 3 of the last 7 days, and swap is occupied", result: true, detail: "4 of 7 days; swap 45-60% occupied." },
      { row: 4, condition: "Other cases (for example, only during occasional demanding work)", result: false, detail: "Not reached: an earlier row matched." },
    ],
    state: "new",
  },
  {
    id: "rec-002", computerId: "sazed-laptop", date: iso(at(1, 18, 0)), rule: "RAM", severity: "warning",
    title: "Restart ms-teams.exe: it keeps growing",
    body: "ms-teams.exe grew from about 0.6 GB to 4.1 GB within one working day, and available memory fell under 10%. The same pattern happened 5 days ago and is starting again today.",
    action: "Restart Microsoft Teams once a day or update it. Adding RAM is not recommended: the problem is one growing process.",
    eventIds: evIds("sazed-laptop", "RAM"),
    evidence: ["ms-teams.exe: 0.6 GB → 4.1 GB in 8 h", "2 RAM events, both with the same growing process", "Other programs stable"],
    trace: [
      { row: 1, condition: "One process uses a large share of memory and keeps growing", result: true, detail: "ms-teams.exe grew about 7× during the day." },
      { row: 2, condition: "Shortage appears only when many programs are open at once", result: false, detail: "Not reached: row 1 matched." },
      { row: 3, condition: "Shortage on usual programs on at least 3 of the last 7 days, and swap is occupied", result: false, detail: "Not reached: row 1 matched." },
      { row: 4, condition: "Other cases", result: false, detail: "Not reached: row 1 matched." },
    ],
    state: "new",
  },
  {
    id: "rec-003", computerId: "kelsier-desktop", date: iso(at(2, 23, 0)), rule: "GPU", severity: "info",
    title: "Check the GPU cooling",
    body: "During a game the GPU reached 88 °C and lowered its clock from about 2610 MHz to 1830 MHz for 38 minutes. This points to possible overheating.",
    action: "Clean dust from the GPU and case fans and check the airflow. If it repeats, review the fan curve.",
    eventIds: evIds("kelsier-desktop", "GPU"),
    evidence: ["Peak 88 °C at 94-99% load", "Clock dropped by about 30%", "1 event in 30 days"],
    trace: [], state: "seen",
  },
  {
    id: "rec-004", computerId: "office-pc", date: iso(at(0, 10, 0)), rule: "DISK", severity: "info",
    title: "Move the antivirus scan out of work hours",
    body: "Every weekday at about 09:00 the hard disk read latency rises to 38-58 ms (warning level is 25 ms) while MsMpEng.exe scans files.",
    action: "Schedule the Microsoft Defender scan for the lunch break or after work. If the disk stays slow at other times, consider replacing the HDD with an SSD.",
    eventIds: evIds("office-pc", "DISK"),
    evidence: [`${evIds("office-pc", "DISK").length} disk events in 14 days, all around 09:00`, "MsMpEng.exe active in every event", "Disk type: HDD"],
    trace: [], state: "new",
  },
];

// ---------------------------------------------------------------- command log (every status of the thesis model appears once)
const cmd = (id, computerId, type, params, created, steps, result) => {
  const last = steps[steps.length - 1];
  return {
    id, computerId, type, params, status: last[0], created: iso(created), expires: iso(created + 120e3),
    finished: ["done", "failed", "expired", "probably_done", "not_confirmed"].includes(last[0]) ? iso(created + last[1] * 1e3) : null,
    user: "vin", history: steps.map(([status, s, note]) => ({ status, at: iso(created + s * 1e3), note })), result,
  };
};
const commands = [
  cmd("c-0001", "kelsier-desktop", "shutdown", null, at(6, 23, 40), [["pending", 0, "Created after confirmation"], ["expired", 120, "Agent did not ask for commands within 2 minutes"]], "Not executed: the command expired."),
  cmd("c-0002", "kelsier-desktop", "restart", null, at(5, 14, 2), [["pending", 0, "Created"], ["sent", 4, "Delivered in the agent's response"], ["accepted", 6, "Agent accepted, restarting"], ["not_confirmed", 606, "No new boot_time within 10 minutes"]], "Restart could not be confirmed."),
  cmd("c-0003", "office-pc", "kill_process", { pid: 3120, name: "MsMpEng.exe", created: iso(at(4, 8, 39)) }, at(4, 9, 20), [["pending", 0, "Created after confirmation"], ["sent", 3, "Delivered"], ["failed", 5, "Access denied: protected process"]], "Failed: Windows protects this process."),
  cmd("c-0004", "office-pc", "restart", null, at(3, 13, 10), [["pending", 0, "Created"], ["sent", 2, "Delivered"], ["accepted", 3, "Agent accepted, restarting"], ["done", 148, "Agent reconnected with a new boot_time"]], "Restarted; back online after 2 min 25 s."),
  cmd("c-0005", "media-server", "shutdown", null, at(2, 23, 26), [["pending", 0, "Created after confirmation"], ["sent", 3, "Delivered"], ["accepted", 4, "Agent accepted, shutting down"], ["probably_done", 304, "Agent stopped sending data within 5 minutes"]], "Probably shut down (cannot be confirmed directly)."),
  cmd("c-0006", "media-server", "wake", null, at(1, 19, 5), [["pending", 0, "Magic packet sent to A8:A1:59:3E:2B:90"], ["not_confirmed", 300, "Agent did not reconnect within 5 minutes"]], "Start-up could not be confirmed. Is the Ethernet cable connected?"),
  cmd("c-0007", "sazed-laptop", "kill_process", { pid: 6630, name: "ms-teams.exe", created: iso(at(1, 9, 6)) }, at(1, 18, 2), [["pending", 0, "Created after confirmation"], ["sent", 4, "Delivered"], ["done", 5, "PID, name and creation time matched; process ended"]], "Process 6630 (ms-teams.exe) ended."),
];

// ---------------------------------------------------------------- lab scenarios (thesis test table and Appendix 3)
const scenarios = [
  { id: "normal", kind: "analysis", title: "Normal load", input: "CPU 5-30%, available RAM 40-60%, disk latency 1-5 ms", expected: "No event and no recommendation", requirement: "F3" },
  { id: "spike", kind: "analysis", title: "Short spike", input: "CPU 100% for 20 seconds, then normal load", expected: "No event (fewer than 10 of 12 samples match)", requirement: "F3" },
  { id: "ram-repeat", kind: "analysis", title: "Repeated memory shortage", input: "Available RAM 4-8% in work hours on 4 of 7 days; swap occupied", expected: "Events, then the 'consider more RAM' recommendation (row 3)", requirement: "F3, F4" },
  { id: "gaming", kind: "analysis", title: "Demanding but normal work", input: "One evening: available RAM 6-9% for a few minutes while gaming; other days normal", expected: "An event may appear, but no hardware upgrade recommendation", requirement: "F4" },
  { id: "gpu-sensor", kind: "sensor", title: "GPU temperature unavailable", input: "gpu.temp_c is always null (cpu_temp_c too, to test the display)", expected: "Shown as 'unavailable'; the GPU rule is not evaluated", requirement: "F8" },
  { id: "disconnect", kind: "connection", title: "Agent connection lost", input: "Measurements stop for 15 minutes", expected: "Status 'no connection'; the gap is visible in the history", requirement: "F6" },
  { id: "expired", kind: "command", title: "Command expires", input: "The agent asks for commands only after the 2-minute expiry", expected: "Not executed; status 'expired'", requirement: "N4" },
  { id: "lost-ack", kind: "command", title: "Confirmation lost", input: "The agent's 'done' report is lost once and resent", expected: "Not executed twice; the identical repeated report is ignored", requirement: "N4" },
  { id: "shutdown-fail", kind: "command", title: "Shutdown not confirmed", input: "After 'accepted', measurements continue for over 5 minutes", expected: "Status 'could not be confirmed'", requirement: "F5, N4" },
];

// ---------------------------------------------------------------- settings (values from the thesis)
const settings = {
  thresholds: { cpuIdleMin: 10, ramAvailMin: 10, diskLatencyMax: 25, gpuTempMax: 85, gpuClockDropPct: 15 },
  window: { samples: 12, minMatches: 10, maxMissing: 2, sampleSeconds: 5, gapEndsEventSeconds: 60 },
  commands: { expirySeconds: 120, restartConfirmSeconds: 600, shutdownWaitSeconds: 300, wakeWaitSeconds: 300 },
  recommendation: { lookbackDays: 7, minDays: 3 },
  processBufferSeconds: 120,
  rawRetentionDays: 7,
};

// ---------------------------------------------------------------- Raspberry Pi server
const onlineHours = Object.values(pointsOf).flat().filter((p) => p.cpu !== null).length;
const rawRows = Object.values(pointsOf).flat().filter((p) => p.cpu !== null && p.t >= NOW - 7 * D).length * 720;
const minuteRows = onlineHours * 60;
const server = {
  model: "Raspberry Pi 5 (8 GB)", hostname: "seeker-pi", ip: "192.168.1.10", os: "Raspberry Pi OS (64-bit)",
  version: "seeker-server 0.9.0 (demo)", uptimeSince: iso(NOW - 23 * D - 5 * H),
  cpuTemp: 51.2, cpuLoad: 7, ramUsedMb: 1240, ramTotalMb: 8192,
  storage: { device: "microSD 64 GB", usedGb: 9.7, totalGb: 58.2 },
  db: {
    engine: "SQLite", sizeMb: Math.round((rawRows * 200 + minuteRows * 600) / 1e6),
    rawDays: 7,
    tables: { users: 1, computers: computers.length, metrics: rawRows, metrics_minute: minuteRows, events: events.length, recommendations: recommendations.length, commands: commands.length },
  },
  tls: { enabled: true, validUntil: iso(NOW + 61 * D) },
  network: "Gigabit Ethernet",
};

// ---------------------------------------------------------------- write
const files = {
  "meta.json": { generatedAt: iso(NOW), user: { username: "vin", displayName: "Vin", email: "vin@seeker.local", role: "admin" } },
  "computers.json": computers, "server.json": server, "history.json": history, "processes.json": processes,
  "events.json": events, "recommendations.json": recommendations, "commands.json": commands,
  "scenarios.json": scenarios, "settings.json": settings,
};
// history.json is written compactly (it is the large one); the other files stay readable.
for (const [name, data] of Object.entries(files)) writeFileSync(join(OUT, name), JSON.stringify(data, null, name === "history.json" ? 0 : 1) + "\n");
console.log(`wrote ${Object.keys(files).length} files to src/data | events ${events.length}, recommendations ${recommendations.length}, commands ${commands.length}, history points ${Object.values(pointsOf).flat().length}`);
