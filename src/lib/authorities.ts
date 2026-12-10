// Curated knowledge base: who to complain to, by city and issue category.
import kb from "./kb/authorities.json";
import type { Authority, Channel, EscalationStep } from "./types";

interface CityProfile {
  bbox?: [number, number, number, number]; // [minLat, minLon, maxLat, maxLon], approximate
  name: string;
  state: string;
  match?: string[];
  body: string;
  jurisdiction_note: string;
  channels: Channel[];
  category_overrides?: Record<string, { body?: string; channels?: Channel[]; note?: string }>;
  escalation: EscalationStep[];
  rti: { fee: string; reply_days: number; language: string };
}

interface Category {
  label: string;
  department: string;
  sla_days: number;
  urgent: boolean;
}

const CATEGORIES = kb.categories as Record<string, Category>;
const CITIES = kb.cities as unknown as Record<string, CityProfile>;
const DEFAULT = kb.default as unknown as CityProfile;

export const categoryKeys = (): string[] => Object.keys(CATEGORIES);
export const categories = (): Record<string, Category> => CATEGORIES;
export const kbLastReviewed = (): string => kb._meta.last_reviewed;

/** Returns the knowledge-base key of a city mentioned in an address, if CivicFix knows it. */
export function matchCity(text?: string | null): string | null {
  if (!text) return null;
  const t = text.toLowerCase();
  for (const [key, city] of Object.entries(CITIES)) {
    if ((city.match ?? []).some((m) => t.includes(m.toLowerCase()))) return key;
  }
  return null;
}

/** Offline fallback when reverse geocoding is unavailable: which known city contains this point? */
export function cityFromCoords(lat?: number, lon?: number): string | null {
  if (lat === undefined || lon === undefined) return null;
  for (const city of Object.values(CITIES)) {
    const b = city.bbox;
    if (b && lat >= b[0] && lat <= b[2] && lon >= b[1] && lon <= b[3]) return city.name;
  }
  return null;
}

function fill(template: string, vals: Record<string, string>): string {
  let out = template;
  for (const [k, v] of Object.entries(vals)) out = out.split(`{${k}}`).join(v);
  return out.replace(/\s+/g, " ").trim();
}

/** Resolves complaint channels and the escalation ladder for an issue. */
export function findAuthority(cityText: string | null | undefined, category: string, ward?: string | null): Authority {
  const catKey = CATEGORIES[category] ? category : "other";
  const cat = CATEGORIES[catKey];
  const key = matchCity(cityText);
  const profile: CityProfile = key ? CITIES[key] : DEFAULT;

  let body = profile.body;
  let channels = profile.channels;
  let note = profile.jurisdiction_note ?? "";
  const override = profile.category_overrides?.[catKey];
  if (override) {
    body = override.body ?? body;
    channels = override.channels ?? channels;
    if (override.note) note = `${override.note} ${note}`.trim();
  }

  const wardLabel = ward?.trim() || "your";
  const escalation = profile.escalation.map((s) => ({
    ...s,
    to: fill(s.to, { ward: wardLabel, department: cat.department, body }),
  }));

  return {
    cityKey: key ?? "default",
    city: profile.name,
    state: profile.state,
    body,
    department: cat.department,
    category: catKey,
    categoryLabel: cat.label,
    slaDays: cat.sla_days,
    urgent: cat.urgent,
    channels,
    jurisdictionNote: note,
    escalation,
    rti: profile.rti,
    kbLastReviewed: kb._meta.last_reviewed,
  };
}

export function escalationStep(a: Authority, level: number): EscalationStep | undefined {
  return a.escalation.find((s) => s.level === level);
}
