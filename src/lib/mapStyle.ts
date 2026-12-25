import type { Map as MlMap } from "maplibre-gl";

/**
 * Basemap: OpenFreeMap's "Positron" style — a clean, light vector basemap
 * (OpenMapTiles schema, OpenStreetMap data) served without an API key or
 * usage limits. Roads, buildings, water and land use come from here; the
 * district fills and labels are drawn on top by deck.gl in MapShell.
 * Positron is all cool greys; `warmBasemap` below re-tints a few of its
 * layers so the map sits with the rest of the interface.
 *
 * Attribution ("OpenFreeMap © OpenMapTiles, data from OpenStreetMap") is
 * carried by the tile metadata and shown by MapLibre's attribution control.
 */
export const BASEMAP_STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

/**
 * Below this zoom the basemap's own text layers (country/city/town/road
 * names) are hidden, so at state and district level the app's crisp,
 * halo-backed district labels are the only text on the map. Zoom in — e.g.
 * pick a search result (zoom 14) — and town and street names appear.
 */
export const BASEMAP_LABEL_MIN_ZOOM = 9;

/**
 * Apply the rule above to every symbol layer of the loaded style. Call it on
 * `style.load`, which fires once the style JSON is parsed and before any tile
 * is drawn, so labels never flash in.
 */
/** [layer id, paint property, colour]: paper-toned land, blue water, a hint of green in the woods. */
const BASEMAP_TINTS: [string, string, string][] = [
  ["background", "background-color", "#f4f1eb"],
  ["water", "fill-color", "#c3d7de"],
  ["waterway", "line-color", "#b1cbd4"],
  ["park", "fill-color", "#e1e8d9"],
  ["landcover_wood", "fill-color", "#d6e2cf"],
  ["landuse_residential", "fill-color", "#ece8df"],
  ["building", "fill-color", "#e9e5dc"],
  ["building", "fill-outline-color", "#dad5ca"],
  ["road_area_pier", "fill-color", "#f4f1eb"],
  ["road_pier", "line-color", "#f4f1eb"],
];

/**
 * Apply the tints above. Call it on `style.load`. A layer the style no longer
 * has is skipped, so an upstream change costs a tint, not the map.
 */
export function warmBasemap(map: MlMap): void {
  for (const [id, property, color] of BASEMAP_TINTS) {
    if (map.getLayer(id)) map.setPaintProperty(id, property, color);
  }
}

export function deferBasemapLabels(map: MlMap, minZoom = BASEMAP_LABEL_MIN_ZOOM): void {
  for (const layer of map.getStyle()?.layers ?? []) {
    if (layer.type !== "symbol") continue;
    if ((layer.minzoom ?? 0) >= minZoom) continue;
    map.setLayerZoomRange(layer.id, minZoom, layer.maxzoom ?? 24);
  }
}
