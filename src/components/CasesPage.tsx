"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { isOverdue, nextAction } from "@/lib/caseLogic";
import { casesStore, useCases, useHydrated } from "@/lib/client/store";
import { CaseView, StatusChip } from "./CaseView";

export function CasesPage() {
  const params = useSearchParams();
  const cases = useCases();
  const hydrated = useHydrated();
  const id = params.get("id");

  if (!hydrated) return <p className="text-sm text-black/50">Loading your cases…</p>;

  if (id) {
    const c = cases.find((x) => x.id === id);
    if (!c) return <p>Case not found on this device. <Link href="/cases" className="text-brand-700 underline">See all cases</Link></p>;
    return <CaseView c={c} isNew={params.get("new") === "1"} />;
  }

  const sorted = [...cases].sort((a, b) => Number(isOverdue(b)) - Number(isOverdue(a)) || b.createdAt.localeCompare(a.createdAt));
  const open = sorted.filter((c) => c.status !== "resolved");
  const done = sorted.filter((c) => c.status === "resolved");

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between">
        <h1 className="text-2xl font-bold">My cases</h1>
        {cases.length > 0 && (
          <button
            type="button"
            className="text-xs text-black/50 underline"
            onClick={() => {
              const url = URL.createObjectURL(new Blob([casesStore.exportJson()], { type: "application/json" }));
              Object.assign(document.createElement("a"), { href: url, download: "civicfix-cases.json" }).click();
            }}
          >
            Export backup
          </button>
        )}
      </div>
      {cases.length === 0 && (
        <div className="card p-6 text-center">
          <p className="mb-3 text-black/60">No reports yet. They&apos;re saved on this device only.</p>
          <Link href="/" className="btn-primary">Report a problem</Link>
        </div>
      )}
      {[{ title: "Open", list: open }, { title: "Resolved", list: done }].map(({ title, list }) =>
        list.length ? (
          <section key={title} className="space-y-2">
            <h2 className="label">{title} ({list.length})</h2>
            {list.map((c) => (
              <Link key={c.id} href={`/cases?id=${c.id}`} className={`card flex gap-3 p-3 ${isOverdue(c) ? "ring-2 ring-amber-400" : ""}`}>
                {c.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.photo} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-paper text-2xl">📍</span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><StatusChip c={c} /></div>
                  <div className="truncate font-semibold">{c.title}</div>
                  <div className="truncate text-xs text-black/50">{nextAction(c)}</div>
                </div>
              </Link>
            ))}
          </section>
        ) : null,
      )}
    </div>
  );
}
