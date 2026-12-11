import nextMDX from '@next/mdx';

const withMDX = nextMDX({
  options: {
    remarkPlugins: [],
    rehypePlugins: [],
  },
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingIncludes: {
    '/admin': ['./.visit-data/dbip-asn.mmdb'],
  },
  allowedDevOrigins: ['10.0.0.225', 'localhost', '127.0.0.1'],
  experimental: {
    optimizePackageImports: ['framer-motion', 'react-icons'],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    qualities: [75, 100],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384, 640, 750, 1080],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'advay.ca',
      },
    ],
  },
  async headers() {
    return [
      ...[
        '/experiences/fast/:path*',
        '/icons/fast/:path*',
        '/icons/:path*',
        '/experiences/:path*',
        '/projects/sitemaker-demo.mp4',
        '/projects/sitemaker-demo.webm',
      ].map((source) => ({
        source,
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
      })),
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block'
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'Referrer-Policy',
            value: 'origin-when-cross-origin'
          }
        ]
      }
    ];
  }
};

export default withMDX(nextConfig);
