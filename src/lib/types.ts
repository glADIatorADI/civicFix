// Shared types used by the API routes and the browser.

export type Severity = "low" | "medium" | "high" | "urgent";
export type CaseStatus = "drafted" | "filed" | "escalated" | "resolved";
export type Language = "English" | "Hindi" | "Marathi" | "Kannada" | "Tamil";
export const LANGUAGES: Language[] = ["English", "Hindi", "Marathi", "Kannada", "Tamil"];

export interface Channel {
  type: "portal" | "app" | "phone" | "whatsapp" | "sms";
  label: string;
  value: string;
}

export interface EscalationStep {
  level: number;
  title: string;
  to: string;
  channel: string;
  wait_days: number;
}

export interface Authority {
  cityKey: string;
  city: string;
  state: string;
  body: string;
  department: string;
  category: string;
  categoryLabel: string;
  slaDays: number;
  urgent: boolean;
  channels: Channel[];
  jurisdictionNote: string;
  escalation: EscalationStep[];
  rti: { fee: string; reply_days: number; language: string };
  kbLastReviewed: string;
}

export interface CaseEvent {
  at: string; // ISO timestamp
  kind: "created" | "filed" | "escalation_drafted" | "escalation_filed" | "resolved" | "note";
  level?: number;
  title: string;
  body?: string;
  recipient?: string;
  channel?: string;
  referenceNo?: string;
  dueOn?: string;
}

export interface Case {
  id: string;
  createdAt: string;
  title: string;
  category: string;
  severity: Severity;
  description: string;
  lat?: number;
  lon?: number;
  address?: string;
  landmark?: string;
  language: Language;
  authority: Authority;
  complaintText: string;
  shareText?: string;
  duplicateOf?: string;
  photo?: string; // small JPEG data URL, kept only on the user's device
  status: CaseStatus;
  level: number; // 0 = original complaint, 1..3 = escalation levels
  referenceNo?: string;
  filedOn?: string; // YYYY-MM-DD
  dueOn?: string; // YYYY-MM-DD
  resolvedOn?: string;
  events: CaseEvent[];
  demo?: boolean;
}

export interface ReportInput {
  imageBase64?: string; // JPEG, already resized + metadata-stripped in the browser
  lat?: number;
  lon?: number;
  address?: string;
  landmark?: string;
  notes?: string;
  hint?: string; // optional category hint chosen by the user
  language: Language;
}

export interface EscalationDraft {
  level: number;
  title: string;
  recipient: string;
  channel: string;
  subject: string;
  letter: string;
}

// Events streamed to the browser while an agent works (NDJSON, one per line).
export type AgentEvent =
  | { type: "status"; text: string }
  | { type: "thought"; text: string }
  | { type: "tool"; name: string; input: Record<string, unknown>; summary: string }
  | { type: "case"; case: Case }
  | { type: "escalation"; draft: EscalationDraft }
  | { type: "rejected"; reason: string }
  | { type: "error"; message: string }
  | { type: "done"; turns: number; demo: boolean };
