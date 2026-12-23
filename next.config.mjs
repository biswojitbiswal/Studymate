const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL;

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  distDir: process.env.STUDYNEST_NEXT_DIST_DIR || ".next",
  // AI streams may outlast the default upstream proxy timeout.
  experimental: { proxyTimeout: 180_000 },

  images: {
    domains: ["res.cloudinary.com"],

    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
    ],
  },

  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${BACKEND}/api/:path*`,
      },
    ];
  },
  // async rewrites() {
  //   return [
  //     {
  //       source: "/api/:path*",
  //       destination: `${BACKEND}/api/:path*`,
  //     },
  //   ];
  // },
};

export default nextConfig;
