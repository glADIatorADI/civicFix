import { isDemo, MODEL } from "@/lib/agent/client";
import { pinStore } from "@/lib/pins";
import { connection } from "next/server";

// GET /api/config -> what the UI needs to know about the server's setup.
export async function GET() {
  await connection(); // evaluate at request time, not at build time
  return Response.json({ demo: isDemo(), model: isDemo() ? null : MODEL, pinStore: pinStore().kind });
}
