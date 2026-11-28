import { Activity, BookOpen, Cpu, FlaskConical, LayoutDashboard, Lightbulb, Power, Server, Settings, type LucideIcon } from "lucide-react";

export interface NavItem { href: string; label: string; icon: LucideIcon; key?: "events" | "recs" | "commands"; hint: string }

export const NAV: NavItem[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard, hint: "All computers and the server at a glance" },
  { href: "/computers", label: "Computers", icon: Cpu, hint: "Live metrics, history and processes" },
  { href: "/events", label: "Events", icon: Activity, key: "events", hint: "Possible performance problems" },
  { href: "/recommendations", label: "Recommendations", icon: Lightbulb, key: "recs", hint: "What to do, with the evidence" },
  { href: "/control", label: "Control", icon: Power, key: "commands", hint: "Wake, restart, shut down, end processes" },
  { href: "/lab", label: "Lab", icon: FlaskConical, hint: "Run the test scenarios" },
  { href: "/server", label: "Raspberry Pi", icon: Server, hint: "Server, database and storage" },
  { href: "/settings", label: "Settings", icon: Settings, hint: "Thresholds, computers, account" },
  { href: "/guide", label: "Setup guide", icon: BookOpen, hint: "Install Seeker step by step" },
];
