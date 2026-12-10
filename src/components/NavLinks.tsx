"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isOverdue } from "@/lib/caseLogic";
import { useCases } from "@/lib/client/store";

export function NavLinks() {
  const path = usePathname();
  const cases = useCases();
  const due = cases.filter((c) => isOverdue(c)).length;
  const link = (href: string, label: string, badge?: number) => (
    <Link
      href={href}
      className={`relative rounded-lg px-2.5 py-1.5 text-sm font-medium ${path === href ? "bg-brand-50 text-brand-700" : "text-black/60 hover:text-black"}`}
    >
      {label}
      {badge ? (
        <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">{badge}</span>
      ) : null}
    </Link>
  );
  return (
    <nav className="flex items-center gap-1">
      {link("/", "Report")}
      {link("/cases", "My cases", due)}
      {link("/map", "Map")}
    </nav>
  );
}
