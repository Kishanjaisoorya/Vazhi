"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useMemo, useRef, useState } from "react";
import { ChevronDown, MapPin, Search, TrainFront, X } from "lucide-react";
import { useTripStore } from "@/lib/store";
import { useOutsideClick } from "@/lib/useOutsideClick";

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

  // Counts of pending+completed spots per district for nicer UX
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of spots) if (s.district) m.set(s.district, (m.get(s.district) ?? 0) + 1);
    return m;
  }, [spots]);

  // Station counts per district (only when train filter is active)
  // Uses station.district (pre-tagged in the store) for O(N) tally instead of O(D·N) polygon checks.
  const stationCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (!trainEnabled || railwayStations.length === 0) return m;
    for (const st of railwayStations) {
      if (st.district) m.set(st.district, (m.get(st.district) ?? 0) + 1);
    }
    return m;
  }, [trainEnabled, railwayStations]);

  const totalStations = useMemo(() => {
    if (!trainEnabled) return 0;
    if (!selected) return railwayStations.length;
    return stationCounts.get(selected) ?? 0;
  }, [trainEnabled, selected, railwayStations.length, stationCounts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return districts;
    return districts.filter((d) => d.toLowerCase().includes(q));
  }, [districts, query]);

  return (
    <div ref={rootRef} className="relative">
      <motion.button
        whileTap={{ scale: 0.97 }}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`glass flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium min-w-[200px] ${
          selected ? "text-gray-900" : "text-gray-600"
        }`}>
        <MapPin className="size-4 text-amber-500" />
        <span className="flex-1 text-left truncate">
          {selected ?? "All districts"}
        </span>
        {trainEnabled && selected && (
          <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-full"
            title={railwayStatus === "loading" ? "Loading stations\u2026" : `${totalStations} stations in ${selected}`}>
            <TrainFront className="size-3" />
            {railwayStatus === "loading" ? "\u2026" : totalStations}
          </span>
        )}
        {selected && (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => { e.stopPropagation(); setDistrict(null); }}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.stopPropagation(); setDistrict(null); } }}
            className="rounded-full p-0.5 hover:bg-gray-200 text-gray-500"
            aria-label="Clear district filter">
            <X className="size-3.5" />
          </span>
        )}
        <ChevronDown className={`size-4 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="glass absolute mt-2 left-0 w-[min(260px,calc(100vw-6rem))] max-h-[60vh] overflow-hidden flex flex-col p-2 z-20">
            <div className="flex items-center gap-2 bg-gray-100 rounded-lg px-2.5 py-1.5">
              <Search className="size-3.5 text-gray-500" />
              <input
                autoFocus
                placeholder="Search district…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="flex-1 bg-transparent text-sm text-gray-900 placeholder-gray-400 outline-none"
              />
            </div>

            <button
              onClick={() => { setDistrict(null); setOpen(false); }}
              className={`mt-1 w-full text-left px-3 py-2 rounded-md text-sm flex items-center justify-between ${
                !selected ? "bg-amber-100 text-amber-800 font-medium" : "hover:bg-gray-100 text-gray-700"
              }`}>
              <span>All districts</span>
              <span className="flex items-center gap-2 text-xs">
                {trainEnabled && (
                  <span className="flex items-center gap-1 text-emerald-700">
                    <TrainFront className="size-3" />{railwayStations.length}
                  </span>
                )}
                <span className="text-gray-500">{spots.length}</span>
              </span>
            </button>

            <ul className="overflow-y-auto mt-1">
              {filtered.length === 0 && (
                <li className="px-3 py-2 text-xs text-gray-400 italic">No district matches.</li>
              )}
              {filtered.map((d) => {
                const active = d === selected;
                const n = counts.get(d) ?? 0;
                const sCount = stationCounts.get(d) ?? 0;
                return (
                  <li key={d}>
                    <button
                      onClick={() => { setDistrict(d); setOpen(false); }}
                      className={`w-full text-left px-3 py-2 rounded-md text-sm flex items-center justify-between gap-2 ${
                        active ? "bg-amber-100 text-amber-800 font-medium" : "hover:bg-gray-100 text-gray-700"
                      }`}>
                      <span className="truncate flex-1">{d}</span>
                      <span className="flex items-center gap-2 text-xs shrink-0">
                        {trainEnabled && (
                          <span
                            className={`flex items-center gap-1 ${sCount > 0 ? "text-emerald-700 font-semibold" : "text-gray-300"}`}
                            title={`${sCount} railway station${sCount === 1 ? "" : "s"}`}>
                            <TrainFront className="size-3" />{sCount}
                          </span>
                        )}
                        <span className={n > 0 ? "text-amber-600 font-semibold" : "text-gray-400"}>{n}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
