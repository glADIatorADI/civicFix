"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import kb from "@/lib/kb/authorities.json";
import { preparePhoto, readGps } from "@/lib/client/image";
import { casesStore } from "@/lib/client/store";
import { streamAgent } from "@/lib/client/stream";
import { LANGUAGES, type AgentEvent, type Language } from "@/lib/types";
import { AgentTrace } from "./AgentTrace";
import { MapView } from "./MapView";

type Pt = { lat: number; lon: number };

export function ReportForm() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<{ base64: string; thumb: string; preview: string } | null>(null);
  const [loc, setLoc] = useState<Pt | null>(null);
  const [locSource, setLocSource] = useState<"" | "photo" | "device" | "map">("");
  const [locMsg, setLocMsg] = useState("");
  const [address, setAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [notes, setNotes] = useState("");
  const [hint, setHint] = useState("");
  const [language, setLanguage] = useState<Language>("English");
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [rejected, setRejected] = useState("");

  async function onPhoto(file?: File) {
    if (!file) return;
    setPhoto(null);
    const [gps, prepared] = await Promise.all([readGps(file), preparePhoto(file)]);
    setPhoto(prepared);
    if (gps) {
      setLoc(gps);
      setLocSource("photo");
      setLocMsg("Location read from the photo. Drag the pin if it's off.");
    } else if (!loc) {
      setLocMsg("This photo has no location. Use your current location or tap the map.");
    }
  }

  function useDeviceLocation() {
    if (!navigator.geolocation) return setLocMsg("Location isn't available in this browser. Tap the map or type an address.");
    setLocMsg("Getting your location…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLoc({ lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6) });
        setLocSource("device");
        setLocMsg(`Using your location (±${Math.round(p.coords.accuracy)} m). Drag the pin to the exact spot.`);
      },
      () => setLocMsg("Couldn't get your location. Tap the map or type an address."),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setEvents([]);
    setRejected("");
    setRunning(true);
    const collected: AgentEvent[] = [];
    try {
      await streamAgent(
        "/api/report",
        { imageBase64: photo?.base64, lat: loc?.lat, lon: loc?.lon, address, landmark, notes, hint, language },
        (ev) => {
          collected.push(ev);
          setEvents([...collected]);
          if (ev.type === "case") {
            casesStore.save({ ...ev.case, photo: photo?.thumb });
            router.push(`/cases?id=${ev.case.id}&new=1`);
          }
          if (ev.type === "rejected") setRejected(ev.reason);
        },
      );
    } catch {
      setEvents([...collected, { type: "error", message: "Network problem. Check your connection and try again." }]);
    } finally {
      setRunning(false);
    }
  }

  const canSubmit = (photo || notes.trim()) && (loc || address.trim()) && !running;

  return (
    <form onSubmit={submit} className="space-y-4">
      <section className="card p-4">
        <span className="label">1 · Photo</span>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
        {photo ? (
          <button type="button" onClick={() => fileRef.current?.click()} className="block w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.preview} alt="Your photo" className="max-h-80 w-full rounded-xl object-cover" />
            <span className="mt-2 block text-xs text-black/50">Tap to change. Photo location and device details are removed before upload.</span>
          </button>
        ) : (
          <button type="button" onClick={() => fileRef.current?.click()} className="grid h-40 w-full place-items-center rounded-xl border-2 border-dashed border-brand-500/40 bg-brand-50 text-brand-700">
            <span className="text-center">
              <span className="block text-3xl">📷</span>
              <span className="font-semibold">Take or choose a photo</span>
            </span>
          </button>
        )}
      </section>

      <section className="card space-y-3 p-4">
        <span className="label">2 · Where is it?</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={useDeviceLocation} className="btn-ghost">📍 Use my location</button>
          {loc && <span className="self-center text-xs text-black/50">{loc.lat}, {loc.lon} · {locSource}</span>}
        </div>
        {locMsg && <p className="text-xs text-black/60">{locMsg}</p>}
        <MapView className="h-56" pickable={{ value: loc, onChange: (p) => { setLoc(p); setLocSource("map"); } }} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="addr">Address {loc ? "(optional)" : ""}</label>
            <input id="addr" className="input" placeholder="e.g. Karve Road, Erandwane, Pune" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="lm">Landmark (optional)</label>
            <input id="lm" className="input" placeholder="e.g. opposite Nal Stop metro station" value={landmark} onChange={(e) => setLandmark(e.target.value)} />
          </div>
        </div>
      </section>

      <section className="card space-y-3 p-4">
        <span className="label">3 · Anything to add?</span>
        <textarea className="input min-h-20" placeholder="Optional: how long it's been like this, who it affects, any earlier complaint…" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="cat">Issue type</label>
            <select id="cat" className="input" value={hint} onChange={(e) => setHint(e.target.value)}>
              <option value="">Let the agent decide</option>
              {Object.entries(kb.categories).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="lang">Write the complaint in</label>
            <select id="lang" className="input" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
              {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
            </select>
          </div>
        </div>
      </section>

      <button type="submit" disabled={!canSubmit} className="btn-primary w-full py-3.5 text-base">
        {running ? "Working on it…" : "Draft my complaint"}
      </button>
      {!canSubmit && !running && <p className="-mt-2 text-center text-xs text-black/50">Add a photo (or a description) and a location to continue.</p>}

      <AgentTrace events={events} running={running} />
      {rejected && (
        <div className="card border-l-4 border-amber-500 p-4 text-sm">
          <b>This doesn&apos;t look like a civic issue.</b> {rejected}
        </div>
      )}
    </form>
  );
}
