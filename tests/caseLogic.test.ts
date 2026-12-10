import { describe, expect, it } from "vitest";
import { findAuthority } from "@/lib/authorities";
import { addDays, addEscalation, canEscalate, currentLetter, isOverdue, markFiled, markResolved, nextAction } from "@/lib/caseLogic";
import { reminderIcs } from "@/lib/ics";
import type { Case } from "@/lib/types";

function makeCase(): Case {
  return {
    id: "CF-ABC123DEF0",
    createdAt: "2026-12-01T10:00:00.000Z",
    title: "Pothole on Karve Road",
    category: "pothole",
    severity: "high",
    description: "Deep pothole",
    language: "English",
    authority: findAuthority("Pune", "pothole"),
    complaintText: "Subject: Pothole\nTo: PMC",
    status: "drafted",
    level: 0,
    events: [{ at: "2026-12-01T10:00:00.000Z", kind: "created", level: 0, title: "Complaint drafted" }],
  };
}

describe("case lifecycle", () => {
  it("adds days across month boundaries", () => {
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
  });

  it("sets the follow-up date from the category's response time when filed", () => {
    const c = markFiled(makeCase(), "PMC-778812", "2026-12-01");
    expect(c.status).toBe("filed");
    expect(c.referenceNo).toBe("PMC-778812");
    expect(c.dueOn).toBe("2026-12-08"); // potholes: 7 days
    expect(c.events.at(-1)?.title).toBe("Complaint filed");
  });

  it("is overdue only after the due date", () => {
    const c = markFiled(makeCase(), "X1", "2026-12-01");
    expect(isOverdue(c, "2026-12-08")).toBe(false);
    expect(isOverdue(c, "2026-12-09")).toBe(true);
    expect(canEscalate(c, "2026-12-09")).toBe(true);
    expect(nextAction(c, "2026-12-09")).toMatch(/escalate to level 1/);
  });

  it("walks through all three escalation levels", () => {
    let c = markFiled(makeCase(), "X1", "2026-11-01");
    for (const level of [1, 2, 3]) {
      c = addEscalation(c, { level, title: `L${level}`, recipient: "R", channel: "C", subject: "S", letter: `Letter ${level}` });
      expect(c.level).toBe(level);
      expect(c.status).toBe("drafted");
      expect(currentLetter(c).body).toBe(`Letter ${level}`);
      c = markFiled(c, "", "2026-11-20");
      expect(c.status).toBe("escalated");
      expect(c.referenceNo).toBe("X1"); // the original reference number is kept
    }
    expect(c.dueOn).toBe("2026-12-20"); // RTI: 30 days
    expect(canEscalate(c, "2027-01-01")).toBe(false); // nothing beyond RTI
    expect(nextAction(c, "2027-01-01")).toMatch(/First Appeal/);
  });

  it("stops being overdue once resolved", () => {
    const c = markResolved(markFiled(makeCase(), "X1", "2026-11-01"), "Fixed!");
    expect(c.status).toBe("resolved");
    expect(isOverdue(c, "2027-01-01")).toBe(false);
  });

  it("builds a calendar reminder on the due date", () => {
    const ics = reminderIcs(markFiled(makeCase(), "PMC-1", "2026-12-01"), "https://civicfix.example");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261208");
    expect(ics).toContain("escalate to level 1");
    expect(ics.split("\r\n")[0]).toBe("BEGIN:VCALENDAR");
  });
});
