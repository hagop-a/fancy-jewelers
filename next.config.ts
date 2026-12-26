import type { NextConfig } from "next";
import { BASE, FILES_ONLY } from "./lib/base";

const nextConfig: NextConfig = FILES_ONLY
  ? {
      output: "export",
      basePath: BASE,
      trailingSlash: true,
      images: { unoptimized: true },
      // The workflow takes out the parts that need a server, and some types go with them. They are checked before that.
      typescript: { ignoreBuildErrors: true },
      devIndicators: false,
    }
  : {
      cacheComponents: true,
      partialPrefetching: true,
      devIndicators: false,
    };

export default nextConfig;
