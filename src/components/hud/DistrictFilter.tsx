"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronDown, Map as MapIcon, Search, TrainFront, X } from "lucide-react";
import { useTripStore } from "@/lib/store";
import { useOutsideClick } from "@/lib/useOutsideClick";
import { cx } from "@/lib/cx";

/** Narrow the map, the list and the search to one district. */
export function DistrictFilter() {
  const districts = useTripStore((s) => s.districts);
  const spots = useTripStore((s) => s.spots);
  const selected = useTripStore((s) => s.filters.district);
  const setDistrict = useTripStore((s) => s.setDistrictFilter);
  const trainEnabled = useTripStore((s) => s.filters.transports.has("train"));
  const railwayStations = useTripStore((s) => s.railwayStations);
  const railwayStatus = useTripStore((s) => s.railwayStatus);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  useOutsideClick(rootRef, () => setOpen(false), open);

  const placeCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of spots) if (s.district) m.set(s.district, (m.get(s.district) ?? 0) + 1);
    return m;
  }, [spots]);

  // Stations come tagged with their district, so this is one pass over the list.
  const stationCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (!trainEnabled) return m;
    for (const st of railwayStations) m.set(st.district, (m.get(st.district) ?? 0) + 1);
    return m;
  }, [trainEnabled, railwayStations]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? districts.filter((d) => d.toLowerCase().includes(q)) : districts;
  }, [districts, query]);

  const pick = (d: string | null) => {
    setDistrict(d);
    setOpen(false);
    setQuery("");
  };

  const stationsHere = selected ? (stationCounts.get(selected) ?? 0) : 0;

  /** The numbers at the end of a row: railway stations (while Train is on) and saved places. */
  const tally = (stations: number, places: number) => (
    <span className="flex shrink-0 items-center gap-2.5 text-xs font-normal tabular-nums text-ink-3">
      {trainEnabled && stations > 0 && (
        <span className="flex items-center gap-1" title={`${stations} railway station${stations === 1 ? "" : "s"}`}>
          <TrainFront className="size-3" />
          {stations}
        </span>
      )}
      {places > 0 && (
        <span className="text-ink-2">
          {places} {places === 1 ? "place" : "places"}
        </span>
      )}
    </span>
  );

  return (
    <div ref={rootRef} className="relative">
      <div className="field pr-1">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-haspopup="listbox"
          className="flex min-w-0 flex-1 items-center gap-2 self-stretch pl-2.5 text-left outline-none">
          <MapIcon className="size-4 shrink-0 text-ink-3" />
          <span className={cx("min-w-0 flex-1 truncate", selected ? "font-medium text-ink" : "text-ink-2")}>
            {selected ?? "All districts"}
          </span>
          {trainEnabled && selected && (
            <span
              className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-ink-3"
              title={
                railwayStatus === "loading"
                  ? "Loading railway stations…"
                  : `${stationsHere} railway station${stationsHere === 1 ? "" : "s"} in ${selected}`
              }>
              <TrainFront className="size-3.5" />
              {railwayStatus === "loading" ? "…" : stationsHere}
            </span>
          )}
          {!selected && <ChevronDown className={cx("mr-1.5 size-4 shrink-0 text-ink-3 transition-transform", open && "rotate-180")} />}
        </button>
        {selected && (
          <button
            type="button"
            onClick={() => pick(null)}
            aria-label="Clear district filter"
            title="Back to all districts"
            className="grid size-7 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-sand hover:text-ink">
            <X className="size-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="panel pop-down absolute inset-x-0 top-full z-30 mt-1.5 flex max-h-[min(60dvh,420px)] flex-col p-1.5">
          <div className="field mb-1 shrink-0 gap-2 px-2.5">
            <Search className="size-3.5 shrink-0 text-ink-3" />
            <input
              autoFocus
              placeholder="Find a district"
              aria-label="Find a district"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 bg-transparent"
            />
          </div>

          <ul role="listbox" aria-label="Districts" className="scroll-area min-h-0 overflow-y-auto">
            {!query.trim() && (
              <li>
                <button type="button" role="option" aria-selected={!selected} onClick={() => pick(null)} className="menu-item">
                  <span className="flex-1">All districts</span>
                  {tally(railwayStations.length, spots.length)}
                </button>
              </li>
            )}
            {filtered.length === 0 && (
              <li className="px-2 py-2 text-xs text-ink-3">
                {districts.length === 0 ? "Loading districts…" : "No district by that name."}
              </li>
            )}
            {filtered.map((d) => (
              <li key={d}>
                <button type="button" role="option" aria-selected={d === selected} onClick={() => pick(d)} className="menu-item">
                  <span className="min-w-0 flex-1 truncate">{d}</span>
                  {tally(stationCounts.get(d) ?? 0, placeCounts.get(d) ?? 0)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
