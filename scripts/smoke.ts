// Smoke test of the interactive flows against the real store and engine (no browser).
// Run: npx tsx scripts/smoke.ts
import { useSeeker } from "../src/store/seeker";

const S = () => useSeeker.getState();
const pc = (id: string) => S().computers.find((c) => c.id === id)!;
const cmd = (id: string | null) => S().commands.find((c) => c.id === id)!;
const run = (seconds: number) => { for (let i = 0; i < seconds; i++) S().tick(1000); };
let failures = 0;
const check = (name: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); if (!ok) failures++; };

S().init();
check("init: 4 computers, 17 events", S().computers.length === 4 && S().events.length === 17);
check("back-filled live samples", S().live["kelsier-desktop"].samples.length === 36);

// 1. Sazed's Teams leak produces a live RAM event and a 'restart the growing process' recommendation.
S().setSpeed(60);
const before = S().events.length;
for (let i = 0; i < 40 && S().events.length === before; i++) run(1);
const ev = S().events.find((e) => e.id.startsWith("ev-L") && e.computerId === "sazed-laptop");
check("leak -> live RAM event on SAZED-LAPTOP", !!ev, ev ? `start ${ev.start.slice(11, 19)}, window ${ev.window?.filter(Boolean).length}/12` : "");
const liveRec = S().recommendations.find((r) => r.id.startsWith("rec-L") && r.computerId === "sazed-laptop");
const oldRec = S().recommendations.find((r) => r.id === "rec-002");
check("recommendation: row 1 (growing process)", !!liveRec || !!oldRec, liveRec ? liveRec.title : "covered by existing rec-002 (no duplicate within 24 h)");

// 2. End ms-teams.exe: PID + name + creation time must match.
S().setSpeed(1);
const teams = S().live["sazed-laptop"].procs.topRam.find((p) => p.name === "ms-teams.exe")!;
const ramBefore = S().live["sazed-laptop"].base.ramAvail as number;
const k = S().issueCommand("sazed-laptop", "kill_process", { pid: teams.pid, name: teams.name, created: teams.created });
run(8);
check("kill_process -> done", cmd(k).status === "done", cmd(k).history.map((h) => h.status).join(" > "));
check("RAM freed after ending Teams", (S().live["sazed-laptop"].base.ramAvail as number) > ramBefore + 10, `${ramBefore.toFixed(1)}% -> ${(S().live["sazed-laptop"].base.ramAvail as number).toFixed(1)}%`);
const wrong = S().issueCommand("sazed-laptop", "kill_process", { pid: teams.pid, name: teams.name, created: "2020-01-01T00:00:00.000Z" });
run(8);
check("kill with reused PID / wrong creation time -> failed", cmd(wrong).status === "failed", cmd(wrong).history.at(-1)?.note);

// 3. Wake MEDIA-SERVER.
const w = S().issueCommand("media-server", "wake");
run(45);
check("wake -> MEDIA-SERVER online", pc("media-server").status === "online");
check("wake command -> done", cmd(w).status === "done", cmd(w).history.map((h) => h.status).join(" > "));

// 4. Restart OFFICE-PC: accepted, offline, back with a new boot time.
const bootBefore = pc("office-pc").bootTime;
const r = S().issueCommand("office-pc", "restart");
run(8);
check("restart -> accepted and offline", cmd(r).status === "accepted" && pc("office-pc").status === "offline");
run(100);
check("restart -> done with new boot_time", cmd(r).status === "done" && pc("office-pc").bootTime !== bootBefore, cmd(r).history.map((h) => h.status).join(" > "));

// 5. Shut down KELSIER-DESKTOP: probably done after 5 minutes of silence.
const sd = S().issueCommand("kelsier-desktop", "shutdown");
S().setSpeed(10);
run(40);
check("shutdown -> probably done, offline", cmd(sd).status === "probably_done" && pc("kelsier-desktop").status === "offline", cmd(sd).history.map((h) => h.status).join(" > "));

// 6. Expired: a command for an offline computer is never executed.
const ex = S().issueCommand("kelsier-desktop", "restart");
run(20);
check("command to offline PC -> expired", cmd(ex).status === "expired");

// 7. Injected disconnect closes a running event as incomplete.
S().setSpeed(1);
S().inject("office-pc", "ram-shortage", 120);
run(70);
const offEv = S().events.find((e) => e.computerId === "office-pc" && e.rule === "RAM" && e.end === null);
check("injected RAM shortage -> active event", !!offEv);
S().inject("office-pc", "disconnect", 180);
run(80);
check("disconnect -> no-connection status", pc("office-pc").status === "no-connection");
const closed = S().events.find((e) => e.id === offEv?.id);
check("disconnect > 1 min -> event incomplete", !!closed && closed.complete === false && closed.end !== null);

console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
