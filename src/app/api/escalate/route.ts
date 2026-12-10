import { getClient, MODEL } from "@/lib/agent/client";
import { runEscalationAgent } from "@/lib/agent/escalate";
import { findAuthority } from "@/lib/authorities";
import { errorJson, ndjson, rateLimited } from "@/lib/server";
import { LANGUAGES, type Case, type Language } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (rateLimited(req)) return errorJson("Too many requests from this network in the last hour.", 429);
  let body: { case?: Case; language?: Language };
  try {
    body = await req.json();
  } catch {
    return errorJson("Invalid JSON");
  }
  const c = body.case;
  if (!c || typeof c.id !== "string" || !Array.isArray(c.events) || typeof c.complaintText !== "string") {
    return errorJson("A case record is required.");
  }
  if (c.level >= 3) return errorJson("This case has already reached the RTI stage.");
  if (c.status !== "filed" && c.status !== "escalated") return errorJson("File the current letter first, then escalate.");
  // Never trust routing data from the browser: rebuild it from the server's knowledge base.
  const authority = findAuthority(`${c.authority?.city ?? ""} ${c.address ?? ""}`, c.category);
  const safe: Case = { ...c, authority, photo: undefined, complaintText: c.complaintText.slice(0, 8000), events: c.events.slice(-30) };
  const language = LANGUAGES.includes(body.language as Language) ? (body.language as Language) : c.language ?? "English";
  return ndjson(runEscalationAgent(getClient(), MODEL, safe, c.level + 1, language));
}
