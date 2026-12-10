// "Community pins": an anonymous, shared record of open reports (category + location only)
// used to spot duplicates and draw the community map. No names, photos or complaint text.
//
// If SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set, pins are stored in Supabase
// (see supabase/schema.sql). Otherwise they live in server memory, which is fine for
// local development but resets when the server restarts.
import { haversineM } from "./geo";

export interface Pin {
  id: string;
  category: string;
  title: string;
  lat: number;
  lon: number;
  status: "open" | "resolved";
  created_at: string;
}

export interface PinStore {
  kind: "supabase" | "memory";
  add(pin: Pin): Promise<void>;
  setStatus(id: string, status: Pin["status"]): Promise<void>;
  near(lat: number, lon: number, radiusM: number): Promise<(Pin & { distance_m: number })[]>;
  recent(limit: number): Promise<Pin[]>;
}

class MemoryStore implements PinStore {
  kind = "memory" as const;
  private pins = new Map<string, Pin>();
  async add(pin: Pin) { this.pins.set(pin.id, pin); }
  async setStatus(id: string, status: Pin["status"]) {
    const p = this.pins.get(id);
    if (p) p.status = status;
  }
  async near(lat: number, lon: number, radiusM: number) {
    return [...this.pins.values()]
      .filter((p) => p.status === "open")
      .map((p) => ({ ...p, distance_m: Math.round(haversineM(lat, lon, p.lat, p.lon)) }))
      .filter((p) => p.distance_m <= radiusM)
      .sort((a, b) => a.distance_m - b.distance_m);
  }
  async recent(limit: number) {
    return [...this.pins.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit);
  }
}

class SupabaseStore implements PinStore {
  kind = "supabase" as const;
  constructor(private url: string, private key: string) {}
  private headers(extra: Record<string, string> = {}) {
    return { apikey: this.key, Authorization: `Bearer ${this.key}`, "Content-Type": "application/json", ...extra };
  }
  async add(pin: Pin) {
    const r = await fetch(`${this.url}/rest/v1/pins`, {
      method: "POST", headers: this.headers({ Prefer: "return=minimal" }), body: JSON.stringify(pin),
    });
    if (!r.ok) throw new Error(`Supabase insert failed: ${r.status}`);
  }
  async setStatus(id: string, status: Pin["status"]) {
    await fetch(`${this.url}/rest/v1/pins?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH", headers: this.headers({ Prefer: "return=minimal" }), body: JSON.stringify({ status }),
    });
  }
  async near(lat: number, lon: number, radiusM: number) {
    // Bounding-box query in SQL, exact distance filter here.
    const dLat = radiusM / 111_000;
    const dLon = radiusM / (111_000 * Math.cos((lat * Math.PI) / 180));
    const q = new URLSearchParams();
    q.append("select", "*");
    q.append("status", "eq.open");
    q.append("lat", `gte.${lat - dLat}`);
    q.append("lat", `lte.${lat + dLat}`);
    q.append("lon", `gte.${lon - dLon}`);
    q.append("lon", `lte.${lon + dLon}`);
    const r = await fetch(`${this.url}/rest/v1/pins?${q}`, { headers: this.headers() });
    if (!r.ok) return [];
    const rows = (await r.json()) as Pin[];
    return rows
      .map((p) => ({ ...p, distance_m: Math.round(haversineM(lat, lon, p.lat, p.lon)) }))
      .filter((p) => p.distance_m <= radiusM)
      .sort((a, b) => a.distance_m - b.distance_m);
  }
  async recent(limit: number) {
    const r = await fetch(`${this.url}/rest/v1/pins?select=*&order=created_at.desc&limit=${limit}`, { headers: this.headers() });
    return r.ok ? ((await r.json()) as Pin[]) : [];
  }
}

const g = globalThis as unknown as { __civicfixPins?: PinStore };

export function pinStore(): PinStore {
  if (!g.__civicfixPins) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    g.__civicfixPins = url && key ? new SupabaseStore(url.replace(/\/$/, ""), key) : new MemoryStore();
  }
  return g.__civicfixPins;
}

/** For tests: swap in a fresh in-memory store. */
export function resetMemoryPins(): void {
  g.__civicfixPins = new MemoryStore();
}
