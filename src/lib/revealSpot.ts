"use client";

import { useTripStore } from "./store";
import { findFeatureByName, pointInFeature, type DistrictFeature } from "./geo";
import type { Spot } from "./types";

type Filters = ReturnType<typeof useTripStore.getState>["filters"];

const CAT_LABEL: Record<string, string> = { temple: "Temples", food: "Food", hills: "Hills", shopping: "Shopping" };

/** Human-readable reasons the current filters hide this spot's pin (empty = visible). */
export function hiddenReasons(spot: Spot, filters: Filters, features: DistrictFeature[]): string[] {
  const reasons: string[] = [];
  if (filters.district) {
    const feat = findFeatureByName(filters.district, features);
    const inside = feat ? pointInFeature(spot.lng, spot.lat, feat) : spot.district === filters.district;
    if (!inside) reasons.push(`outside ${filters.district}`);
  }
  if (!filters.categories.has(spot.category)) reasons.push(`${CAT_LABEL[spot.category] ?? spot.category} off`);
  if (!filters.transports.has(spot.transport)) reasons.push(`${spot.transport} off`);
  return reasons;
}

/**
 * Open a spot's drawer right after it was created (map drop or search "Add").
 * The selected spot is always drawn, but if the active filters would hide it once
 * the drawer closes, say so and offer a one-tap fix instead of letting the pin
 * silently vanish.
 */
export function openNewSpot(id: string) {
  const st = useTripStore.getState();
  const spot = st.spots.find((s) => s.id === id);
  if (!spot) return;
  st.setSelected(id);

  const reasons = hiddenReasons(spot, st.filters, st.districtFeatures);
  if (reasons.length === 0) return;
  st.showToast(`“${spot.name}” is hidden by your filters (${reasons.join(", ")})`, {
    label: "Show it",
    onClick: () => {
      const s = useTripStore.getState();
      const f = s.filters;
      if (f.district) {
        const feat = findFeatureByName(f.district, s.districtFeatures);
        const inside = feat ? pointInFeature(spot.lng, spot.lat, feat) : spot.district === f.district;
        if (!inside) s.setDistrictFilter(null);
      }
      if (!f.categories.has(spot.category)) s.toggleCategory(spot.category);
      if (!f.transports.has(spot.transport)) s.toggleTransport(spot.transport);
    },
  });
}
