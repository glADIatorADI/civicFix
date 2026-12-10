// Demo mode: a scripted stand-in for Claude, used when no ANTHROPIC_API_KEY is set (and in tests).
// It calls the same tools in the same order as the real agent so the whole app can be tried
// end to end, but it cannot see photos: it classifies from the notes / category hint, and its
// letters come from templates.
import { categories, cityFromCoords } from "../authorities";
import type { Block, ContentPart, LLMClient, LLMResponse, Msg } from "./loop";

const KEYWORDS: [string, RegExp][] = [
  ["open_manhole", /manhole|chamber cover/i],
  ["electrical_hazard", /wire|transformer|dp box|feeder|electric|power cut|outage|shock/i],
  ["streetlight", /street ?light|lamp ?post|light pole|dark street/i],
  ["pothole", /pot ?hole|gaddha|खड्डा|गड्ढा|crater|road (is )?damaged|broken road/i],
  ["garbage", /garbage|trash|kachra|कचरा|waste|dump|litter/i],
  ["water_leak", /leak|pipe ?line|pipe burst|water wastage/i],
  ["sewage", /sewage|sewer|gutter|drain(age)? overflow|nala/i],
  ["waterlogging", /waterlog|flood|logged|puddle/i],
  ["footpath", /footpath|pavement|sidewalk|paver/i],
  ["fallen_tree", /tree|branch/i],
  ["dead_animal", /dead (dog|cat|cow|animal|bird)|carcass/i],
  ["mosquito", /mosquito|stagnant|dengue/i],
  ["encroachment", /encroach|hawker|illegal stall|blocking (the )?footpath/i],
];

export function guessCategory(text: string, hint?: string | null): string {
  if (hint && categories()[hint]) return hint;
  for (const [cat, re] of KEYWORDS) if (re.test(text)) return cat;
  return "other";
}

let seq = 0;
const id = () => `toolu_demo_${++seq}`;
const toolUse = (name: string, input: Record<string, unknown>): Block => ({ type: "tool_use", id: id(), name, input });
const say = (text: string): Block => ({ type: "text", text });

function firstText(messages: Msg[]): string {
  return messages[0].content.filter((p): p is { type: "text"; text: string } => p.type === "text").map((p) => p.text).join("\n");
}
function jsonBlock(text: string): Record<string, unknown> {
  const m = text.match(/```json\n([\s\S]*?)\n```/);
  return m ? JSON.parse(m[1]) : {};
}
/** Map of tool name -> parsed result, from the conversation so far. */
function toolResults(messages: Msg[]): Map<string, unknown> {
  const names = new Map<string, string>();
  const out = new Map<string, unknown>();
  for (const m of messages) {
    for (const p of m.content as ContentPart[]) {
      if (p.type === "tool_use") names.set(p.id, p.name);
      if (p.type === "tool_result" && !p.is_error) {
        try { out.set(names.get(p.tool_use_id)!, JSON.parse(p.content)); } catch { /* ignore */ }
      }
    }
  }
  return out;
}

function reportTurn(messages: Msg[]): LLMResponse {
  const d = jsonBlock(firstText(messages)) as {
    coordinates?: { lat: number; lon: number } | null; typed_address?: string | null; landmark?: string | null;
    citizen_notes?: string | null; category_hint?: string | null;
  };
  const done = toolResults(messages);
  const c = d.coordinates;
  const notes = d.citizen_notes ?? "";
  const category = guessCategory(`${notes} ${d.landmark ?? ""}`, d.category_hint);

  if (c && !done.has("reverse_geocode")) {
    return { stop_reason: "tool_use", content: [say("Checking where this photo was taken."), toolUse("reverse_geocode", { lat: c.lat, lon: c.lon })] };
  }
  if (c && !done.has("find_nearby_reports")) {
    return { stop_reason: "tool_use", content: [say("Checking whether someone already reported this spot."), toolUse("find_nearby_reports", { lat: c.lat, lon: c.lon, radius_m: 75 })] };
  }
  const geo = done.get("reverse_geocode") as { ok?: boolean; city?: string; likely_city?: string; road?: string; locality?: string; displayName?: string } | undefined;
  const city = (geo?.ok && geo.city) || geo?.likely_city || d.typed_address || cityFromCoords(c?.lat, c?.lon) || "";
  if (!done.has("find_authority")) {
    return { stop_reason: "tool_use", content: [say("Finding the right department to send this to."), toolUse("find_authority", { city: city || "unknown", category })] };
  }

  const auth = done.get("find_authority") as { body: string; department: string };
  const near = (done.get("find_nearby_reports") as { reports?: { id: string; category: string; distance_m: number }[] } | undefined)?.reports ?? [];
  const dup = near.find((r) => r.category === category && r.distance_m <= 50);
  const label = categories()[category].label;
  const place = [d.landmark, geo?.ok ? geo.road : null, geo?.ok ? geo.locality : null, d.typed_address].filter(Boolean)[0] ?? "the reported location";
  const addr = (geo?.ok ? geo.displayName : d.typed_address) || (city && city !== "unknown" ? city : "");
  const where = d.landmark ? `near ${d.landmark}${addr ? `, ${addr}` : ""}` : addr ? `at ${addr}` : `at ${place}`;
  const note = notes.trim() ? notes.trim().charAt(0).toUpperCase() + notes.trim().slice(1).replace(/\.?$/, ".") : "";
  const coords = c ? ` (GPS: ${c.lat.toFixed(5)}, ${c.lon.toFixed(5)})` : "";
  const urgent = categories()[category].urgent;
  const complaint = [
    `Subject: Complaint regarding ${label.toLowerCase()} at ${place}`,
    `To: ${auth.department}, ${auth.body}`,
    "",
    "Respected Sir/Madam,",
    "",
    `I wish to report a ${label.toLowerCase()} ${where}${coords}.${note ? ` ${note}` : ""}`,
    "",
    urgent
      ? "This is a safety hazard for pedestrians and vehicles and needs immediate attention."
      : "This affects residents, pedestrians and vehicles using this stretch every day.",
    "",
    `I request you to inspect the site and resolve the issue at the earliest. A photograph of the problem is attached.`,
    "",
    "Yours faithfully,",
    "[Your name]",
    "[Mobile number]",
    "[Address (optional)]",
  ].join("\n");

  return {
    stop_reason: "tool_use",
    content: [
      say("Writing the complaint."),
      toolUse("submit_case", {
        title: `${label} near ${place}`.slice(0, 70),
        category,
        severity: urgent ? "urgent" : "medium",
        description: `${label} reported ${where}.${note ? ` Citizen's note: ${note}` : ""}${dup ? ` An open report (${dup.id}) already exists ${dup.distance_m} m away.` : ""}`,
        complaint_text: complaint,
        share_text: `${label} at ${place}${city && city !== "unknown" ? `, ${city}` : ""}. Reported to ${auth.body}. Please fix it.`.slice(0, 240),
        ...(dup ? { duplicate_of: dup.id } : {}),
      }),
    ],
  };
}

