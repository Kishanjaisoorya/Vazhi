// Regenerates public/tn_districts.geojson (what the app loads) from the
// full-resolution source in data/tn_districts.full.geojson, using
// Douglas–Peucker simplification + coordinate rounding. District polygons only
// need to look right down to ~zoom 11, so ~135 m tolerance is invisible but
// cuts the file (and parse / GPU-upload time) by ~95 %.
//
// The source is never written to, so the script is safe to run repeatedly.
//   npm run data:districts
import { readFile, writeFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "data", "tn_districts.full.geojson");
const OUT = join(root, "public", "tn_districts.geojson");

const TOLERANCE = 0.0012; // ~135 m
const PRECISION = 4;      // ~11 m grid

function perpDist(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = a[0] + t * dx;
  const py = a[1] + t * dy;
  return Math.hypot(p[0] - px, p[1] - py);
}

// Iterative Douglas–Peucker (avoids deep recursion on big rings).
function douglasPeucker(points, tol) {
  if (points.length < 3) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let maxD = 0;
    let idx = -1;
    for (let i = first + 1; i < last; i++) {
      const d = perpDist(points[i], points[first], points[last]);
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol && idx !== -1) {
      keep[idx] = 1;
      stack.push([first, idx], [idx, last]);
    }
  }
  const out = [];
  for (let i = 0; i < points.length; i++) if (keep[i]) out.push(points[i]);
  return out;
}

const round = (n) => Number(n.toFixed(PRECISION));

function simplifyRing(ring) {
  let pts = douglasPeucker(ring, TOLERANCE).map(([x, y]) => [round(x), round(y)]);
  // dedupe consecutive identical points after rounding
  pts = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
  // keep the ring closed
  if (pts.length && (pts[0][0] !== pts[pts.length - 1][0] || pts[0][1] !== pts[pts.length - 1][1])) {
    pts.push([pts[0][0], pts[0][1]]);
  }
  // a valid ring needs >= 4 positions; if we over-simplified, fall back
  return pts.length >= 4 ? pts : ring.map(([x, y]) => [round(x), round(y)]);
}

function simplifyGeometry(geom) {
  if (geom.type === "Polygon") {
    return { ...geom, coordinates: geom.coordinates.map(simplifyRing) };
  }
  if (geom.type === "MultiPolygon") {
    return { ...geom, coordinates: geom.coordinates.map((poly) => poly.map(simplifyRing)) };
  }
  return geom;
}

const raw = await readFile(SRC, "utf8");
const fc = JSON.parse(raw);

let before = 0, after = 0;
const countPts = (g) => {
  const c = g.type === "Polygon" ? g.coordinates : g.coordinates.flat();
  return c.reduce((n, ring) => n + ring.length, 0);
};
for (const f of fc.features) {
  before += countPts(f.geometry);
  f.geometry = simplifyGeometry(f.geometry);
  after += countPts(f.geometry);
}

await writeFile(OUT, JSON.stringify(fc));
const sz = (await stat(OUT)).size;
console.log(`features: ${fc.features.length}`);
console.log(`vertices: ${before} -> ${after} (${((1 - after / before) * 100).toFixed(1)}% removed)`);
console.log(`size: ${(raw.length / 1e6).toFixed(2)} MB -> ${(sz / 1e6).toFixed(2)} MB`);
