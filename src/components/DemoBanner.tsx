"use client";
import { useEffect, useState } from "react";

export function DemoBanner() {
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    fetch("/api/config").then((r) => r.json()).then((c) => setDemo(Boolean(c.demo))).catch(() => {});
  }, []);
  if (!demo) return null;
  return (
    <div className="bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">
      <b>Demo mode:</b> no Claude API key is set, so a scripted agent is used. It can&apos;t see photos (it reads your notes) and writes
      template letters. Set <code>ANTHROPIC_API_KEY</code> for the real agent.
    </div>
  );
}
