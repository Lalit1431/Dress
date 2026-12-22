import type { NextConfig } from "next";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fs.realpathSync(path.dirname(fileURLToPath(import.meta.url)));

const nextConfig: NextConfig = {
  devIndicators: false,
  output: "export",
  env: {
    STATIC_EXPORT: "true",
    NEXT_PUBLIC_APP_MODE: "production",
  },
  images: {
    unoptimized: true,
  },
  turbopack: {
    root: projectRoot,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
