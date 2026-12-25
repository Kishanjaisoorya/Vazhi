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

// ── Label placement ────────────────────────────────────────────────

/** Squared distance from (px, py) to the segment a–b. */
function segDistSq(px: number, py: number, a: Position, b: Position): number {
  let x = a[0];
  let y = a[1];
  let dx = b[0] - x;
  let dy = b[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = b[0];
      y = b[1];
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }
  dx = px - x;
  dy = py - y;
  return dx * dx + dy * dy;
}

/** Signed distance from a point to the polygon outline: positive inside,
 *  negative outside (ring 0 is the shell, further rings are holes). */
function pointToPolygonDist(x: number, y: number, polygon: Position[][]): number {
  let inside = false;
  let minDistSq = Infinity;
  for (const ring of polygon) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i];
      const b = ring[j];
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
      minDistSq = Math.min(minDistSq, segDistSq(x, y, a, b));
    }
  }
  return minDistSq === 0 ? 0 : (inside ? 1 : -1) * Math.sqrt(minDistSq);
}

/** A square search cell: centre, half-size, signed distance of the centre to
 *  the outline, and the best distance any point in the cell could reach. */
type Cell = { x: number; y: number; h: number; d: number; max: number };

function makeCell(x: number, y: number, h: number, polygon: Position[][]): Cell {
  const d = pointToPolygonDist(x, y, polygon);
  return { x, y, h, d, max: d + h * Math.SQRT2 };
}

/** Area-weighted centroid of the shell as a first guess (falls back to the
 *  first vertex for degenerate rings or a centroid outside the shape). */
function centroidCell(polygon: Position[][]): Cell {
  const ring = polygon[0];
  let area = 0;
  let x = 0;
  let y = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    const f = a[0] * b[1] - b[0] * a[1];
    x += (a[0] + b[0]) * f;
    y += (a[1] + b[1]) * f;
    area += f * 3;
  }
  if (area === 0) return makeCell(ring[0][0], ring[0][1], 0, polygon);
  const c = makeCell(x / area, y / area, 0, polygon);
  return c.d < 0 ? makeCell(ring[0][0], ring[0][1], 0, polygon) : c;
}

/** Absolute shoelace area of a ring (in squared coordinate units). */
function ringArea(ring: Position[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return Math.abs(sum) / 2;
}

/**
 * Pole of inaccessibility — the interior point farthest from the outline —
 * after Mapbox's `polylabel` algorithm: cover the bounding box with cells,
 * always refine the cell with the highest potential, and stop once no cell
 * could beat the best point by more than `precision` (coordinate units).
 * Unlike a vertex mean or centroid, the result is guaranteed to lie inside
 * the polygon, which a label anchor needs for crescent- or L-shaped
 * districts such as Karur and Tiruchirappalli.
 */
export function polylabel(polygon: Position[][], precision = 0.002): Position {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of polygon[0]) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const width = maxX - minX;
  const height = maxY - minY;
  const cellSize = Math.max(precision, Math.min(width, height));
  if (cellSize === precision) return [minX, minY]; // degenerate (zero-area) ring

  let best = centroidCell(polygon);
  const bboxCell = makeCell(minX + width / 2, minY + height / 2, 0, polygon);
  if (bboxCell.d > best.d) best = bboxCell;

  // Max-heap of cells keyed on `max` — how good the cell could possibly get.
  const queue: Cell[] = [];
  const push = (cell: Cell) => {
    if (cell.d > best.d) best = cell;
    if (cell.max - best.d <= precision) return; // cannot improve on `best`
    queue.push(cell);
    for (let i = queue.length - 1; i > 0; ) {
      const parent = (i - 1) >> 1;
      if (queue[parent].max >= queue[i].max) break;
      [queue[parent], queue[i]] = [queue[i], queue[parent]];
      i = parent;
    }
  };
  const pop = (): Cell => {
    const top = queue[0];
    const last = queue.pop()!;
    if (queue.length) {
      queue[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < queue.length && queue[l].max > queue[m].max) m = l;
        if (r < queue.length && queue[r].max > queue[m].max) m = r;
        if (m === i) break;
        [queue[m], queue[i]] = [queue[i], queue[m]];
        i = m;
      }
    }
    return top;
  };

  let h = cellSize / 2;
  for (let x = minX; x < maxX; x += cellSize) {
    for (let y = minY; y < maxY; y += cellSize) push(makeCell(x + h, y + h, h, polygon));
  }
  while (queue.length) {
    const cell = pop();
    if (cell.max - best.d <= precision) break; // nothing left can beat `best`
    h = cell.h / 2;
    push(makeCell(cell.x - h, cell.y - h, h, polygon));
    push(makeCell(cell.x + h, cell.y - h, h, polygon));
    push(makeCell(cell.x - h, cell.y + h, h, polygon));
    push(makeCell(cell.x + h, cell.y + h, h, polygon));
  }
  return [best.x, best.y];
}

/** Where to anchor a feature's label: the pole of inaccessibility of its
 *  largest polygon, so a MultiPolygon district labels its mainland rather
 *  than an islet. `precision` is in degrees; 0.002° ≈ 220 m. */
export function labelAnchor(f: DistrictFeature, precision = 0.002): Position | null {
  const g = f.geometry;
  const polygons: Position[][][] = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  let largest: Position[][] | null = null;
  let largestArea = -1;
  for (const poly of polygons) {
    if (!poly.length || poly[0].length < 4) continue;
    const area = ringArea(poly[0]);
    if (area > largestArea) {
      largestArea = area;
      largest = poly;
    }
  }
  return largest ? polylabel(largest, precision) : null;
}

/** Bounding box of a feature's outer rings: [minLng, minLat, maxLng, maxLat]. */
export function bboxOfFeature(f: DistrictFeature): [number, number, number, number] {
  const g = f.geometry;
  const polygons: Position[][][] = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const poly of polygons) {
    for (const [x, y] of poly[0] ?? []) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return [minX, minY, maxX, maxY];
}

/** Shell area of a feature's largest polygon, in squared degrees — good for
 *  ranking districts by size, not a real-world area. */
export function featureArea(f: DistrictFeature): number {
  const g = f.geometry;
  const polygons: Position[][][] = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  return polygons.reduce((max, poly) => (poly[0] ? Math.max(max, ringArea(poly[0])) : max), 0);
}
