"use client";
import type { AgentEvent } from "@/lib/types";

const TOOL_LABEL: Record<string, string> = {
  reverse_geocode: "📍 Find the address",
  find_nearby_reports: "🔎 Check for duplicate reports",
  find_authority: "🏛️ Find the right department",
  submit_case: "📝 Write the complaint",
  reject_report: "🚫 Not a civic issue",
  get_escalation_step: "🪜 Look up the next authority",
  submit_escalation: "✉️ Draft the letter",
};

export function AgentTrace({ events, running }: { events: AgentEvent[]; running: boolean }) {
  const shown = events.filter((e) => e.type === "tool" || e.type === "thought" || e.type === "error" || e.type === "status");
  if (!shown.length && !running) return null;
  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-black/50">
        {running && <span className="h-2 w-2 animate-pulse rounded-full bg-brand-500" />}
        Agent at work
      </div>
      <ol className="space-y-2 text-sm">
        {shown.map((e, i) => {
          if (e.type === "thought") return <li key={i} className="italic text-black/50">{e.text}</li>;
          if (e.type === "status") return <li key={i} className="text-black/60">{e.text}</li>;
          if (e.type === "error") return <li key={i} className="rounded-lg bg-red-50 p-2 text-red-700">⚠️ {e.message}</li>;
          if (e.type === "tool")
            return (
              <li key={i} className="flex flex-col rounded-lg bg-paper px-3 py-2">
                <span className="font-medium">{TOOL_LABEL[e.name] ?? e.name}</span>
                <span className="text-black/60">{e.summary}</span>
              </li>
            );
          return null;
        })}
        {running && <li className="text-black/40">Thinking…</li>}
      </ol>
    </div>
  );
}
