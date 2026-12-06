/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@tournament/design-system', '@tournament/api-contracts'],
  experimental: {
    agentUpgrade: 'security',
  },
};

export default nextConfig;

