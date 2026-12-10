"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addEscalation, canEscalate, currentLetter, isOverdue, markFiled, markResolved, nextAction, todayISO } from "@/lib/caseLogic";
import { casesStore } from "@/lib/client/store";
import { streamAgent } from "@/lib/client/stream";
import { reminderIcs } from "@/lib/ics";
import type { AgentEvent, Case, Channel } from "@/lib/types";
import { AgentTrace } from "./AgentTrace";
import { MapView } from "./MapView";

const STATUS: Record<Case["status"], { label: string; cls: string }> = {
  drafted: { label: "Ready to file", cls: "bg-sky-100 text-sky-800" },
  filed: { label: "Filed · waiting", cls: "bg-brand-100 text-brand-700" },
  escalated: { label: "Escalated · waiting", cls: "bg-violet-100 text-violet-800" },
  resolved: { label: "Resolved", cls: "bg-emerald-600 text-white" },
};

const SEVERITY_CLS: Record<string, string> = {
  low: "bg-black/5 text-black/60", medium: "bg-amber-100 text-amber-800", high: "bg-orange-100 text-orange-800", urgent: "bg-red-600 text-white",
};

export function StatusChip({ c }: { c: Case }) {
  const s = isOverdue(c) ? { label: "Overdue · follow up", cls: "bg-amber-500 text-white" } : STATUS[c.status];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span>;
}

