"use client";

import { useEffect } from "react";
import { track } from "@/lib/tracking";

/** Records a search once per term per visit. */
export function SearchTracker({ term }: { term: string }) {
  useEffect(() => {
    const k = `ds_s_${term.toLowerCase()}`;
    try {
      if (sessionStorage.getItem(k)) return;
      sessionStorage.setItem(k, "1");
    } catch {
      /* ignore */
    }
    track("Search", { searchString: term.slice(0, 100) });
  }, [term]);
  return null;
}
