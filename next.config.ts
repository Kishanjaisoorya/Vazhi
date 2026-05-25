import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["maplibre-gl", "deck.gl"],
};

export default nextConfig;
