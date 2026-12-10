// A calendar reminder (.ics) for the follow-up date, so citizens don't need to keep the app open.
import type { Case } from "./types";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

export function reminderIcs(c: Case, appUrl: string): string {
  if (!c.dueOn) throw new Error("Case has no follow-up date");
  const day = c.dueOn.replace(/-/g, "");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const next = c.level < 3 ? `escalate to level ${c.level + 1}` : "file a First Appeal";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CivicFix//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${c.id}-L${c.level}@civicfix`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day}`,
    `SUMMARY:${esc(`CivicFix: check "${c.title}"`)}`,
    `DESCRIPTION:${esc(`If it isn't fixed, open CivicFix and ${next}. Reference: ${c.referenceNo ?? "—"}. ${appUrl}/cases?id=${c.id}`)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:PT9H",
    "DESCRIPTION:CivicFix follow-up",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
