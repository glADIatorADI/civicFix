// Pure functions for a case's lifecycle: filed -> (overdue) -> escalated -> ... -> resolved.
// Kept free of browser APIs so they can be unit-tested.
import { escalationStep } from "./authorities";
import type { Case, EscalationDraft } from "./types";

export const todayISO = (d = new Date()) => {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
};

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((Date.parse(`${toISO}T00:00:00Z`) - Date.parse(`${fromISO}T00:00:00Z`)) / 86_400_000);
}

/** How long to wait after filing at the case's current level before escalating. */
export function waitDays(c: Case): number {
  return c.level === 0 ? c.authority.slaDays : (escalationStep(c.authority, c.level)?.wait_days ?? 7);
}

export function isOverdue(c: Case, today = todayISO()): boolean {
  return (c.status === "filed" || c.status === "escalated") && !!c.dueOn && c.dueOn < today;
}

export function canEscalate(c: Case, today = todayISO()): boolean {
  return isOverdue(c, today) && c.level < 3;
}

/** The step the citizen should take next, in plain words. */
export function nextAction(c: Case, today = todayISO()): string {
  if (c.status === "resolved") return "Resolved. Nothing more to do.";
  if (c.status === "drafted") return c.level === 0 ? "File the complaint using one of the channels below, then note the reference number here." : `File the level ${c.level} letter, then mark it as filed.`;
  if (!c.dueOn) return "Waiting for a response.";
  if (c.dueOn >= today) return `Waiting for action. Follow up after ${c.dueOn} (${daysBetween(today, c.dueOn)} day(s) left).`;
  if (c.level < 3) return `No action by ${c.dueOn}. Time to escalate to level ${c.level + 1}.`;
  return "The RTI reply is overdue. You can file a First Appeal with the First Appellate Authority of the same office.";
}

export function markFiled(c: Case, referenceNo: string, filedOn = todayISO()): Case {
  const dueOn = addDays(filedOn, waitDays(c));
  const isFirst = c.level === 0;
  return {
    ...c,
    status: isFirst ? "filed" : "escalated",
    referenceNo: isFirst ? referenceNo.trim() || c.referenceNo : c.referenceNo,
    filedOn: isFirst ? filedOn : c.filedOn,
    dueOn,
    events: [
      ...c.events,
      {
        at: `${filedOn}T00:00:00.000Z`,
        kind: isFirst ? "filed" : "escalation_filed",
        level: c.level,
        title: isFirst ? "Complaint filed" : `Level ${c.level} filed`,
        referenceNo: referenceNo.trim() || undefined,
        dueOn,
        body: `Follow up after ${dueOn}.`,
      },
    ],
  };
}

export function addEscalation(c: Case, d: EscalationDraft): Case {
  return {
    ...c,
    level: d.level,
    status: "drafted", // drafted at the new level until the citizen files it
    dueOn: undefined,
    events: [
      ...c.events,
      { at: new Date().toISOString(), kind: "escalation_drafted", level: d.level, title: `Level ${d.level}: ${d.title}`, body: d.letter, recipient: d.recipient, channel: d.channel },
    ],
  };
}

export function markResolved(c: Case, note = ""): Case {
  const today = todayISO();
  return {
    ...c,
    status: "resolved",
    resolvedOn: today,
    events: [...c.events, { at: new Date().toISOString(), kind: "resolved", title: "Marked resolved", body: note || undefined }],
  };
}

/** The most recent letter for the current level (the original complaint at level 0). */
export function currentLetter(c: Case): { title: string; body: string; recipient?: string; channel?: string } {
  if (c.level === 0) return { title: "Complaint", body: c.complaintText };
  const ev = [...c.events].reverse().find((e) => e.kind === "escalation_drafted" && e.level === c.level);
  return { title: ev?.title ?? `Level ${c.level}`, body: ev?.body ?? "", recipient: ev?.recipient, channel: ev?.channel };
}
