/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@tournament/design-system', '@tournament/api-contracts'],
  devIndicators: false,
  experimental: {
    agentUpgrade: 'security',
  },
};

export default nextConfig;

