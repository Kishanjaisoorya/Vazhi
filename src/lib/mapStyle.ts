import type { StyleSpecification } from "maplibre-gl";

/** Clean, label-free light basemap (CARTO Positron, no API key).
 *  Town/road labels are intentionally absent so our own crisp,
 *  halo-backed district labels are the only text on the map. */
export const DARK_STYLE: StyleSpecification = {
  version: 8,
  glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
  sources: {
    carto: {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}.png",
        "https://b.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}.png",
        "https://c.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}.png",
        "https://d.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}.png",
      ],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors © CARTO",
      maxzoom: 20,
    },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#f4f1ea" } },
    {
      id: "carto",
      type: "raster",
      source: "carto",
      paint: {
        "raster-opacity": 1,
        "raster-fade-duration": 300,
      },
    },
  ],
};

