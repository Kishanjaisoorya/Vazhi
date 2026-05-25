/** Minimal ray-casting point-in-polygon. Handles GeoJSON Polygon + MultiPolygon. */

type Position = [number, number];

function pointInRing(pt: Position, ring: Position[]): boolean {
  let inside = false;
  const [x, y] = pt;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygon(pt: Position, polygon: Position[][]): boolean {
  if (!polygon.length) return false;
  if (!pointInRing(pt, polygon[0])) return false;
  for (let i = 1; i < polygon.length; i++) {
    if (pointInRing(pt, polygon[i])) return false; // hole
  }
  return true;
}

export interface DistrictFeature {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry:
    | { type: "Polygon"; coordinates: Position[][] }
    | { type: "MultiPolygon"; coordinates: Position[][][] };
}

export const DISTRICT_NAME_KEYS = ["district", "DISTRICT", "Dist_Name", "NAME_2", "dtname"];

export function featureName(f: DistrictFeature): string | undefined {
  for (const k of DISTRICT_NAME_KEYS) {
    const v = f.properties[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return undefined;
}

export function pointInFeature(lng: number, lat: number, f: DistrictFeature): boolean {
  const pt: Position = [lng, lat];
  const g = f.geometry;
  if (g.type === "Polygon") return pointInPolygon(pt, g.coordinates as Position[][]);
  if (g.type === "MultiPolygon")
    return (g.coordinates as Position[][][]).some((poly) => pointInPolygon(pt, poly));
  return false;
}

export function findFeatureByName(
  name: string,
  features: DistrictFeature[]
): DistrictFeature | undefined {
  const want = name.trim().toLowerCase();
  return features.find((f) => featureName(f)?.toLowerCase() === want);
}

export function findDistrictName(
  lng: number,
  lat: number,
  features: DistrictFeature[],
  nameKeys: string[] = ["district", "DISTRICT", "Dist_Name", "NAME_2", "dtname"]
): string | undefined {
  const pt: Position = [lng, lat];
  for (const f of features) {
    const g = f.geometry;
    let hit = false;
    if (g.type === "Polygon") hit = pointInPolygon(pt, g.coordinates as Position[][]);
    else if (g.type === "MultiPolygon")
      hit = (g.coordinates as Position[][][]).some((poly) => pointInPolygon(pt, poly));
    if (hit) {
      for (const k of nameKeys) {
        const v = f.properties[k];
        if (typeof v === "string" && v.trim()) return v.trim();
      }
      return undefined;
    }
  }
  return undefined;
}

export function extractDistrictNames(
  features: DistrictFeature[],
  nameKeys: string[] = ["district", "DISTRICT", "Dist_Name", "NAME_2", "dtname"]
): string[] {
  const set = new Set<string>();
  for (const f of features) {
    for (const k of nameKeys) {
      const v = f.properties[k];
      if (typeof v === "string" && v.trim()) {
        set.add(v.trim());
        break;
      }
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}
