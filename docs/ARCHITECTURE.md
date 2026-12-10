# CivicFix: architecture walkthrough

This is the "explain it in an interview" guide: what each part does and why it's built that way.

## 1. The request flow

```
Phone browser                                  Next.js server (Vercel)                 Claude API
─────────────                                  ───────────────────────                 ──────────
pick photo ─► read EXIF GPS (exifr)
          ─► redraw on <canvas> → JPEG          (metadata is gone now)
POST /api/report {image, lat, lon, notes} ───► validate + rate-limit
                                               runReportAgent()  ───── messages + tools ──►
                                                                 ◄──── tool_use: reverse_geocode
                                               call Nominatim
                                                                 ───── tool_result ──────►
                                                                 ◄──── tool_use: find_nearby_reports
                                               …find_authority…
                                                                 ◄──── tool_use: submit_case
◄──── NDJSON stream: thought/tool/case events
save case in localStorage, show /cases?id=…
```

The response is **streamed** as newline-delimited JSON (`src/lib/server.ts → ndjson()`), so the user watches the agent's steps live ("📍 Find the address → Located: Karve Road, Erandwane, Pune") instead of staring at a spinner for 10–20 seconds.

## 2. The agent loop (`src/lib/agent/loop.ts`)

This is roughly 100 lines with no framework:

1. Send the conversation and tool schemas to Claude.
2. Stream any text the model wrote (its "thinking out loud") to the UI.
3. For every `tool_use` block, run the matching TypeScript function and collect a `tool_result`.
4. If a tool is **terminal** (`submit_case`, `submit_escalation`, `reject_report`), stop and send its result.
5. Otherwise append the results and loop, up to `maxTurns`.

There are two safety nets:
- If a tool throws (for example an invalid category or a letter that's too short), the error goes **back to Claude as `is_error: true`** so it can fix its own mistake.
- If Claude stops without calling a terminal tool, the loop **nudges it once**, then fails cleanly.

`LLMClient` is a tiny interface. `client.ts` wraps the real Anthropic SDK (with prompt caching on the system prompt), and `demo.ts` is a scripted client that calls the same tools in the same order. That gives three benefits: the tests don't need an API key, reviewers can try the app for free, and the agent logic is tested independently of the model.

## 3. Why tools instead of one big prompt?

| Without tools | With tools |
|---|---|
| The model guesses PMC's helpline from memory, and it may be wrong or outdated | `find_authority` returns verified data from a reviewed JSON file |
| It can't know what other people reported | `find_nearby_reports` queries shared pins |
| It can't turn GPS into an address | `reverse_geocode` calls OpenStreetMap |

The system prompt explicitly forbids inventing contacts. Claude decides **what** the problem is and **writes**; the tools supply the **facts**.

## 4. The knowledge base (`src/lib/kb/authorities.json`)

For each city it stores:
- `body` and `channels` (portal / app / phone / WhatsApp / SMS)
- `category_overrides`: the city-specific quirks that make routing hard. In Pune a live wire goes to MSEDCL, not PMC; in Bengaluru, sewage goes to BWSSB.
- `escalation`: a 3-level ladder (ward → commissioner + state portal → RTI) with waiting periods
- `rti`: fee and reply period
- `bbox`: a rough bounding box, so the city can still be identified offline if the geocoder is down

Each category has an expected response time (`sla_days`) and an `urgent` flag. Unknown cities fall back to national channels (Swachhata-MoHUA app, CPGRAMS).

## 5. Case lifecycle (`src/lib/caseLogic.ts`)

```
drafted ──(user files, enters ticket no.)──► filed ──(due date passes)──► overdue
   ▲                                                                       │
   └──────── addEscalation(level+1) ◄── follow-up agent drafts letter ◄────┘
...level 3 is the RTI; after that the app suggests a First Appeal.
any state ──► resolved
```

These are pure functions with unit tests, so the deadline maths (month boundaries, levels) is covered without a browser.

## 6. Privacy decisions

- **The original photo never leaves the phone.** Redrawing it on a canvas removes EXIF (GPS, phone model). The GPS is read first and used only as the report location.
- **There's no server database of complaints.** Cases live in `localStorage`, and users can export a JSON backup.
- **The only shared data is anonymous pins** (`category, title, lat, lon, status`) for duplicate detection and the community map. They're kept in memory by default, or in Supabase if configured.
- **The escalation route never trusts the browser.** It rebuilds the routing data from the server's knowledge base.

## 7. PWA

- `app/manifest.ts` + icons let people "Install app" on Android/desktop and "Add to Home Screen" on iOS.
- `public/sw.js` uses network-first for pages (with a cached fallback, so saved cases open offline) and cache-first for static assets. API calls are never cached.
- The camera opens straight from `<input capture="environment">`, and GPS comes from the browser's Geolocation API.

## 8. Testing

- `tests/authorities.test.ts`: routing for every city/category, no template placeholders left, offline city fallback.
- `tests/caseLogic.test.ts`: deadlines, overdue checks, the full 3-level escalation, the calendar reminder.
- `tests/agent.test.ts`: full agent runs with the demo client, duplicate linking, error recovery, nudging, API failure messages.
- An end-to-end run in a phone-sized Chromium window (photo with GPS → complaint → filed → escalated to RTI → duplicate detection) was done during development.

## 9. What I'd do next

- Push notifications on the due date (Web Push + a daily cron).
- More cities. It's only JSON, so it's easy to crowdsource.
- Let the agent read the reply SMS or portal status from a screenshot and update the case.
- A public "ward scorecard" from the anonymous pins (median time to fix).
