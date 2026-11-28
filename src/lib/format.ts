import type { CommandStatus, ComputerStatus, Profile, RuleId } from "./types";

export function ago(iso: string | number, now: number): string {
  const t = typeof iso === "number" ? iso : Date.parse(iso);
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export function duration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min${s % 60 ? ` ${s % 60} s` : ""}`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ${m % 60} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

export const time = (iso: string | number) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export const timeSec = (iso: string | number) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
export const dateTime = (iso: string | number) => new Date(iso).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
export const day = (iso: string | number) => new Date(iso).toLocaleDateString([], { weekday: "short", day: "2-digit", month: "short" });

export const mb = (v: number) => (v >= 1024 ? `${(v / 1024).toFixed(1)} GB` : `${Math.round(v)} MB`);
export const kbps = (v: number) => (v >= 1024 ? `${(v / 1024).toFixed(1)} MB/s` : `${Math.round(v)} KB/s`);
export const num = (v: number | null | undefined, digits = 0) => (v === null || v === undefined ? "n/a" : v.toFixed(digits));

export const PROFILE_LABEL: Record<Profile, string> = { "gaming-ai": "Gaming & local AI", "office-dev": "Office & development", office: "Office" };

export const STATUS_TEXT: Record<ComputerStatus, string> = { online: "Online", offline: "Offline", "no-connection": "No connection" };
export const STATUS_LED: Record<ComputerStatus, string> = { online: "led-ok", offline: "led-off", "no-connection": "led-warn" };

export const RULE_COLOR: Record<RuleId, string> = { CPU: "text-info", RAM: "text-bronze-2", DISK: "text-violet", GPU: "text-crit" };

export const CMD_TONE: Record<CommandStatus, "ok" | "warn" | "crit" | "info" | "mute"> = {
  pending: "mute", sent: "info", accepted: "info", done: "ok", failed: "crit", expired: "warn", probably_done: "ok", not_confirmed: "warn",
};

/** Tone for a metric value: used for bars and numbers. */
export function tone(metric: "cpu" | "ramAvail" | "disk" | "temp" | "gpuTemp", v: number | null): "ok" | "warn" | "crit" | "mute" {
  if (v === null) return "mute";
  switch (metric) {
    case "cpu": return v > 90 ? "crit" : v > 70 ? "warn" : "ok";
    case "ramAvail": return v < 10 ? "crit" : v < 20 ? "warn" : "ok";
    case "disk": return v > 50 ? "crit" : v > 25 ? "warn" : "ok";
    case "temp": return v > 90 ? "crit" : v > 80 ? "warn" : "ok";
    case "gpuTemp": return v > 85 ? "crit" : v > 78 ? "warn" : "ok";
  }
}
