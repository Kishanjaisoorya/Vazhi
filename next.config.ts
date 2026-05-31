import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // MapLibre keeps a shared Web Worker pool. React StrictMode double-mounts in
  // dev, which creates a map, then immediately `map.remove()`s it — terminating
  // those workers mid-flight while the second map is initialising. That corrupts
  // the GeoJSON tiler (raster tiles still render, but vector/GeoJSON sources tile
  // to 0 features → blank district fills/borders). Disabling StrictMode also stops
  // every map + data fetch from running twice on load.
  reactStrictMode: false,
  transpilePackages: ["maplibre-gl", "deck.gl"],
};

export default nextConfig;
