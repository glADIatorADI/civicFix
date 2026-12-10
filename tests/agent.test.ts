import { beforeEach, describe, expect, it } from "vitest";
import { demoClient, guessCategory } from "@/lib/agent/demo";
import { runEscalationAgent } from "@/lib/agent/escalate";
import { runAgent, type LLMClient, type LLMResponse } from "@/lib/agent/loop";
import { runReportAgent } from "@/lib/agent/report";
import { markFiled } from "@/lib/caseLogic";
import { resetMemoryPins } from "@/lib/pins";
import type { AgentEvent, Case, ReportInput } from "@/lib/types";

async function collect(gen: AsyncGenerator<AgentEvent>): Promise<AgentEvent[]> {
  const out: AgentEvent[] = [];
  for await (const e of gen) out.push(e);
  return out;
}
const getCase = (events: AgentEvent[]) => (events.find((e) => e.type === "case") as { case: Case } | undefined)?.case;

const pothole: ReportInput = {
  lat: 18.5074, lon: 73.8077, address: "Karve Road, Pune", landmark: "Nal Stop signal",
  notes: "Big pothole, two-wheelers swerve around it", language: "English",
};

beforeEach(() => resetMemoryPins());

describe("demo classifier", () => {
  it("guesses categories from notes in English, Hindi and Marathi", () => {
    expect(guessCategory("huge pothole near signal")).toBe("pothole");
    expect(guessCategory("सड़क पर बड़ा गड्ढा")).toBe("pothole");
    expect(guessCategory("कचरा पडलेला आहे")).toBe("garbage");
    expect(guessCategory("open manhole on the road")).toBe("open_manhole");
    expect(guessCategory("wire hanging low")).toBe("electrical_hazard");
    expect(guessCategory("something odd")).toBe("other");
    expect(guessCategory("anything", "streetlight")).toBe("streetlight");
  });
});

describe("report agent (demo client)", () => {
  it("geocodes, checks duplicates, routes and drafts a complaint", async () => {
    const events = await collect(runReportAgent(demoClient, "demo", pothole));
    const tools = events.filter((e) => e.type === "tool").map((e) => (e as { name: string }).name);
    expect(tools).toEqual(["reverse_geocode", "find_nearby_reports", "find_authority", "submit_case"]);
    const c = getCase(events)!;
    expect(c.category).toBe("pothole");
    expect(c.authority.body).toBe("Pune Municipal Corporation (PMC)");
    expect(c.complaintText).toMatch(/^Subject:/);
    expect(c.complaintText).toContain("Nal Stop signal");
    expect(c.complaintText).toContain("[Your name]");
    expect(c.status).toBe("drafted");
    expect(c.demo).toBe(true);
    expect(events.at(-1)).toMatchObject({ type: "done", demo: true });
  });

  it("links a second report of the same issue to the first one", async () => {
    const first = getCase(await collect(runReportAgent(demoClient, "demo", pothole)))!;
    const second = getCase(await collect(runReportAgent(demoClient, "demo", { ...pothole, lat: 18.50745, lon: 73.80772 })))!;
    expect(second.duplicateOf).toBe(first.id);
  });

  it("still routes correctly when the street lookup is unavailable", async () => {
    const c = getCase(await collect(runReportAgent(demoClient, "demo", { lat: 18.52, lon: 73.85, notes: "garbage pile", language: "English" })))!;
    expect(c.authority.body).toBe("Pune Municipal Corporation (PMC)");
    expect(c.category).toBe("garbage");
    expect(c.complaintText).not.toMatch(/at near|your municipal/);
  });

  it("works with only a typed address and no GPS", async () => {
    const events = await collect(runReportAgent(demoClient, "demo", { address: "MG Road, Bengaluru", notes: "garbage dumped", language: "English" }));
    const tools = events.filter((e) => e.type === "tool").map((e) => (e as { name: string }).name);
    expect(tools).toEqual(["find_authority", "submit_case"]);
    expect(getCase(events)!.authority.city).toBe("Bengaluru");
  });
});

describe("escalation agent (demo client)", () => {
  it("drafts a ward reminder and later an RTI application", async () => {
    const created = getCase(await collect(runReportAgent(demoClient, "demo", pothole)))!;
    const filed = markFiled(created, "PMC/2026/77881", "2026-11-01");

    const l1 = (await collect(runEscalationAgent(demoClient, "demo", filed, 1, "English"))).find((e) => e.type === "escalation") as Extract<AgentEvent, { type: "escalation" }>;
    expect(l1.draft.level).toBe(1);
    expect(l1.draft.letter).toContain("PMC/2026/77881");
    expect(l1.draft.recipient).toMatch(/Assistant Municipal Commissioner/);

    const l3 = (await collect(runEscalationAgent(demoClient, "demo", { ...filed, level: 2 }, 3, "English"))).find((e) => e.type === "escalation") as Extract<AgentEvent, { type: "escalation" }>;
    expect(l3.draft.letter).toMatch(/Section 6\(1\)/);
    expect(l3.draft.letter).toContain("Rs 10");
    expect(l3.draft.recipient).toMatch(/Public Information Officer, Road Department/);
  });
});

describe("agent loop", () => {
  const scripted = (turns: LLMResponse[]): LLMClient & { calls: number } => {
    const client = {
      demo: false,
      calls: 0,
      async create() {
        return turns[Math.min(client.calls++, turns.length - 1)];
      },
    };
    return client;
  };

  it("feeds tool errors back to the model so it can correct itself", async () => {
    const client = scripted([
      { stop_reason: "tool_use", content: [{ type: "tool_use", id: "1", name: "submit_case", input: { title: "x", category: "spaceship", severity: "high", description: "d", complaint_text: "short", share_text: "s" } }] },
      { stop_reason: "tool_use", content: [{ type: "tool_use", id: "2", name: "reject_report", input: { reason: "Not a civic issue" } }] },
    ]);
    const events = await collect(runReportAgent(client, "m", pothole));
    expect(events.some((e) => e.type === "tool" && e.summary.startsWith("Retrying"))).toBe(true);
    expect(events.find((e) => e.type === "rejected")).toMatchObject({ reason: "Not a civic issue" });
    expect(client.calls).toBe(2);
  });

  it("nudges once if the model stops early, then gives up cleanly", async () => {
    const client = scripted([{ stop_reason: "end_turn", content: [{ type: "text", text: "Hmm." }] }]);
    const events = await collect(runAgent({ client, model: "m", system: "s", firstMessage: [{ type: "text", text: "hi" }], tools: [], ctx: {}, finishHint: "finish" }));
    expect(client.calls).toBe(2);
    expect(events.at(-1)?.type).toBe("error");
  });

  it("turns API failures into friendly errors", async () => {
    const client: LLMClient = { demo: false, create: async () => { throw Object.assign(new Error("bad"), { status: 401 }); } };
    const events = await collect(runReportAgent(client, "m", pothole));
    expect(events).toEqual([{ type: "error", message: expect.stringMatching(/API key/) }]);
  });
});
