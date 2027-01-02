/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  allowedDevOrigins: ['192.168.0.58'],
  // `next dev` prints what each Server Action was called with, and some take a password
  // or the setup code.
  logging: { serverFunctions: false },
  // Addresses that moved. Bookmarks and the docs of older releases use them.
  redirects: async () => [
    { source: '/settings/general', destination: '/settings/money', permanent: true },
    { source: '/settings/ai-insights', destination: '/settings/insights', permanent: true },
    { source: '/settings/security', destination: '/settings/devices', permanent: true },
    // Renewals became part of Recurring.
    { source: '/renewals', destination: '/recurring', permanent: true },
  ],
  experimental: {
    // An import may be a 2 MB file, and its rows come back as JSON with ids added. The
    // default of 1 MB refused both before the app could say anything.
    serverActions: { bodySizeLimit: '4mb' },
    // React <ViewTransition> between Settings subpages — see components/shell/SectionTransition.tsx.
    viewTransition: true,
    // Going back to a page seen in the last 30 seconds shows it at once instead of
    // asking the server again. A Server Action that revalidates, or `router.refresh()`,
    // empties this memory; only writes from outside the browser can lag behind it.
    // `static` is the same limit for pages the tab bar loads on finger-down; its
    // default is 5 minutes, which would hide an outside write for that long.
    staleTimes: { dynamic: 30, static: 30 },
  },
};

export default nextConfig;
