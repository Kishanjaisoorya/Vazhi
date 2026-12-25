"use client";

import { useMemo } from "react";
import { format } from "date-fns";
import { Eye, EyeOff, Plus, Star, X } from "lucide-react";
import { useTripStore } from "@/lib/store";
import { byScheduledDate, byVisitedDate, filterSpots } from "@/lib/spotFilter";
import { haversineKm, formatKm } from "@/lib/distance";
import { cx } from "@/lib/cx";
import type { Spot } from "@/lib/types";
import { CategoryBadge } from "./CategoryBadge";

/** Zoom the map settles at when a place is opened from the list: its town and surroundings. */
const OPEN_ZOOM = 11.5;

/**
 * Every saved place the filters let through: still-to-visit first (soonest
 * date on top), then the visited ones. `onPick` runs after a row is opened —
 * the phone layout uses it to get the drawer out of the map's way.
 */
export function PlacesList({ onPick }: { onPick?: () => void }) {
  const spots = useTripStore((s) => s.spots);
  const hasHydrated = useTripStore((s) => s.hasHydrated);
  const filters = useTripStore((s) => s.filters);
  const districtFeatures = useTripStore((s) => s.districtFeatures);
  const currentLocation = useTripStore((s) => s.currentLocation);
  const activeHome = useTripStore((s) => s.homes.find((h) => h.id === s.activeHomeId));
  const addMode = useTripStore((s) => s.addMode);
  const selectedId = useTripStore((s) => s.selectedId);
  const setAddMode = useTripStore((s) => s.setAddMode);
  const setSelected = useTripStore((s) => s.setSelected);
  const setPeek = useTripStore((s) => s.setPeek);
  const flyTo = useTripStore((s) => s.flyTo);
  const toggleShowCompleted = useTripStore((s) => s.toggleShowCompleted);
  const resetFilters = useTripStore((s) => s.resetFilters);

  // The visited group stays in the list when it is switched off, as a header that turns it back on.
  const { planned, visited } = useMemo(() => {
    const shown = filterSpots(spots, { ...filters, showCompleted: true }, districtFeatures);
    return {
      planned: shown.filter((s) => s.status !== "completed").sort(byScheduledDate),
      visited: shown.filter((s) => s.status === "completed").sort(byVisitedDate),
    };
  }, [spots, filters, districtFeatures]);
  const filteredOut = spots.length - planned.length - visited.length;

  // Distances are measured from where you are if that is known, else from home.
  const origin = currentLocation
    ? { lng: currentLocation.lng, lat: currentLocation.lat, name: "where you are" }
    : activeHome
      ? { lng: activeHome.lng, lat: activeHome.lat, name: activeHome.name }
      : null;

  const open = (s: Spot) => {
    setSelected(s.id);
    flyTo(s.lng, s.lat, OPEN_ZOOM);
    onPick?.();
  };

  const row = (s: Spot) => {
    const done = s.status === "completed";
    const when = done
      ? s.completedAt ? `Visited ${format(new Date(s.completedAt), "d MMM")}` : "Visited"
      : s.scheduledFor ? format(new Date(s.scheduledFor), "EEE d MMM") : "No date yet";
    return (
      <li key={s.id}>
        <button
          type="button"
          onClick={() => open(s)}
          onMouseEnter={() => setPeek(s.id)}
          onMouseLeave={() => setPeek(null)}
          onFocus={() => setPeek(s.id)}
          onBlur={() => setPeek(null)}
          aria-current={s.id === selectedId ? "true" : undefined}
          className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-sand aria-[current]:bg-sand">
          <CategoryBadge category={s.category} visited={done} />
          <span className="min-w-0 flex-1">
            <span className={cx("block truncate text-[13.5px] font-medium leading-tight", done ? "text-ink-2" : "text-ink")}>
              {s.name}
            </span>
            <span className="mt-0.5 block truncate text-xs text-ink-3">
              {[s.district, when].filter(Boolean).join(" · ")}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-0.5 text-xs tabular-nums text-ink-3">
            {origin && <span>{formatKm(haversineKm([origin.lng, origin.lat], [s.lng, s.lat]))}</span>}
            {done && s.rating ? (
              <span className="flex items-center gap-0.5 text-ink-2">
                <Star className="size-3 fill-turmeric text-turmeric" />
                {s.rating}
              </span>
            ) : null}
          </span>
        </button>
      </li>
    );
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col border-t border-line" aria-label="Places">
      <header className="flex shrink-0 items-center justify-between gap-2 px-4 pb-2 pt-3">
        <h2 className="text-[13px] font-semibold text-ink">
          Places
          {spots.length > 0 && <span className="ml-1.5 font-normal tabular-nums text-ink-3">{spots.length}</span>}
        </h2>
        <button
          type="button"
          onClick={() => setAddMode(!addMode)}
          aria-pressed={addMode}
          title={addMode ? "Stop adding" : "Add a place by clicking the map"}
          className={cx("btn btn-sm", addMode ? "btn-outline" : "btn-solid")}>
          {addMode ? <X className="size-3.5" /> : <Plus className="size-3.5" />}
          {addMode ? "Cancel" : "Add place"}
        </button>
      </header>

      <div className="scroll-area min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {!hasHydrated ? null : spots.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="font-display text-[19px] font-semibold text-ink">Where to first?</p>
            <p className="mx-auto mt-1.5 max-w-[250px] text-[13px] leading-relaxed text-ink-2">
              Search for a temple, a meal or a hill station, or press <span className="font-medium text-ink">Add place</span> and
              click it on the map.
            </p>
          </div>
        ) : (
          <>
            {filteredOut > 0 && (
              <p className="mx-2 mb-1.5 flex items-center justify-between gap-2 rounded-lg bg-sand px-2.5 py-1.5 text-xs text-ink-2">
                <span>
                  {filteredOut} {filteredOut === 1 ? "place is" : "places are"} hidden by your filters
                </span>
                <button type="button" onClick={resetFilters} className="shrink-0 rounded font-medium text-brand hover:underline">
                  Show all
                </button>
              </p>
            )}

            {planned.length > 0 && (
              <>
                <h3 className="px-2 pb-1 pt-1.5 text-xs font-medium text-ink-3">To visit · {planned.length}</h3>
                <ul>{planned.map(row)}</ul>
              </>
            )}

            {visited.length > 0 && (
              <>
                <div className={cx("flex items-center justify-between px-2 pb-1", planned.length > 0 ? "pt-3" : "pt-1.5")}>
                  <h3 className="text-xs font-medium text-ink-3">
                    Visited · {visited.length}
                    {!filters.showCompleted && " · hidden"}
                  </h3>
                  <button
                    type="button"
                    onClick={toggleShowCompleted}
                    aria-pressed={filters.showCompleted}
                    title={filters.showCompleted ? "Hide the places you have visited" : "Show the places you have visited"}
                    className="flex items-center gap-1 rounded px-1 py-0.5 text-xs font-medium text-ink-2 hover:bg-sand hover:text-ink">
                    {filters.showCompleted ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    {filters.showCompleted ? "Hide" : "Show"}
                  </button>
                </div>
                {filters.showCompleted && <ul>{visited.map(row)}</ul>}
              </>
            )}

            {planned.length + visited.length === 0 && (
              <p className="px-2 py-6 text-center text-[13px] text-ink-2">
                {filters.district ? `Nothing to show in ${filters.district}.` : "Nothing matches these filters."}
              </p>
            )}

            {origin && planned.length + visited.length > 0 && (
              <p className="px-2 pt-3 text-[11px] leading-snug text-ink-3">
                Distances are in a straight line from {origin.name}.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
