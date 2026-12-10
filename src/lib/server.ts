// Helpers shared by the API routes: NDJSON streaming and a simple per-IP rate limit.
import type { AgentEvent } from "./types";

/** Streams agent events to the browser as newline-delimited JSON. */
export function ndjson(events: AsyncGenerator<AgentEvent>): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const ev of events) controller.enqueue(enc.encode(JSON.stringify(ev) + "\n"));
      } catch (e) {
        controller.enqueue(enc.encode(JSON.stringify({ type: "error", message: (e as Error).message }) + "\n"));
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}

export function errorJson(message: string, status = 400): Response {
  return Response.json({ error: message }, { status });
}

// In-memory sliding window. Good enough to stop a public demo from burning through the API key;
// on serverless each instance keeps its own window.
const hits = new Map<string, number[]>();

export function rateLimited(req: Request, limit = Number(process.env.CIVICFIX_RATE_LIMIT_PER_HOUR || 20)): boolean {
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= limit) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}
