"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, X, MapPin, Plus, Loader2 } from "lucide-react";
import { useTripStore } from "@/lib/store";
import { DEFAULT_SPOT_CATEGORY, DEFAULT_SPOT_TRANSPORT, TN_BOUNDS } from "@/lib/types";
import { searchPlaces, type GeoResult } from "@/lib/geocode";
import { findFeatureByName, findDistrictName, pointInFeature, type DistrictFeature } from "@/lib/geo";
import { useOutsideClick } from "@/lib/useOutsideClick";
import { openNewSpot } from "@/lib/revealSpot";

function bboxOf(f: DistrictFeature): [number, number, number, number] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const visit = (ring: [number, number][]) => {
    for (const [x, y] of ring) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  };
  if (f.geometry.type === "Polygon") (f.geometry.coordinates as [number, number][][]).forEach(visit);
  else (f.geometry.coordinates as [number, number][][][]).forEach((p) => p.forEach(visit));
  return [minX, minY, maxX, maxY];
}

/** "temple", "suburb", "town"… Nominatim often returns several identically named rows. */
function kindOf(r: GeoResult): string | null {
  const type = (r.type ?? "").toLowerCase();
  const category = (r.category ?? "").toLowerCase();
  let raw = type;
  if (type === "administrative" || category === "boundary") raw = "area";
  else if (!type || type === "yes" || type === "unclassified") raw = category;
  return raw ? raw.replace(/_/g, " ") : null;
}

const LIST_ID = "place-search-results";

