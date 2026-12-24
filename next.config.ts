import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Everything runs in the browser, so ship static files with no Next.js server.
  output: "export",
  // The image optimizer needs a server; previews use local blob URLs anyway.
  images: { unoptimized: true },
};

export default nextConfig;