function escalationTurn(messages: Msg[]): LLMResponse {
  const text = firstText(messages);
  const level = Number(text.match(/escalation level (\d)/)?.[1] ?? 1);
  const rec = jsonBlock(text) as {
    id: string; title: string; complaint_reference_no: string | null; location: { address?: string; landmark?: string };
    authority: { body: string; department: string };
    timeline: { date: string; what: string; level?: number; reference_no?: string }[];
  };
  const done = toolResults(messages);
  if (!done.has("get_escalation_step")) {
    return { stop_reason: "tool_use", content: [say(`Looking up who handles escalation level ${level}.`), toolUse("get_escalation_step", { level })] };
  }
  const step = done.get("get_escalation_step") as { to: string; title: string; rti?: { fee: string; reply_days: number } };
  const ref = rec.complaint_reference_no ?? "[complaint number]";
  const filed = rec.timeline.find((e) => e.what === "Complaint filed")?.date ?? "[date]";
  const days = filed !== "[date]" ? Math.max(0, Math.round((Date.now() - Date.parse(filed)) / 86_400_000)) : null;
  const place = rec.location.landmark || rec.location.address || "the reported location";
  const history = rec.timeline.filter((e) => e.what !== "Complaint drafted").map((e) => `- ${e.date}: ${e.what}${e.reference_no ? ` (ref. ${e.reference_no})` : ""}`).join("\n");

  let letter: string;
  let subject: string;
  if (level < 3) {
    subject = `${level === 1 ? "Reminder" : "Escalation"}: unresolved complaint no. ${ref} – ${rec.title}`;
    letter = [
      `Subject: ${subject}`,
      `To: ${step.to}`,
      "",
      "Respected Sir/Madam,",
      "",
      `I had registered complaint no. ${ref} on ${filed} regarding "${rec.title}" at ${place}. ${days !== null ? `It has now been ${days} days` : "Considerable time has passed"} and the issue has not been resolved.`,
      "",
      level === 2 ? `Timeline so far:\n${history}\n\nI am also raising this on the state grievance portal. ` : "",
      `I request you to direct the ${rec.authority.department} to resolve the issue within 7 days and to inform me of the action taken.`,
      "",
      "Yours faithfully,",
      "[Your name]",
      "[Mobile number]",
      "[Address]",
    ].join("\n").replace(/\n{3,}/g, "\n\n");
  } else {
    subject = `Application under Section 6(1) of the RTI Act, 2005 – complaint no. ${ref}`;
    letter = [
      `Subject: ${subject}`,
      `To: ${step.to}`,
      "",
      "Sir/Madam,",
      "",
      `Please provide the following information regarding complaint no. ${ref} dated ${filed} ("${rec.title}", ${place}):`,
      "",
      "1. A certified copy of the action taken report / current status of the above complaint.",
      "2. Names and designations of the officials to whom the complaint was assigned, with the dates it was assigned or forwarded.",
      "3. Copies of any inspection reports, site-visit notes or photographs recorded for this complaint.",
      "4. The prescribed time limit (citizen charter / service level) for resolving this type of complaint.",
      "5. Copies of file notings recording the reasons for not resolving the complaint within that time.",
      "6. If repair work was sanctioned: a copy of the work order and estimate, and the name of the contractor.",
      "",
      `Fee: ${step.rti?.fee ?? "Rs 10"} is enclosed.`,
      "I am a citizen of India. Please provide the information in English.",
      "",
      "Name: [Your name]",
      "Address: [Your address]",
      "Mobile: [Mobile number]",
      "Date: [Date]",
    ].join("\n");
  }
  return { stop_reason: "tool_use", content: [say("Drafting the letter."), toolUse("submit_escalation", { subject, letter })] };
}

export const demoClient: LLMClient = {
  demo: true,
  async create({ messages, system }) {
    await new Promise((r) => setTimeout(r, process.env.NODE_ENV === "test" ? 0 : 450)); // feel like a real call
    return system.includes("follow-up agent") ? escalationTurn(messages) : reportTurn(messages);
  },
};
