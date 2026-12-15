import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

/**
 * In development Next.js refuses to serve /_next/* resources to origins other
 * than localhost. Opening the app from a phone means the origin is this
 * machine's LAN address, so the client bundle would be blocked: pages would
 * render but never hydrate, and every form would sit there doing nothing.
 *
 * Allow this machine's own private IPv4 addresses, plus anything listed in
 * ALLOWED_DEV_ORIGINS. This setting only applies to `next dev`.
 */
function localNetworkOrigins(): string[] {
  const fromEnv = (process.env.ALLOWED_DEV_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  const lanAddresses = Object.values(networkInterfaces())
    .flat()
    .filter((details) => details && details.family === "IPv4" && !details.internal)
    .map((details) => details!.address);

  return [...new Set([...lanAddresses, ...fromEnv])];
}

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  allowedDevOrigins: localNetworkOrigins(),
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
