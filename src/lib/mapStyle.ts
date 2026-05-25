import type { StyleSpecification } from "maplibre-gl";

/** Clean light raster basemap via OpenStreetMap (no API key). */
export const DARK_STYLE: StyleSpecification = {
  version: 8,
  glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
  sources: {
    osm: {
      type: "raster",
      tiles: [
        "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
        "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
        "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png",
      ],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
      maxzoom: 19,
    },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#f4f1ea" } },
    {
      id: "osm",
      type: "raster",
      source: "osm",
      paint: {
        "raster-opacity": 0.92,
        "raster-fade-duration": 300,
        "raster-saturation": -0.4,
        "raster-contrast": 0.35,
        "raster-brightness-min": 0,
        "raster-brightness-max": 0.92,
      },
    },
  ],
};

