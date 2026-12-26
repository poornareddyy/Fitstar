import type { NextConfig } from 'next'
const config: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  devIndicators: false,
  allowedDevOrigins: process.env.CODEX_PREVIEW_HOST ? [process.env.CODEX_PREVIEW_HOST] : [],
  experimental: { cpus: 3 },
}
export default config
