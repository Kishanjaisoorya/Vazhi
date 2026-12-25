import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // React StrictMode double-mounts in dev: it would create the map, remove it
  // and create it again, terminating MapLibre's shared worker pool mid-flight
  // and running every tile and data request twice. The map is the whole app,
  // so StrictMode stays off.
  reactStrictMode: false,
  // The dev-mode badge sits in the bottom-left corner, on top of the panel's
  // footer buttons. Build and runtime errors still open the overlay.
  devIndicators: false,
  // This folder is the project. Without these, a lockfile in a parent folder
  // (a stray one in the home directory is enough) makes Next treat that folder
  // as the workspace root, and warn about it on every start.
  outputFileTracingRoot: __dirname,
  turbopack: { root: __dirname },
};

export default nextConfig;
