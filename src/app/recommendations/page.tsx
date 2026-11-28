"use client";
import { Lightbulb } from "lucide-react";
import { useMemo, useState } from "react";
import { RecommendationCard } from "@/components/domain";
import { Empty, PageHeader, Panel, Tabs } from "@/components/ui";
import { useSeeker } from "@/store/seeker";

export default function RecommendationsPage() {
  const recs = useSeeker((s) => s.recommendations);
  const settings = useSeeker((s) => s.settings);
  const [tab, setTab] = useState<"open" | "dismissed">("open");
  const list = useMemo(() => recs.filter((r) => (tab === "open" ? r.state !== "dismissed" : r.state === "dismissed")).sort((a, b) => (a.state === "new" ? -1 : 0) - (b.state === "new" ? -1 : 0) || b.date.localeCompare(a.date)), [recs, tab]);

  return (
    <>
      <PageHeader kicker="// based on your own data" title="Recommendations">
        <Tabs value={tab} onChange={setTab} options={[{ value: "open", label: `Open (${recs.filter((r) => r.state !== "dismissed").length})` }, { value: "dismissed", label: "Dismissed" }]} />
      </PageHeader>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          {list.length === 0 ? <div className="panel"><Empty icon={<Lightbulb size={20} />} title={tab === "open" ? "No open recommendations" : "Nothing dismissed"} /></div> : list.map((r) => <RecommendationCard key={r.id} r={r} />)}
        </div>
        <Panel title="How recommendations are made" icon={<Lightbulb size={14} />} className="h-fit xl:sticky xl:top-20">
          <ol className="space-y-3 text-sm text-dim">
            <li><span className="font-mono text-bronze">1.</span> A single event never creates a recommendation.</li>
            <li><span className="font-mono text-bronze">2.</span> Seeker checks how often the same probable cause repeats (last {settings?.recommendation.lookbackDays ?? 7} days) and which processes were active.</li>
            <li><span className="font-mono text-bronze">3.</span> For memory, the table rows are checked in order and the first match wins:</li>
          </ol>
          <div className="mt-3 space-y-1.5 font-mono text-[11.5px]">
            {[
              ["1", "one process keeps growing", "check or restart it"],
              ["2", "only with many programs open", "close programs"],
              ["3", `≥ ${settings?.recommendation.minDays ?? 3} of ${settings?.recommendation.lookbackDays ?? 7} days + swap occupied`, "consider more RAM"],
              ["4", "anything else (e.g. one game)", "no recommendation"],
            ].map(([n, c, r]) => (
              <div key={n} className="rounded-lg border border-line bg-ink p-2"><span className="text-bronze">{n}</span> <span className="text-dim">{c}</span><div className="pl-3 text-mute">→ {r}</div></div>
            ))}
          </div>
          <p className="mt-3 text-xs text-mute">Cheaper fixes come before a hardware upgrade. Every recommendation shows the events and processes it is based on, so you can check it yourself.</p>
        </Panel>
      </div>
    </>
  );
}
