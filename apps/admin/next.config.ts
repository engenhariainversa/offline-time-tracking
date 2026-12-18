import path from 'node:path';
import type { NextConfig } from 'next';

// Monorepo root, two folders above apps/admin.
const root = path.join(__dirname, '../..');

const nextConfig: NextConfig = {
  // The Docker runtime runs .next/standalone. With the repo root as tracing root, the server ends up at
  // .next/standalone/apps/admin/server.js; public/ and .next/static are copied by the Dockerfile.
  output: 'standalone',
  outputFileTracingRoot: root,
  poweredByHeader: false,
};

export default nextConfig;
