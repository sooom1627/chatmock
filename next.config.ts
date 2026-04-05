import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* API ルートのファイルトレースに CSV を含める（readFileSync 参照は自動検出されないため） */
  outputFileTracingIncludes: {
    "/api/chat": ["./src/features/shinjuku-brand/data/shinjuku-brand.csv"],
  },
};

export default nextConfig;
