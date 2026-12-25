/**
 * Place search.
 *
 * Primary service: Photon (photon.komoot.io), an OpenStreetMap geocoder built
 * for search-as-you-type — it matches partial words ("srirang" → Srirangam)
 * and answers quickly. Nominatim's usage policy forbids autocomplete, so it is
 * only the fallback for when Photon cannot be reached, never the service that
 * is hit on every keystroke.
 *
 * Both services are limited to a bounding box; callers narrow the results
 * further (to Tamil Nadu, or to one district's polygon).
 */

/** [minLng, minLat, maxLng, maxLat] */
export type BBox = [number, number, number, number];

export type GeoResult = {
  id: string;
  name: string;        // short label
  context: string;     // secondary line: area, city, district
  kind: string | null; // what it is: "town", "place of worship", "beach"…
  state?: string;
  lng: number;
  lat: number;
};

const PHOTON_URL = "https://photon.komoot.io/api/";
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

const text = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/** Distinct, non-empty parts that do not just repeat the name. */
const contextOf = (parts: (string | undefined)[], name: string): string =>
  parts.filter((v, i, arr): v is string => !!v && v !== name && arr.indexOf(v) === i).slice(0, 2).join(", ");

/** "place_of_worship" → "place of worship"; OSM's catch-all values say nothing useful. */
const kindOf = (raw: string | undefined): string | null =>
  raw && raw !== "yes" && raw !== "unclassified" ? raw.replace(/_/g, " ") : null;

/** What a result is, from its OSM tag. Road classes ("tertiary", "trunk") all read as "road". */
function describe(key: string | undefined, value: string | undefined): string | null {
  if (key === "boundary" || value === "administrative") return "area";
  if (key === "highway") return value === "bus_stop" ? "bus stop" : "road";
  return kindOf(value) ?? kindOf(key);
}

/** Places before roads, otherwise in the service's own order (sort is stable). */
const placesFirst = (results: GeoResult[]): GeoResult[] =>
  [...results].sort((a, b) => Number(a.kind === "road") - Number(b.kind === "road"));

type PhotonFeature = {
  properties?: Record<string, unknown>;
  geometry?: { coordinates?: [number, number] };
};

async function searchPhoton(q: string, bbox: BBox, signal?: AbortSignal): Promise<GeoResult[]> {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const span = Math.max(maxLng - minLng, maxLat - minLat);
  const params = new URLSearchParams({
    q,
    limit: "25", // generous: callers filter by state / polygon afterwards
    lang: "en",
    bbox: bbox.join(","),
    // Rank places near the middle of the box first.
    lat: String((minLat + maxLat) / 2),
    lon: String((minLng + maxLng) / 2),
    zoom: String(Math.max(5, Math.min(12, Math.round(Math.log2(360 / span))))),
    location_bias_scale: "0.4",
  });

  const res = await fetch(`${PHOTON_URL}?${params}`, { signal });
  if (!res.ok) throw new Error(`Photon search failed (${res.status})`);
  const data = (await res.json()) as { features?: PhotonFeature[] };

  const results: GeoResult[] = [];
  const seen = new Set<string>();
  for (const f of data.features ?? []) {
    const p = f.properties ?? {};
    const [lng, lat] = f.geometry?.coordinates ?? [];
    const name = text(p.name) ?? [text(p.housenumber), text(p.street)].filter(Boolean).join(" ");
    if (!name || typeof lng !== "number" || typeof lat !== "number") continue;

    const id = `${text(p.osm_type) ?? "X"}${typeof p.osm_id === "number" ? p.osm_id : `${lng},${lat}`}`;
    if (seen.has(id)) continue;
    seen.add(id);

    results.push({
      id,
      name,
      context: contextOf([text(p.district) ?? text(p.locality), text(p.city), text(p.county)], name),
      kind: describe(text(p.osm_key), text(p.osm_value)),
      state: text(p.state),
      lng,
      lat,
    });
  }
  return results;
}

type NominatimItem = {
  place_id: number;
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  category?: string;
  type?: string;
  address?: Record<string, string>;
};

async function searchNominatim(q: string, bbox: BBox, signal?: AbortSignal): Promise<GeoResult[]> {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const params = new URLSearchParams({
    format: "jsonv2",
    addressdetails: "1",
    limit: "10",
    bounded: "1",
    // viewbox order is left,top,right,bottom
    viewbox: `${minLng},${maxLat},${maxLng},${minLat}`,
    "accept-language": "en",
    q,
  });

  const res = await fetch(`${NOMINATIM_URL}?${params}`, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Nominatim search failed (${res.status})`);
  const data = (await res.json()) as NominatimItem[];

  return data.map((it) => {
    const a = it.address ?? {};
    const name = it.name || it.display_name.split(",")[0].trim();
    return {
      id: `N${it.place_id}`,
      name,
      context: contextOf([a.suburb || a.neighbourhood, a.city || a.town || a.village, a.state_district || a.county], name),
      kind: describe(it.category, it.type),
      state: a.state,
      lng: parseFloat(it.lon),
      lat: parseFloat(it.lat),
    };
  });
}

/** Places matching `query` inside `bbox`, best match first. Rejects if both services fail. */
export async function searchPlaces(query: string, bbox: BBox, signal?: AbortSignal): Promise<GeoResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  try {
    return placesFirst(await searchPhoton(q, bbox, signal));
  } catch (err) {
    if (signal?.aborted) throw err;
    console.warn("[geocode] Photon is unavailable, falling back to Nominatim", err);
    return placesFirst(await searchNominatim(q, bbox, signal));
  }
}
