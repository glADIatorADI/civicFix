"use client";
import { useEffect, useMemo, useState } from "react";
import kb from "@/lib/kb/authorities.json";
import type { Pin } from "@/lib/pins";
import { MapView } from "./MapView";

const COLORS: Record<string, string> = {
  pothole: "#d97706", garbage: "#65a30d", streetlight: "#eab308", water_leak: "#0284c7", sewage: "#7c3aed",
  waterlogging: "#0ea5e9", open_manhole: "#dc2626", electrical_hazard: "#dc2626", fallen_tree: "#15803d",
};

export function CommunityMap() {
  const [pins, setPins] = useState<Pin[] | null>(null);
  const [store, setStore] = useState("");
  useEffect(() => {
    fetch("/api/pins").then((r) => r.json()).then((j) => { setPins(j.pins); setStore(j.store); }).catch(() => setPins([]));
  }, []);
  const markers = useMemo(
    () => (pins ?? []).map((p) => ({
      lat: p.lat, lon: p.lon, color: p.status === "resolved" ? "#9ca3af" : (COLORS[p.category] ?? "#0b8a5b"),
      popup: `${p.title} (${p.status}, ${p.created_at.slice(0, 10)})`,
    })),
    [pins],
  );
  const open = (pins ?? []).filter((p) => p.status === "open").length;
  const cats = kb.categories as Record<string, { label: string }>;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Community map</h1>
      <p className="text-sm text-black/60">
        Every report made with CivicFix, anonymously: just the issue type and location, with no names, photos or letters. Grey pins are fixed.
      </p>
      <div className="card p-2"><MapView className="h-[60vh]" markers={markers} /></div>
      <p className="text-sm">{pins === null ? "Loading…" : `${open} open · ${pins.length - open} resolved`}</p>
      <div className="flex flex-wrap gap-2 text-xs">
        {Object.entries(COLORS).map(([k, c]) => (
          <span key={k} className="flex items-center gap-1"><span className="h-3 w-3 rounded-full" style={{ background: c }} />{cats[k]?.label}</span>
        ))}
      </div>
      {store === "memory" && <p className="text-xs text-black/40">This server keeps the map in memory (no database configured), so it resets on restart.</p>}
    </div>
  );
}
