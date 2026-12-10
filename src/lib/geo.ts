// Distance maths and reverse geocoding (OpenStreetMap Nominatim: free, no key, 1 request/second).

export function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dp = toRad(lat2 - lat1);
  const dl = toRad(lon2 - lon1);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dl / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

export interface GeoResult {
  ok: boolean;
  error?: string;
  displayName?: string;
  road?: string;
  locality?: string;
  city?: string;
  state?: string;
  postcode?: string;
}

export async function reverseGeocode(lat: number, lon: number): Promise<GeoResult> {
  if (process.env.CIVICFIX_GEOCODE === "0") return { ok: false, error: "Reverse geocoding is turned off." };
  const contact = process.env.CIVICFIX_CONTACT_EMAIL;
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.search = new URLSearchParams({
    lat: String(lat), lon: String(lon), format: "jsonv2", zoom: "18", addressdetails: "1", "accept-language": "en",
  }).toString();
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": `CivicFix/1.0 (civic complaint agent${contact ? `; ${contact}` : ""})` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { ok: false, error: `Geocoder returned HTTP ${res.status}` };
    const j = (await res.json()) as { display_name?: string; address?: Record<string, string> };
    const a = j.address ?? {};
    return {
      ok: true,
      displayName: j.display_name,
      road: a.road,
      locality: a.suburb ?? a.neighbourhood ?? a.quarter ?? a.city_district,
      city: a.city ?? a.town ?? a.municipality ?? a.county ?? a.state_district,
      state: a.state,
      postcode: a.postcode,
    };
  } catch (e) {
    return { ok: false, error: `Reverse geocoding failed (${(e as Error).name})` };
  }
}
