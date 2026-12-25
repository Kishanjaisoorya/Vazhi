"use client";

import { useMemo } from "react";
import { format, startOfToday } from "date-fns";
import { useTripStore } from "@/lib/store";
import type { Spot } from "@/lib/types";

/** The trip at a glance: how much is done, what comes next and what it adds up to. */
export function TripSummary() {
  const spots = useTripStore((s) => s.spots);

  const { visited, budget, next } = useMemo(() => {
    const today = startOfToday().getTime();
    let visited = 0;
    let budget = 0;
    let next: (Spot & { scheduledFor: string }) | undefined;
    for (const s of spots) {
      if (s.status === "completed") visited += 1;
      if (typeof s.budget === "number") budget += s.budget;
      if (s.status === "pending" && s.scheduledFor) {
        const at = Date.parse(s.scheduledFor);
        if (at >= today && (!next || at < Date.parse(next.scheduledFor))) next = { ...s, scheduledFor: s.scheduledFor };
      }
    }
    return { visited, budget, next };
  }, [spots]);

  const total = spots.length;

  return (
    <section className="px-4 pb-3.5" aria-label="Trip summary">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[13px] font-semibold text-ink">Your trip</h2>
        <p className="text-xs tabular-nums text-ink-2">
          {total === 0 ? "Nothing saved yet" : `${visited} of ${total} visited`}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Places visited"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={visited}
        className="mt-2 h-1 overflow-hidden rounded-full bg-sand-2">
        <div
          className="h-full rounded-full bg-leaf transition-[width] duration-500"
          style={{ width: total ? `${(visited / total) * 100}%` : 0 }}
        />
      </div>
      {(next || budget > 0) && (
        <dl className="mt-2.5 flex items-baseline justify-between gap-4 text-xs">
          {next && (
            <div className="flex min-w-0 gap-1.5">
              <dt className="shrink-0 text-ink-3">Next</dt>
              <dd className="truncate text-ink-2">
                {next.name}, {format(new Date(next.scheduledFor), "EEE d MMM")}
              </dd>
            </div>
          )}
          {budget > 0 && (
            <div className="ml-auto flex shrink-0 gap-1.5">
              <dt className="text-ink-3">Budget</dt>
              <dd className="tabular-nums text-ink-2">₹{budget.toLocaleString("en-IN")}</dd>
            </div>
          )}
        </dl>
      )}
    </section>
  );
}
