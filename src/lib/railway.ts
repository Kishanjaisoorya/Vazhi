/**
 * Railway stations inside Tamil Nadu, each tagged with its district.
 *
 * The file is generated at build time by `npm run data:stations` from the
 * all-India source in /data, so the browser downloads ~50 KB instead of 4 MB
 * and does no point-in-polygon work of its own.
 */

export type RailwayStation = {
  id: number;
  name: string;
  code?: string;
  district: string;
  lng: number;
  lat: number;
};

const STATIONS_URL = "/tn_railway_stations.json";

let inflight: Promise<RailwayStation[]> | null = null;

/** Loads the station list once; concurrent callers share the same request. */
export function fetchStations(): Promise<RailwayStation[]> {
  inflight ??= (async () => {
    const res = await fetch(STATIONS_URL);
    if (!res.ok) throw new Error(`Failed to load railway stations (${res.status})`);
    const data: unknown = await res.json();
    if (!Array.isArray(data)) throw new Error("Railway stations file is not a list");
    return data as RailwayStation[];
  })().catch((err) => {
    inflight = null; // let a later call retry
    throw err;
  });
  return inflight;
}