function channelHref(ch: Channel, text: string): string | null {
  if (ch.type === "whatsapp") {
    const digits = ch.value.replace(/\D/g, "");
    return digits.length >= 10 ? `https://wa.me/${digits}?text=${encodeURIComponent(text.slice(0, 3500))}` : null;
  }
  if (ch.type === "phone") {
    const first = ch.value.split("/")[0].replace(/[^\d+]/g, "");
    return first ? `tel:${first}` : null;
  }
  if (ch.type === "portal" && /^https?:\/\//.test(ch.value)) return ch.value;
  return null;
}

const CH_ICON: Record<Channel["type"], string> = { portal: "🌐", app: "📱", phone: "📞", whatsapp: "💬", sms: "✉️" };

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CaseView({ c, isNew }: { c: Case; isNew?: boolean }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [ref, setRef] = useState("");
  const [filedOn, setFiledOn] = useState(todayISO());
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [showTimeline, setShowTimeline] = useState(false);

  const letter = currentLetter(c);
  const update = (next: Case) => casesStore.save(next);
  const a = c.authority;

  async function copy() {
    await navigator.clipboard.writeText(letter.body);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function share() {
    const text = c.shareText ?? c.title;
    if (navigator.share) await navigator.share({ title: c.title, text }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }

  async function escalate() {
    setEvents([]);
    setRunning(true);
    const got: AgentEvent[] = [];
    try {
      await streamAgent("/api/escalate", { case: { ...c, photo: undefined }, language: c.language }, (ev) => {
        got.push(ev);
        setEvents([...got]);
        if (ev.type === "escalation") update(addEscalation(c, ev.draft));
      });
    } finally {
      setRunning(false);
    }
  }

  function resolve() {
    update(markResolved(c));
    fetch("/api/pins", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: c.id, status: "resolved" }) }).catch(() => {});
  }

  const overdue = isOverdue(c);
  const filingChannels: Channel[] = c.level === 0 ? a.channels : [];

  return (
    <div className="space-y-4">
      <Link href="/cases" className="text-sm text-brand-700">← All cases</Link>

      {isNew && c.level === 0 && c.status === "drafted" && (
        <div className="rounded-xl bg-brand-600 p-3 text-sm text-white">✅ Your complaint is ready. File it below, then come back and add the reference number so CivicFix can track the deadline.</div>
      )}

      <section className="card overflow-hidden">
        {c.photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.photo} alt="" className="max-h-64 w-full object-cover" />
        )}
        <div className="space-y-2 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip c={c} />
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${SEVERITY_CLS[c.severity]}`}>{c.severity}</span>
            <span className="text-xs text-black/40">{c.id}</span>
            {c.demo && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">demo</span>}
          </div>
          <h1 className="text-xl font-bold leading-snug">{c.title}</h1>
          <p className="text-sm text-black/70">{c.description}</p>
          <p className="text-xs text-black/50">📍 {[c.landmark, c.address].filter(Boolean).join(" · ") || `${c.lat}, ${c.lon}`}</p>
          {c.duplicateOf && <p className="rounded-lg bg-sky-50 p-2 text-xs text-sky-800">Someone already reported this spot ({c.duplicateOf}). Filing again with their reference makes the complaint harder to ignore.</p>}
          {a.urgent && c.status !== "resolved" && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-800">⚠️ This is a safety hazard. If someone is in immediate danger, call <b>112</b>.</p>}
        </div>
      </section>

      <section className={`card p-4 ${overdue ? "ring-2 ring-amber-400" : ""}`}>
        <span className="label">Next step</span>
        <p className="font-medium">{nextAction(c)}</p>
        {c.dueOn && c.status !== "resolved" && (
          <button type="button" className="mt-2 text-sm text-brand-700 underline" onClick={() => download(`civicfix-${c.id}-reminder.ics`, reminderIcs(c, location.origin), "text/calendar")}>
            📅 Add a reminder for {c.dueOn} to my calendar
          </button>
        )}
      </section>

      <section className="card space-y-3 p-4">
        <div className="flex items-center justify-between">
          <span className="label">{c.level === 0 ? "Your complaint" : letter.title}</span>
          <span className="text-xs text-black/40">{c.language}</span>
        </div>
        {letter.recipient && <p className="text-sm"><b>Send to:</b> {letter.recipient}</p>}
        {letter.channel && <p className="text-sm"><b>How:</b> {letter.channel}</p>}
        <div className="letter max-h-96 overflow-auto">{letter.body}</div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={copy}>{copied ? "Copied ✓" : "Copy letter"}</button>
          <button type="button" className="btn-ghost" onClick={() => download(`${c.id}-level${c.level}.txt`, letter.body, "text/plain")}>Download .txt</button>
          {c.level === 0 && <button type="button" className="btn-ghost" onClick={share}>Share publicly</button>}
        </div>
        <p className="text-xs text-black/50">Replace the [placeholders] with your details before sending.</p>
      </section>

      {filingChannels.length > 0 && c.status === "drafted" && (
        <section className="card space-y-3 p-4">
          <span className="label">Where to file · {a.body}</span>
          <ul className="space-y-2">
            {filingChannels.map((ch, i) => {
              const href = channelHref(ch, letter.body);
              return (
                <li key={i} className="flex items-start gap-3 rounded-xl bg-paper p-3 text-sm">
                  <span className="text-lg">{CH_ICON[ch.type]}</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{ch.label}</div>
                    <div className="break-words text-black/60">{ch.value}</div>
                  </div>
                  {href && (
                    <a className="btn-ghost shrink-0 px-3 py-1.5 text-xs" href={href} target="_blank" rel="noreferrer">
                      {ch.type === "whatsapp" ? "Send" : ch.type === "phone" ? "Call" : "Open"}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
          {a.jurisdictionNote && <p className="text-xs text-black/60">ℹ️ {a.jurisdictionNote}</p>}
          <p className="text-xs text-black/40">Contacts last checked {a.kbLastReviewed}. Please verify before filing.</p>
        </section>
      )}

      {c.status === "drafted" && (
        <section className="card space-y-3 p-4">
          <span className="label">{c.level === 0 ? "I've filed it" : `I've sent the level ${c.level} letter`}</span>
          <div className="grid gap-3 sm:grid-cols-2">
            {c.level === 0 && (
              <div>
                <label className="label" htmlFor="ref">Complaint / ticket number</label>
                <input id="ref" className="input" placeholder="from the SMS or portal" value={ref} onChange={(e) => setRef(e.target.value)} />
              </div>
            )}
            <div>
              <label className="label" htmlFor="fd">Date filed</label>
              <input id="fd" type="date" className="input" max={todayISO()} value={filedOn} onChange={(e) => setFiledOn(e.target.value)} />
            </div>
          </div>
          <button type="button" className="btn-primary" onClick={() => update(markFiled(c, ref, filedOn))}>Mark as filed &amp; start the clock</button>
        </section>
      )}

      {(c.status === "filed" || c.status === "escalated") && (
        <section className="card space-y-3 p-4">
          <span className="label">Did it get fixed?</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={resolve}>🎉 Yes, it&apos;s fixed</button>
            {c.level < 3 && (
              <button type="button" className={canEscalate(c) ? "btn-warn" : "btn-ghost"} disabled={running} onClick={escalate}>
                {running ? "Drafting…" : `${canEscalate(c) ? "" : "Escalate early: "}Draft level ${c.level + 1} (${a.escalation.find((s) => s.level === c.level + 1)?.title})`}
              </button>
            )}
          </div>
          <ol className="flex gap-1 text-[11px] text-black/50">
            {["Complaint", ...a.escalation.map((s) => s.title)].map((t, i) => (
              <li key={t} className={`flex-1 rounded-md px-2 py-1 text-center ${i <= c.level ? "bg-brand-100 text-brand-700" : "bg-black/5"}`}>{t}</li>
            ))}
          </ol>
          <AgentTrace events={events} running={running} />
        </section>
      )}

      {c.lat !== undefined && c.lon !== undefined && (
        <section className="card p-2">
          <MapView className="h-48" center={{ lat: c.lat, lon: c.lon }} markers={[{ lat: c.lat, lon: c.lon, color: "#e11d48" }]} />
        </section>
      )}

      <section className="card p-4">
        <button type="button" className="label flex w-full justify-between" onClick={() => setShowTimeline((s) => !s)}>
          <span>Timeline ({c.events.length})</span><span>{showTimeline ? "−" : "+"}</span>
        </button>
        {showTimeline && (
          <ol className="mt-2 space-y-3 border-l-2 border-brand-100 pl-4 text-sm">
            {c.events.map((e, i) => (
              <li key={i}>
                <div className="font-medium">{e.title}</div>
                <div className="text-xs text-black/50">{e.at.slice(0, 10)}{e.referenceNo ? ` · ref ${e.referenceNo}` : ""}{e.recipient ? ` · to ${e.recipient}` : ""}</div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <button
        type="button"
        className="text-xs text-red-600 underline"
        onClick={() => {
          if (confirm("Delete this case from this device?")) {
            router.push("/cases");
            casesStore.remove(c.id);
          }
        }}
      >
        Delete this case
      </button>
    </div>
  );
}
