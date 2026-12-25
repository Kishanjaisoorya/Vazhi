import { findFeatureByName, pointInFeature, type DistrictFeature } from "./geo";
import type { Category, Spot, Transport } from "./types";

export type SpotFilters = {
  categories: Set<Category>;
  transports: Set<Transport>;
  showCompleted: boolean;
  district: string | null;
};

/**
 * The places the filters let through, in stored order. The map and the list
 * both use this, so a pin and its row always appear and disappear together.
 * `keepId` is kept regardless: the place being edited never vanishes mid-edit.
 */
export function filterSpots(
  spots: Spot[],
  filters: SpotFilters,
  features: DistrictFeature[],
  keepId?: string | null,
): Spot[] {
  // The polygon test stays right even when a place's stored district is missing or stale.
  const area = filters.district ? findFeatureByName(filters.district, features) : undefined;
  return spots.filter((s) => {
    if (s.id === keepId) return true;
    if (!filters.categories.has(s.category)) return false;
    if (!filters.transports.has(s.transport)) return false;
    if (!filters.showCompleted && s.status === "completed") return false;
    if (filters.district) return area ? pointInFeature(s.lng, s.lat, area) : s.district === filters.district;
    return true;
  });
}

const time = (iso?: string | null) => (iso ? Date.parse(iso) : Number.NaN);

/** Sort by a date field; places without one go last and keep their stored order. */
const byTime = (pick: (s: Spot) => string | null | undefined, direction: 1 | -1) => (a: Spot, b: Spot) => {
  const ta = time(pick(a));
  const tb = time(pick(b));
  if (Number.isNaN(ta) || Number.isNaN(tb)) return Number.isNaN(ta) === Number.isNaN(tb) ? 0 : Number.isNaN(ta) ? 1 : -1;
  return (ta - tb) * direction;
};

/** Still to visit: soonest date first, then the ones with no date yet. */
export const byScheduledDate = byTime((s) => s.scheduledFor, 1);
/** Already visited: most recent first. */
export const byVisitedDate = byTime((s) => s.completedAt, -1);
