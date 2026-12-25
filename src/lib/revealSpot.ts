"use client";

import { useTripStore } from "./store";
import { findFeatureByName, pointInFeature, type DistrictFeature } from "./geo";
import { CATEGORIES, TRANSPORTS } from "./catalog";
import type { Spot } from "./types";

type Filters = ReturnType<typeof useTripStore.getState>["filters"];

/** True when the district filter (if any) leaves this spot out. */
function outsideDistrict(spot: Spot, district: string | null, features: DistrictFeature[]): boolean {
  if (!district) return false;
  const feat = findFeatureByName(district, features);
  return !(feat ? pointInFeature(spot.lng, spot.lat, feat) : spot.district === district);
}

/** Human-readable reasons the current filters hide this spot's pin (empty = visible). */
export function hiddenReasons(spot: Spot, filters: Filters, features: DistrictFeature[]): string[] {
  const reasons: string[] = [];
  if (outsideDistrict(spot, filters.district, features)) reasons.push(`outside ${filters.district}`);
  if (!filters.categories.has(spot.category)) reasons.push(`${CATEGORIES[spot.category].plural} off`);
  if (!filters.transports.has(spot.transport)) reasons.push(`${TRANSPORTS[spot.transport].label} off`);
  return reasons;
}

/**
 * Open a place right after it was created (map drop or search "Add"). The open
 * place is always drawn, but if the active filters would hide it once it is
 * closed, say so and offer a one-tap fix instead of letting the pin silently vanish.
 */
export function openNewSpot(id: string) {
  const st = useTripStore.getState();
  const spot = st.spots.find((s) => s.id === id);
  if (!spot) return;
  st.setSelected(id);

  const reasons = hiddenReasons(spot, st.filters, st.districtFeatures);
  if (reasons.length === 0) return;
  st.showToast(`“${spot.name}” is hidden by your filters (${reasons.join(", ")})`, {
    action: {
      label: "Show it",
      onClick: () => {
        const s = useTripStore.getState();
        const f = s.filters;
        if (outsideDistrict(spot, f.district, s.districtFeatures)) s.setDistrictFilter(null);
        if (!f.categories.has(spot.category)) s.toggleCategory(spot.category);
        if (!f.transports.has(spot.transport)) s.toggleTransport(spot.transport);
      },
    },
  });
}
