"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, X, MapPin, Plus, Loader2 } from "lucide-react";
import { useTripStore } from "@/lib/store";
import { TN_BOUNDS } from "@/lib/types";
import { searchPlaces, type GeoResult } from "@/lib/geocode";
import { findFeatureByName, findDistrictName, pointInFeature, type DistrictFeature } from "@/lib/geo";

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

export function PlaceSearch() {
  const districtFeatures = useTripStore((s) => s.districtFeatures);
  const selectedDistrict = useTripStore((s) => s.filters.district);
  const flyTo = useTripStore((s) => s.flyTo);
  const setSearchPin = useTripStore((s) => s.setSearchPin);
  const addSpot = useTripStore((s) => s.addSpot);
  const setSelected = useTripStore((s) => s.setSelected);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Search box: the whole TN, or — when a district is filtered — just that district.
  const selectedFeature = useMemo(
    () => (selectedDistrict ? findFeatureByName(selectedDistrict, districtFeatures) : undefined),
    [selectedDistrict, districtFeatures],
  );
  const bbox = useMemo<[number, number, number, number]>(
    () => (selectedFeature ? bboxOf(selectedFeature) : (TN_BOUNDS as [number, number, number, number])),
    [selectedFeature],
  );

  // Debounced geocoding
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setResults([]); setLoading(false); setError(null); return; }
    setLoading(true);
    setError(null);
    const t = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        let found = await searchPlaces(q, bbox, ctrl.signal);
        // When a district is active, keep only results inside its polygon.
        if (selectedFeature) found = found.filter((r) => pointInFeature(r.lng, r.lat, selectedFeature));
        setResults(found);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError("Couldn't reach the search service.");
      } finally {
        setLoading(false);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [query, bbox, selectedFeature]);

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
      category: "temple",
      transport: "car",
      status: "pending",
      district,
    });
    setSearchPin(null);
    setOpen(false);
    setQuery("");
    setResults([]);
    setSelected(id); // open the drawer so the user can fine-tune category/notes
  };

  const clear = () => {
    setQuery("");
    setResults([]);
    setError(null);
    setSearchPin(null);
    setOpen(false);
  };

  return (
    <div className="relative" style={{ width: "min(92vw, 420px)" }}>
      <div className="glass flex items-center gap-2 px-3.5 py-2.5">
        <Search className="size-4 text-gray-500 shrink-0" />
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder={
            selectedDistrict ? `Search places in ${selectedDistrict}…` : "Search places in Tamil Nadu…"
          }
          className="flex-1 bg-transparent text-sm text-gray-900 placeholder-gray-400 outline-none"
        />
        {loading && <Loader2 className="size-4 text-gray-400 animate-spin shrink-0" />}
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
        {open && (query.trim().length >= 2) && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="glass absolute mt-2 left-0 right-0 max-h-[55vh] overflow-y-auto p-1.5 z-30">
            {error && <div className="px-3 py-3 text-xs text-red-500">{error}</div>}
            {!error && !loading && results.length === 0 && (
              <div className="px-3 py-3 text-xs text-gray-400 italic">
                No matching place found{selectedDistrict ? ` in ${selectedDistrict}` : " in Tamil Nadu"}.
              </div>
            )}
            {results.map((r) => (
              <div
                key={r.id}
                className="group flex items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-gray-100">
                <button onClick={() => choose(r)} className="flex flex-1 items-center gap-2.5 text-left min-w-0">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-600">
                    <MapPin className="size-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-gray-900">{r.name}</span>
                    {r.context && <span className="block truncate text-[11px] text-gray-500">{r.context}</span>}
                  </span>
                </button>
                <button
                  onClick={() => addCurrent(r)}
                  title="Add to my trip"
                  className="flex shrink-0 items-center gap-1 rounded-full bg-amber-500 px-2 py-1 text-[11px] font-semibold text-white opacity-0 transition group-hover:opacity-100 hover:bg-amber-600">
                  <Plus className="size-3" /> Add
                </button>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
