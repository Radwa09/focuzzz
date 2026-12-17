import type { NextConfig } from 'next';

// Normal web deploy (Vercel) stays a standard Next build.
// `CAPACITOR_BUILD=1 npm run build` produces a static export in `out/`
// that Capacitor bundles into the APK, so the app opens offline instead
// of loading the live website in a WebView.
const isCapacitorBuild = process.env.CAPACITOR_BUILD === '1';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(isCapacitorBuild ? { output: 'export' as const, images: { unoptimized: true } } : {}),
};

export default nextConfig;
