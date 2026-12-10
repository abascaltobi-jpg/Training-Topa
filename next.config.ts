import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Las fotos de progreso se achican en el teléfono antes de subir (~0,5 MB), pero dejamos margen.
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
    // Las pantallas visitadas hace poco se muestran al instante al volver (sin pedirlas de nuevo al servidor).
    staleTimes: { dynamic: 60, static: 300 },
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
