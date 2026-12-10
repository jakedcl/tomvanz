// Repo: https://github.com/jakedcl/tomvanz

import type {NextConfig} from 'next'

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.sanity.io',
      },
    ],
  },
  transpilePackages: ['sanity', 'next-sanity', 'mediabunny', '@mediabunny/aac-encoder'],
  serverExternalPackages: ['dji-log-parser-js'],
  // /john: a private trip page for friends (static file, not listed in robots.txt or linked from the site).
  async rewrites() {
    return [{ source: '/john', destination: '/john.html' }]
  },
  async headers() {
    return [
      { source: '/john', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/john.html', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ]
  },
  async redirects() {
    return [
      { source: '/studio/bulk-upload', destination: '/studio/hub', permanent: false },
      { source: '/admin/bulk-upload', destination: '/studio/hub', permanent: false },
      { source: '/admin', destination: '/studio', permanent: false },
      { source: '/admin/:path*', destination: '/studio/:path*', permanent: false },
    ]
  },
}

export default nextConfig
