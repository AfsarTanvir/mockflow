/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production',
  },
  // Addresses from before teams lived in their company, and before memberships were part of Projects.
  redirects: async () => [
    { source: '/dashboard/team', destination: '/dashboard/projects', permanent: false },
  ],
  typescript: {
    ignoreBuildErrors: false,
  },
};

module.exports = nextConfig;
