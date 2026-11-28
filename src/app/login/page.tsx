"use client";
import { ArrowRight, Lock, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogoMark } from "@/components/shell/Logo";
import { Button } from "@/components/ui";
import { useSeeker } from "@/store/seeker";

/** Demo sign-in: any password works; nothing leaves the browser. */
export default function LoginPage() {
  const login = useSeeker((s) => s.login);
  const router = useRouter();
  const [user, setUser] = useState("vin");
  const [pass, setPass] = useState("demo-password");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user.trim() || !pass) { setError("Enter a username and password."); return; }
    setBusy(true); setError("");
    setTimeout(() => { login(user.trim()); router.replace("/"); }, 700); // mimics the Argon2id check
  };

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm animate-slide-up">
        <div className="mb-6 flex flex-col items-center text-center">
          <LogoMark size={52} />
          <div className="glow-bronze mt-4 font-mono text-2xl font-semibold tracking-[0.35em] text-bronze-2">SEEKER</div>
          <div className="mt-1 font-mono text-[11px] tracking-[0.2em] text-mute">seeker-pi · 192.168.1.10</div>
        </div>
        <form onSubmit={submit} className="panel brackets space-y-4 p-6">
          <div className="font-mono text-xs text-mute"><span className="text-bronze">$</span> authenticate --local</div>
          <label className="block"><span className="text-xs text-dim">Username</span>
            <input value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" className="mt-1 h-10 w-full rounded-lg border border-line bg-ink px-3 font-mono text-sm outline-none focus:border-bronze/60" /></label>
          <label className="block"><span className="text-xs text-dim">Password</span>
            <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" className="mt-1 h-10 w-full rounded-lg border border-line bg-ink px-3 font-mono text-sm outline-none focus:border-bronze/60" /></label>
          {error && <div className="text-xs text-crit">{error}</div>}
          <Button type="submit" variant="primary" className="w-full" disabled={busy}>{busy ? <><Lock size={14} className="animate-pulse" />Verifying…</> : <>Sign in <ArrowRight size={14} /></>}</Button>
          <div className="flex items-start gap-2 rounded-lg border border-line bg-ink p-2.5 text-[11px] text-mute"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-ok" />Demo mode: any password works and nothing leaves your browser. In the real system the password is checked against an Argon2id hash over HTTPS.</div>
        </form>
      </div>
    </div>
  );
}
