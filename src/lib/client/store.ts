"use client";
// Cases live in the citizen's own browser (localStorage). No account, no server database
// holding names or complaint letters.
import { useSyncExternalStore } from "react";
import type { Case } from "../types";

const KEY = "civicfix.cases.v1";
const listeners = new Set<() => void>();
let cache: Case[] | null = null;
const EMPTY: Case[] = [];

function read(): Case[] {
  if (cache) return cache;
  try {
    cache = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Case[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(cases: Case[]) {
  cache = cases;
  try {
    localStorage.setItem(KEY, JSON.stringify(cases));
  } catch {
    // Storage full: drop photos from the oldest cases and retry once.
    const slim = cases.map((c, i) => (i > 10 ? { ...c, photo: undefined } : c));
    cache = slim;
    try { localStorage.setItem(KEY, JSON.stringify(slim)); } catch { /* give up quietly */ }
  }
  listeners.forEach((l) => l());
}

export const casesStore = {
  all: read,
  get: (id: string) => read().find((c) => c.id === id),
  save(c: Case) {
    const rest = read().filter((x) => x.id !== c.id);
    write([c, ...rest].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  },
  remove(id: string) {
    write(read().filter((c) => c.id !== id));
  },
  exportJson: () => JSON.stringify(read(), null, 2),
  subscribe(l: () => void) {
    listeners.add(l);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) {
        cache = null;
        l();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(l);
      window.removeEventListener("storage", onStorage);
    };
  },
};

export function useCases(): Case[] {
  return useSyncExternalStore(casesStore.subscribe, read, () => EMPTY);
}

/** False during server rendering and the first client render, true after hydration. */
export function useHydrated(): boolean {
  return useSyncExternalStore(() => () => {}, () => true, () => false);
}
