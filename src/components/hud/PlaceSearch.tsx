"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { LoaderCircle, MapPin, Plus, Search, X } from "lucide-react";
import { useTripStore } from "@/lib/store";
import { DEFAULT_SPOT_CATEGORY, DEFAULT_SPOT_TRANSPORT, TN_BOUNDS } from "@/lib/types";
import { searchPlaces, type GeoResult } from "@/lib/geocode";
import { bboxOfFeature, findFeatureByName, findDistrictName, pointInFeature } from "@/lib/geo";
import { useOutsideClick } from "@/lib/useOutsideClick";
import { openNewSpot } from "@/lib/revealSpot";
import { newId } from "@/lib/id";
import { cx } from "@/lib/cx";

const MAX_RESULTS = 8;

/**
 * Look a place up by name and show it on the map, or add it to the trip.
 *
 * `floating` is the phone layout: the field is a card over the map, and the
 * results hang off the whole top bar rather than off the field alone.
 */
export function PlaceSearch({ floating = false }: { floating?: boolean }) {
  const districtFeatures = useTripStore((s) => s.districtFeatures);
  const selectedDistrict = useTripStore((s) => s.filters.district);
  const searchPin = useTripStore((s) => s.searchPin);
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
  // The text put in the box by picking a result; it is a label, not a new query.
  const pickedRef = useRef<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const showList = open && query.trim().length >= 2;
  useOutsideClick(rootRef, () => setOpen(false), showList);

  // Search box: the whole state, or — when a district is filtered — just that district.
  const selectedFeature = useMemo(
    () => (selectedDistrict ? findFeatureByName(selectedDistrict, districtFeatures) : undefined),
    [selectedDistrict, districtFeatures],
  );
  const bbox = useMemo<[number, number, number, number]>(
    () => (selectedFeature ? bboxOfFeature(selectedFeature) : TN_BOUNDS),
    [selectedFeature],
  );

  // Debounced geocoding. Only the newest request may touch the spinner or the
  // results: a superseded (aborted) one returns silently instead of hiding the
  // spinner while the newer request is still in flight.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || query === pickedRef.current) {
      abortRef.current?.abort();
      abortRef.current = null;
      if (q.length < 2) setResults([]);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    const t = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const found = await searchPlaces(q, bbox, ctrl.signal);
        if (ctrl.signal.aborted) return;
        // Keep what is really inside: the selected district's polygon, else any
        // Tamil Nadu district (the search box itself also covers Bengaluru and
        // parts of Kerala). Until the polygons have loaded, go by the state name.
        const inScope = (r: GeoResult) =>
          selectedFeature
            ? pointInFeature(r.lng, r.lat, selectedFeature)
            : districtFeatures.length
              ? !!findDistrictName(r.lng, r.lat, districtFeatures)
              : (r.state ?? "").toLowerCase() === "tamil nadu";
        setResults(found.filter(inScope).slice(0, MAX_RESULTS));
        setActive(0);
      } catch (e) {
        if (ctrl.signal.aborted || (e as Error).name === "AbortError") return;
        setError("Couldn't reach the search service. Check your connection and try again.");
      } finally {
        if (abortRef.current === ctrl) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query, bbox, selectedFeature, districtFeatures]);

  // Keep the highlighted row in view while arrowing through a long list.
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);

  // The result on the map can also be added or dismissed there: the name left in the box goes with it.
  useEffect(() => {
    if (searchPin || pickedRef.current === null) return;
    pickedRef.current = null;
    setQuery("");
    setResults([]);
  }, [searchPin]);

  // "/" jumps to the search, as on most maps. Two copies of this field exist
  // (side panel and phone top bar); only the one on screen answers.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const el = inputRef.current;
      if (!el || el.offsetParent === null) return;
      e.preventDefault();
      el.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const districtOf = (r: GeoResult) =>
    districtFeatures.length ? findDistrictName(r.lng, r.lat, districtFeatures) : undefined;

  const choose = (r: GeoResult) => {
    setSearchPin({ lng: r.lng, lat: r.lat, label: r.name, district: districtOf(r) });
    flyTo(r.lng, r.lat, 14);
    setOpen(false);
    pickedRef.current = r.name;
    setQuery(r.name);
  };

  const addCurrent = (r: GeoResult) => {
    const id = newId();
    addSpot({
      id,
      name: r.name,
      lng: r.lng,
      lat: r.lat,
      category: DEFAULT_SPOT_CATEGORY,
      transport: DEFAULT_SPOT_TRANSPORT,
      status: "pending",
      district: districtOf(r),
    });
    pickedRef.current = null;
    setSearchPin(null);
    setOpen(false);
    setQuery("");
    setResults([]);
    openNewSpot(id); // straight into its editor, to set the category and the rest
  };

  const clear = () => {
    pickedRef.current = null;
    setQuery("");
    setResults([]);
    setError(null);
    setSearchPin(null);
    setOpen(false);
  };

  // ↑/↓ move the highlight, Enter shows it (Ctrl/⌘+Enter adds it), Escape closes then clears.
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

  const activeOptionId = showList && results[active] ? `${listId}-${results[active].id}` : undefined;
  const scope = selectedDistrict ?? "Tamil Nadu";

  return (
    <div ref={rootRef} className={floating ? "w-full" : "relative w-full"}>
      <div
        className={
          floating
            ? "panel flex h-11 items-center gap-2 rounded-xl pl-3 pr-1.5 focus-within:border-brand"
            : "field gap-2 pl-2.5 pr-1.5"
        }>
        <Search className="size-4 shrink-0 text-ink-3" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => { pickedRef.current = null; setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-label="Search places"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder={`Search places in ${scope}`}
          className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-3"
        />
        {loading ? (
          <LoaderCircle className="mr-1 size-4 shrink-0 animate-spin text-ink-3" aria-label="Searching" />
        ) : query ? (
          <button
            type="button"
            onClick={clear}
            aria-label="Clear search"
            className="grid size-7 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-sand hover:text-ink">
            <X className="size-4" />
          </button>
        ) : (
          !floating && <kbd className="kbd mr-1" title="Press / to search">/</kbd>
        )}
      </div>

      {showList && (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Search results"
          className="panel pop-down absolute inset-x-0 top-full z-30 mt-1.5 max-h-[55dvh] overflow-y-auto p-1">
          {error && <p className="px-2.5 py-2.5 text-xs text-danger">{error}</p>}
          {!error && !loading && results.length === 0 && (
            <p className="px-2.5 py-2.5 text-xs text-ink-3">Nothing by that name in {scope}.</p>
          )}
          {!error && loading && results.length === 0 && <p className="px-2.5 py-2.5 text-xs text-ink-3">Searching…</p>}
          {results.map((r, i) => {
            const isActive = i === active;
            return (
              <div
                key={r.id}
                id={`${listId}-${r.id}`}
                role="option"
                aria-selected={isActive}
                data-active={isActive || undefined}
                onMouseEnter={() => setActive(i)}
                className={cx("flex items-center gap-1.5 rounded-lg py-1 pl-2 pr-1", isActive && "bg-sand")}>
                <button
                  type="button"
                  onClick={() => choose(r)}
                  tabIndex={-1}
                  className="flex min-w-0 flex-1 items-center gap-2.5 py-1 text-left">
                  <MapPin className="size-4 shrink-0 text-ink-3" />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium leading-tight text-ink">{r.name}</span>
                    <span className="mt-0.5 block truncate text-xs text-ink-3">
                      {[r.kind, r.context].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </button>
                {/* Always visible (not hover-revealed), so it works on touch screens too. */}
                <button
                  type="button"
                  onClick={() => addCurrent(r)}
                  tabIndex={-1}
                  title="Add to my trip"
                  className="btn btn-outline btn-sm shrink-0">
                  <Plus className="size-3.5" /> Add
                </button>
              </div>
            );
          })}
          {results.length > 0 && !floating && (
            <p className="mt-1 border-t border-line px-2.5 pb-1 pt-2 text-[11px] text-ink-3">
              Enter shows it on the map · Ctrl + Enter adds it
            </p>
          )}
        </div>
      )}

      {selectedDistrict && !floating && (
        <p className="mt-1.5 text-xs text-ink-3">Searching within {selectedDistrict} only.</p>
      )}
    </div>
  );
}
