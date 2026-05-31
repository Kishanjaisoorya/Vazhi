// Lightweight place search for Tamil Nadu, backed by OpenStreetMap's free
// Nominatim geocoder. Results are restricted to India + a bounding box and then
// filtered to Tamil Nadu (and optionally a single district's box) so the user
// only ever sees places that exist inside TN.

export type GeoResult = {
  id: string;
  name: string;       // short label
  context: string;    // secondary line (district / area)
  displayName: string;
  lng: number;
  lat: number;
  category?: string;
  type?: string;
};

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

// bbox = [minLng, minLat, maxLng, maxLat]
export async function searchPlaces(
  query: string,
  bbox: [number, number, number, number],
  signal?: AbortSignal,
): Promise<GeoResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const [minLng, minLat, maxLng, maxLat] = bbox;
  const params = new URLSearchParams({
    format: "jsonv2",
    addressdetails: "1",
    namedetails: "0",
    limit: "8",
    countrycodes: "in",
    bounded: "1",
    // viewbox order is left,top,right,bottom == minLng,maxLat,maxLng,minLat
    viewbox: `${minLng},${maxLat},${maxLng},${minLat}`,
    "accept-language": "en",
    q,
  });

  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    signal,
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const data: NominatimItem[] = await res.json();

  return data
    .filter((it) => {
      const state = it.address?.state?.toLowerCase() ?? "";
      // Keep TN results; if the state is missing, fall back to the bbox we asked for.
      return !state || state.includes("tamil nadu");
    })
    .map((it) => {
      const a = it.address ?? {};
      const short =
        it.name ||
        a.attraction || a.tourism || a.temple || a.place_of_worship ||
        a.suburb || a.neighbourhood || a.village || a.town || a.city ||
        it.display_name.split(",")[0];
      const ctx = [a.suburb || a.neighbourhood, a.city || a.town || a.village, a.state_district || a.county]
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .slice(0, 2)
        .join(", ");
      return {
        id: String(it.place_id),
        name: short,
        context: ctx,
        displayName: it.display_name,
        lng: parseFloat(it.lon),
        lat: parseFloat(it.lat),
        category: it.category,
        type: it.type,
      };
    });
}
