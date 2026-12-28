/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  allowedDevOrigins: ['192.168.0.58'],
  experimental: {
    // React <ViewTransition> between Settings subpages — see components/shell/SectionTransition.tsx.
    viewTransition: true,
    // Going back to a page seen in the last 30 seconds shows it at once instead of
    // asking the server again. A Server Action that revalidates, or `router.refresh()`,
    // empties this memory; only writes from outside the browser can lag behind it.
    staleTimes: { dynamic: 30 },
  },
};

export default nextConfig;
