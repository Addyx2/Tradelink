/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The app serves no optimised images, so keep the optimiser endpoint off.
  images: { unoptimized: true },
};

module.exports = nextConfig;