export function PlaceSearch() {
  const districtFeatures = useTripStore((s) => s.districtFeatures);
  const selectedDistrict = useTripStore((s) => s.filters.district);
  const flyTo = useTripStore((s) => s.flyTo);
  const setSearchPin = useTripStore((s) => s.setSearchPin);
  const addSpot = useTripStore((s) => s.addSpot);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0); // keyboard-highlighted row
  const abortRef = useRef<AbortController | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const showList = open && query.trim().length >= 2;
  useOutsideClick(rootRef, () => setOpen(false), showList);

  // Search box: the whole TN, or — when a district is filtered — just that district.
  const selectedFeature = useMemo(
    () => (selectedDistrict ? findFeatureByName(selectedDistrict, districtFeatures) : undefined),
    [selectedDistrict, districtFeatures],
  );
  const bbox = useMemo<[number, number, number, number]>(
    () => (selectedFeature ? bboxOf(selectedFeature) : (TN_BOUNDS as [number, number, number, number])),
    [selectedFeature],
  );

  // Debounced geocoding. Only the newest request may touch the spinner or the
  // results: a superseded (aborted) one returns silently instead of hiding the
  // spinner while the newer request is still in flight.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      abortRef.current?.abort();
      abortRef.current = null;
      setResults([]); setLoading(false); setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    const t = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        let found = await searchPlaces(q, bbox, ctrl.signal);
        if (ctrl.signal.aborted) return;
        // When a district is active, keep only results inside its polygon.
        if (selectedFeature) found = found.filter((r) => pointInFeature(r.lng, r.lat, selectedFeature));
        setResults(found);
        setActive(0);
      } catch (e) {
        if (ctrl.signal.aborted || (e as Error).name === "AbortError") return;
        setError("Couldn't reach the search service.");
      } finally {
        if (abortRef.current === ctrl) setLoading(false);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [query, bbox, selectedFeature]);

  // Keep the highlighted row in view while arrowing through a long list.
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const choose = (r: GeoResult) => {
    const district = districtFeatures.length
      ? findDistrictName(r.lng, r.lat, districtFeatures)
      : undefined;
    setSearchPin({ lng: r.lng, lat: r.lat, label: r.name, district });
    flyTo(r.lng, r.lat, 14);
    setOpen(false);
    setQuery(r.name);
  };

  const addCurrent = (r: GeoResult) => {
    const district = districtFeatures.length
      ? findDistrictName(r.lng, r.lat, districtFeatures)
      : undefined;
    const id = crypto.randomUUID();
    addSpot({
      id,
      name: r.name,
      lng: r.lng,
      lat: r.lat,
      category: DEFAULT_SPOT_CATEGORY,
      transport: DEFAULT_SPOT_TRANSPORT,
      status: "pending",
      district,
    });
    setSearchPin(null);
    setOpen(false);
    setQuery("");
    setResults([]);
    openNewSpot(id); // open the drawer so the user can fine-tune category/notes
  };

  const clear = () => {
    setQuery("");
    setResults([]);
    setError(null);
    setSearchPin(null);
    setOpen(false);
  };

  // ↑/↓ move the highlight, Enter picks it (Ctrl/⌘+Enter adds it), Escape closes then clears.
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      if (showList) { e.preventDefault(); setOpen(false); }
      else if (query) { e.preventDefault(); clear(); }
      return;
    }
    const n = results.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) { setOpen(true); return; }
      if (n) setActive((i) => (i + 1) % n);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (n) setActive((i) => (i - 1 + n) % n);
    } else if (e.key === "Enter") {
      if (!showList || !n) return;
      e.preventDefault();
      const r = results[Math.min(active, n - 1)];
      if (e.ctrlKey || e.metaKey) addCurrent(r);
      else choose(r);
    }
  };

  const activeOptionId = showList && results[active] ? `${LIST_ID}-${results[active].id}` : undefined;

  return (
    // Static below md so the results list spans the whole top bar, not just the search field.
    <div ref={rootRef} className="w-full md:relative">
      <div className="glass flex items-center gap-2 px-3.5 py-2.5">
        <Search className="size-4 text-gray-500 shrink-0" />
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-label="Search places"
          aria-expanded={showList}
          aria-controls={LIST_ID}
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder={
            selectedDistrict ? `Search places in ${selectedDistrict}…` : "Search places in Tamil Nadu…"
          }
          className="flex-1 min-w-0 bg-transparent text-sm text-gray-900 placeholder-gray-400 outline-none"
        />
        {loading && <Loader2 className="size-4 text-gray-400 animate-spin shrink-0" aria-label="Searching" />}
        {!!query && !loading && (
          <button onClick={clear} className="rounded-full p-0.5 text-gray-500 hover:bg-gray-200 shrink-0" aria-label="Clear search">
            <X className="size-4" />
          </button>
        )}
      </div>

      {selectedDistrict && (
        <div className="mt-1 ml-1 inline-flex items-center gap-1 text-[11px] text-amber-700">
          <MapPin className="size-3" /> Limited to {selectedDistrict}
        </div>
      )}

      <AnimatePresence>
        {showList && (
          <motion.div
            ref={listRef}
            id={LIST_ID}
            role="listbox"
            aria-label="Search results"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="glass absolute left-0 right-0 top-full z-30 mt-2 max-h-[55vh] overflow-y-auto p-1.5">
            {error && <div className="px-3 py-3 text-xs text-red-500">{error}</div>}
            {!error && !loading && results.length === 0 && (
              <div className="px-3 py-3 text-xs text-gray-400 italic">
                No matching place found{selectedDistrict ? ` in ${selectedDistrict}` : " in Tamil Nadu"}.
              </div>
            )}
            {results.map((r, i) => {
              const kind = kindOf(r);
              const isActive = i === active;
              return (
                <div
                  key={r.id}
                  id={`${LIST_ID}-${r.id}`}
                  role="option"
                  aria-selected={isActive}
                  data-active={isActive || undefined}
                  onMouseEnter={() => setActive(i)}
                  className={`group flex items-center gap-2 rounded-lg px-2.5 py-2 ${isActive ? "bg-gray-100" : ""}`}>
                  <button onClick={() => choose(r)} tabIndex={-1} className="flex flex-1 items-center gap-2.5 text-left min-w-0">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-600">
                      <MapPin className="size-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-gray-900">{r.name}</span>
                        {kind && (
                          <span className="shrink-0 rounded-full bg-gray-200/70 px-1.5 py-px text-[10px] uppercase tracking-wide text-gray-600">
                            {kind}
                          </span>
                        )}
                      </span>
                      {r.context && <span className="block truncate text-[11px] text-gray-500">{r.context}</span>}
                    </span>
                  </button>
                  {/* Always visible (not hover-revealed) so it works on touch screens too. */}
                  <button
                    onClick={() => addCurrent(r)}
                    tabIndex={-1}
                    title="Add to my trip"
                    className="flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-800 transition-colors hover:bg-amber-500 hover:text-white">
                    <Plus className="size-3" /> Add
                  </button>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
