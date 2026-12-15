/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  serverExternalPackages: ['playwright'],
  async redirects() {
    // Workspace sections renamed in the Phase 3 rebuild; keep old bookmarks working.
    return [
      { source: '/dashboard/issues', destination: '/dashboard/findings', permanent: false },
      { source: '/dashboard/compliance', destination: '/dashboard/reports', permanent: false },
      { source: '/dashboard/fixes', destination: '/dashboard/findings', permanent: false },
    ];
  },
};

export default nextConfig;
