import { Suspense } from "react";
import { CasesPage } from "@/components/CasesPage";

export const metadata = { title: "My cases" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-sm text-black/50">Loading…</p>}>
      <CasesPage />
    </Suspense>
  );
}
