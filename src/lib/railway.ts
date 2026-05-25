/**
 * Loads railway stations from the local GeoJSON shipped under /public,
 * filtered to South Indian states only.
 */

export type RailwayStation = {
  id: number;
  name: string;
  code?: string;
  state?: string;
  zone?: string;
  address?: string;
  lng: number;
  lat: number;
  district?: string;
};

// Restrict to South India (case-insensitive match on the "state" property).
const SOUTH_INDIA_STATES = new Set(
  [
    "tamil nadu",
    "kerala",
    "karnataka",
    "andhra pradesh",
    "telangana",
    "puducherry",
    "pondicherry",
    "goa",
  ]
);

// South India bbox fallback (lat 8–20, lng 73–85) for rows with empty `state`.
const SI_BBOX = { minLng: 73, maxLng: 85, minLat: 8, maxLat: 20 };

type Feature = {
  properties: {
    FID?: number;
    name?: string;
    code?: string;
    state?: string;
    zone?: string;
    address?: string;
    lat?: number;
    long?: number;
  };
  geometry?: { type: "Point"; coordinates: [number, number] };
};
type FC = { type: "FeatureCollection"; features: Feature[] };

let cache: RailwayStation[] | null = null;
let inflight: Promise<RailwayStation[]> | null = null;

export async function fetchSouthIndiaStations(): Promise<RailwayStation[]> {
  if (cache) return cache;
  if (inflight) return inflight;

  inflight = (async () => {
    const res = await fetch("/india_railway_stations.geojson");
    if (!res.ok) throw new Error(`Failed to load railway geojson (${res.status})`);
    const data: FC = await res.json();

    const stations: RailwayStation[] = [];
    for (const f of data.features ?? []) {
      const p = f.properties ?? {};
      const coords = f.geometry?.coordinates;
      const lng = coords?.[0] ?? p.long;
      const lat = coords?.[1] ?? p.lat;
      if (typeof lng !== "number" || typeof lat !== "number") continue;

      const stateRaw = (p.state ?? "").trim().toLowerCase();
      const isSI = stateRaw
        ? SOUTH_INDIA_STATES.has(stateRaw)
        : lng >= SI_BBOX.minLng && lng <= SI_BBOX.maxLng &&
          lat >= SI_BBOX.minLat && lat <= SI_BBOX.maxLat;
      if (!isSI) continue;

      stations.push({
        id: p.FID ?? stations.length,
        name: (p.name ?? "Unnamed station").trim(),
        code: p.code?.trim() || undefined,
        state: p.state?.trim() || undefined,
        zone: p.zone?.trim() || undefined,
        address: p.address?.trim() || undefined,
        lng,
        lat,
      });
    }

    cache = stations;
    return stations;
  })();

  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}
