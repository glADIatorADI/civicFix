import { pinStore } from "@/lib/pins";
import { errorJson } from "@/lib/server";
import { connection } from "next/server";

// GET /api/pins -> recent community pins (anonymous) for the map.
export async function GET() {
  await connection();
  const store = pinStore();
  const pins = await store.recent(500);
  return Response.json({ store: store.kind, pins }, { headers: { "Cache-Control": "no-store" } });
}

// PATCH /api/pins { id, status } -> mark a report resolved / reopened.
export async function PATCH(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { id?: string; status?: string };
  if (!body.id || !/^CF-[0-9A-F]{6,12}$/.test(body.id)) return errorJson("Invalid id");
  if (body.status !== "open" && body.status !== "resolved") return errorJson("Invalid status");
  await pinStore().setStatus(body.id, body.status);
  return Response.json({ ok: true });
}
