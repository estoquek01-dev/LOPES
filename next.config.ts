import type { NextConfig } from 'next';

const config: NextConfig = {
  serverExternalPackages: ['@prisma/client', 'bcryptjs'],
  poweredByHeader: false,
  distDir: process.env.NEXT_DIST_DIR || '.next',
};
export default config;
