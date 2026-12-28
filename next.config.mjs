/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  allowedDevOrigins: ['192.168.0.58'],
  experimental: {
    // React <ViewTransition> between Settings subpages — see components/shell/SectionTransition.tsx.
    viewTransition: true,
  },
};

export default nextConfig;
