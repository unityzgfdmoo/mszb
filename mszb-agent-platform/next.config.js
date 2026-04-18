/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ['ioredis', 'kafkajs'],
  },
};

module.exports = nextConfig;
