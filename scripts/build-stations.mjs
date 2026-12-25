// Builds public/tn_railway_stations.json (what the app loads): every railway
// station that lies inside a Tamil Nadu district, tagged with that district.
//
// The all-India source (data/india_railway_stations.geojson, ~4 MB, ~8,700
// stations) never ships to the browser. Doing the point-in-polygon tagging here
// instead of at runtime turns a 4 MB download plus ~0.5 s of main-thread work
// into a ~50 KB file the app can use as-is.
//   npm run data:stations      (re-run after changing either input)
import { readFile, writeFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const STATIONS_SRC = join(root, "data", "india_railway_stations.geojson");
const DISTRICTS = join(root, "public", "tn_districts.geojson");
const OUT = join(root, "public", "tn_railway_stations.json");

// Same property keys the app accepts for a district's name (src/lib/geo.ts).
const NAME_KEYS = ["district", "DISTRICT", "Dist_Name", "NAME_2", "dtname"];

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// Ring 0 is the shell, the rest are holes.
const inPolygon = (x, y, poly) => inRing(x, y, poly[0]) && !poly.slice(1).some((hole) => inRing(x, y, hole));

// The source spells names in capitals ("CHENNAI EGMORE"); show them as "Chennai Egmore".
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s.\-(/])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase());

const districts = JSON.parse(await readFile(DISTRICTS, "utf8")).features.map((f) => {
  const name = NAME_KEYS.map((k) => f.properties?.[k]).find((v) => typeof v === "string" && v.trim())?.trim();
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const poly of polys) {
    for (const [x, y] of poly[0]) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return { name, polys, minX, minY, maxX, maxY };
});

const source = JSON.parse(await readFile(STATIONS_SRC, "utf8"));
const seen = new Set();
const stations = [];
for (const f of source.features ?? []) {
  const p = f.properties ?? {};
  const lng = f.geometry?.coordinates?.[0] ?? p.long;
  const lat = f.geometry?.coordinates?.[1] ?? p.lat;
  if (typeof lng !== "number" || typeof lat !== "number") continue;

  const district = districts.find(
    (d) => lng >= d.minX && lng <= d.maxX && lat >= d.minY && lat <= d.maxY && d.polys.some((poly) => inPolygon(lng, lat, poly)),
  );
  if (!district?.name) continue; // outside Tamil Nadu

  const name = titleCase(String(p.name ?? "").trim()) || "Unnamed station";
  const code = String(p.code ?? "").trim() || undefined;
  const key = `${code ?? name}|${lng.toFixed(3)}|${lat.toFixed(3)}`;
  if (seen.has(key)) continue; // the source lists a few stations twice
  seen.add(key);

  stations.push({ id: 0, name, code, district: district.name, lng: Number(lng.toFixed(5)), lat: Number(lat.toFixed(5)) });
}

stations.sort((a, b) => a.district.localeCompare(b.district) || a.name.localeCompare(b.name));
stations.forEach((s, i) => { s.id = i + 1; });

await writeFile(OUT, JSON.stringify(stations) + "\n");
const perDistrict = new Map();
for (const s of stations) perDistrict.set(s.district, (perDistrict.get(s.district) ?? 0) + 1);
console.log(`stations in source: ${source.features?.length ?? 0}`);
console.log(`stations in Tamil Nadu: ${stations.length} across ${perDistrict.size} of ${districts.length} districts`);
console.log(`written: ${OUT} (${((await stat(OUT)).size / 1024).toFixed(1)} KB)`);
