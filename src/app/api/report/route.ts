import { getClient, MODEL } from "@/lib/agent/client";
import { runReportAgent } from "@/lib/agent/report";
import { errorJson, ndjson, rateLimited } from "@/lib/server";
import { LANGUAGES, type Language, type ReportInput } from "@/lib/types";

export const maxDuration = 60; // seconds (Vercel)

const MAX_IMAGE_B64 = 2_500_000; // ~1.8 MB JPEG; the browser resizes to 1568 px first

function optNum(v: unknown, min: number, max: number): number | undefined {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}
const optStr = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

export async function POST(req: Request) {
  if (rateLimited(req)) return errorJson("Too many reports from this network in the last hour. Please try again later.", 429);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return errorJson("Invalid JSON");
  }
  const image = optStr(body.imageBase64, MAX_IMAGE_B64 + 1);
  if (image && image.length > MAX_IMAGE_B64) return errorJson("Photo is too large.", 413);
  const lat = optNum(body.lat, -90, 90);
  const lon = optNum(body.lon, -180, 180);
  const input: ReportInput = {
    imageBase64: image,
    lat: lat !== undefined && lon !== undefined ? lat : undefined,
    lon: lat !== undefined && lon !== undefined ? lon : undefined,
    address: optStr(body.address, 300),
    landmark: optStr(body.landmark, 200),
    notes: optStr(body.notes, 1000),
    hint: optStr(body.hint, 40),
    language: LANGUAGES.includes(body.language as Language) ? (body.language as Language) : "English",
  };
  if (!input.imageBase64 && !input.notes) return errorJson("Add a photo or describe the problem.");
  if (input.lat === undefined && !input.address) return errorJson("Share your location or type an address.");
  return ndjson(runReportAgent(getClient(), MODEL, input));
}
