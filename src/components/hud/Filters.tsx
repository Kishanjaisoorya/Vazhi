"use client";

import { useMemo } from "react";
import { useTripStore } from "@/lib/store";
import { CATEGORIES, TRANSPORTS } from "@/lib/catalog";
import { Category, Transport } from "@/lib/types";

/**
 * What the map shows, by category and by how you get there. The category
 * toggles double as the map's legend: each carries its pin's colour and glyph.
 */
export function Filters() {
  const filters = useTripStore((s) => s.filters);
  const spots = useTripStore((s) => s.spots);
  const toggleCategory = useTripStore((s) => s.toggleCategory);
  const toggleTransport = useTripStore((s) => s.toggleTransport);

  const counts = useMemo(() => {
    const m = new Map<Category, number>();
    for (const s of spots) m.set(s.category, (m.get(s.category) ?? 0) + 1);
    return m;
  }, [spots]);

  return (
    <div className="mt-2 space-y-1.5">
      <div role="group" aria-label="Categories on the map" className="grid grid-cols-2 gap-1.5">
        {Category.options.map((id) => {
          const { plural, color, icon: Icon } = CATEGORIES[id];
          const on = filters.categories.has(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => toggleCategory(id)}
              title={`${on ? "Hide" : "Show"} ${plural.toLowerCase()}`}
              className="chip">
              <span
                className="grid size-[18px] shrink-0 place-items-center rounded-[5px] text-white"
                style={{ background: on ? color : "var(--color-line-2)" }}>
                <Icon className="size-3" strokeWidth={2.4} />
              </span>
              <span className="min-w-0 flex-1 truncate text-left">{plural}</span>
              <span className="tabular-nums text-ink-3">{counts.get(id) ?? 0}</span>
            </button>
          );
        })}
      </div>

      <div role="group" aria-label="Ways of getting there on the map" className="grid grid-cols-5 gap-1.5">
        {Transport.options.map((id) => {
          const { label, icon: Icon } = TRANSPORTS[id];
          const on = filters.transports.has(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => toggleTransport(id)}
              title={
                id === "train"
                  ? `${on ? "Hide" : "Show"} places you reach by train, and the railway stations of the selected district`
                  : `${on ? "Hide" : "Show"} places you reach by ${label.toLowerCase()}`
              }
              className="chip justify-center gap-1 px-1">
              <Icon className="size-3.5 shrink-0" />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
