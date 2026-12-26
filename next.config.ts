// Naming this folder as the root keeps the build and its file tracing inside the project, whatever lockfile a parent
// folder holds.

import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  turbopack: { root: import.meta.dirname },
  outputFileTracingRoot: import.meta.dirname,
};

export default nextConfig;
