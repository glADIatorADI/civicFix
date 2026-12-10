# CivicFix

**Report a civic problem once. An AI agent makes sure it reaches the right office and follows up until it's fixed.**

**🔗 Live demo:** https://civic-fix-wine.vercel.app &nbsp;·&nbsp; **🎬 Demo video:** [civicfix-demo.mp4](docs/civicfix-demo.mp4)

In Indian cities, civic complaints usually fail for two reasons. They go to the wrong office (is a sparking pole a job for the municipal corporation or the electricity company?), and nobody follows up when the deadline passes. CivicFix is an installable web app (PWA) with a Claude-powered agent that handles both.

1. **Snap**: take a photo of a pothole, garbage dump, broken streetlight, open manhole, live wire and so on.
2. **Route**: the agent looks at the photo, finds the address, checks whether someone already reported the same spot, and looks up the correct municipal body, department, helpline, WhatsApp number and portal.
3. **Draft**: it writes a factual, ready-to-file complaint in English, Hindi, Marathi, Kannada or Tamil.
4. **Follow up**: you file it (one tap to WhatsApp, call or open the portal) and enter the ticket number. CivicFix starts a clock based on the expected response time. If nothing happens, the follow-up agent drafts the next step: a ward-level reminder, then a letter to the Municipal Commissioner plus the state grievance portal, and finally an **RTI application** asking who was assigned and why it wasn't fixed.

| Report | Complaint ready | Where to file | RTI draft |
|---|---|---|---|
| ![](docs/screenshots/1-report.png) | ![](docs/screenshots/2-complaint.png) | ![](docs/screenshots/3-where-to-file.png) | ![](docs/screenshots/4-rti.png) |

> The live demo runs in **demo mode**: a scripted agent that calls the same tools, so anyone can try it for free. Add an `ANTHROPIC_API_KEY` to run the real Claude agent, which also reads the photo itself.
## How the agent works

Two agents share one small tool-use loop ([`src/lib/agent/loop.ts`](src/lib/agent/loop.ts)) over the Claude Messages API:

**Report agent**: photo + location → routed complaint

| Tool | What it does |
|---|---|
| `reverse_geocode` | Coordinates → street, locality, city (OpenStreetMap Nominatim), with an offline city fallback |
| `find_nearby_reports` | Open reports within ~75 m, so duplicates reinforce one complaint instead of scattering |
| `find_authority` | Looks up the curated directory ([`src/lib/kb/authorities.json`](src/lib/kb/authorities.json)): body, department, channels, response time, escalation ladder |
| `submit_case` | Validates and saves the finished complaint (ends the run) |
| `reject_report` | For photos that aren't public civic issues (ends the run) |

**Follow-up agent**: overdue case → next escalation letter, using `get_escalation_step` and `submit_escalation`.

Design choices:
- **The agent never invents contacts.** Helplines, portals and officer titles come only from tool results. The directory was checked against public sources (see `_meta.last_reviewed`) and the UI asks users to verify before filing.
- **Tool errors go back to the model.** An invalid category, for example, is returned as a tool error so Claude can correct itself.
- **The server is stateless and private by default.** Cases and letters live in the user's browser. Photos are stripped of EXIF (GPS, device) in the browser before upload and are never stored. The only shared data is an anonymous pin (issue type and location) for duplicate detection and the community map.
- **There's a demo mode.** With no API key, a scripted client calls the same tools in the same order, so the whole app and the test suite run without spending tokens.

## Run it locally

Requires Node 20+.

```bash
npm install
cp .env.example .env.local     # add ANTHROPIC_API_KEY for the real agent (optional)
npm run dev                    # http://localhost:3000
```

Without a key the app runs in **demo mode** (a banner says so).

```bash
npm test          # unit + agent tests (Vitest)
npm run lint
npm run build
```

To try it on your phone, deploy it (below) or open `http://<your-laptop-ip>:3000` on the same Wi-Fi. Camera and GPS need HTTPS on most phones, so a deployed URL works best.

## Deploy (Vercel, free tier)

1. Push this repo to GitHub, then import it at vercel.com/new.
2. Add `ANTHROPIC_API_KEY` under Project → Settings → Environment Variables.
3. Optional: create a free Supabase project, run [`supabase/schema.sql`](supabase/schema.sql), and add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` so the community map and duplicate check persist across server restarts.

There is a built-in rate limit (`CIVICFIX_RATE_LIMIT_PER_HOUR`, default 20 runs per IP) to protect your API key on a public link.

## Coverage

Verified routing for **Pune, Mumbai, Bengaluru, Delhi and Chennai**, including city quirks (MSEDCL vs PMC, BWSSB vs the city corporation, NDMC vs MCD, cantonment boards). Other cities get national channels: the Swachhata-MoHUA app, CPGRAMS, and a generic ward → commissioner → RTI ladder. Adding a city means adding one JSON block; PRs are welcome.

## Project structure

```
src/
  app/                 Next.js App Router pages + API routes
    api/report         POST: streams the report agent (NDJSON)
    api/escalate       POST: streams the follow-up agent
    api/pins           GET/PATCH: anonymous community pins
    manifest.ts        PWA manifest
  components/          React UI (ReportForm, CaseView, MapView, …)
  lib/
    agent/             loop, tools, prompts, real + demo clients
    kb/                curated authority directory (JSON)
    caseLogic.ts       deadlines, overdue, escalation state machine
    client/            browser-only: photo cleaning, local storage, streaming
public/sw.js           service worker (installable + offline case viewing)
tests/                 Vitest
```

More detail, including why each piece exists, is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Limitations

- CivicFix drafts and tracks; it doesn't file on your behalf. Government portals need the citizen's own login and OTP.
- Follow-up reminders show up when you open the app, and you can add any deadline to your calendar (.ics). There are no push notifications yet.
- Helplines and portals change. The directory has a review date, and corrections are welcome.

## Built with

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Claude API (tool use + vision) via `@anthropic-ai/sdk` · Leaflet + OpenStreetMap · Vitest
