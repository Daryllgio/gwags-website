/** @type {import('next').NextConfig} */
const nextConfig = {
  // The Research Program became the Foretia Fellows Program: old addresses
  // (including links already sent by email) keep working. The first network
  // profile also moved from its placeholder address.
  async redirects() {
    const moved = [['/initiatives/research', '/initiatives/foretia-fellows'], ['/apply/research', '/apply/foretia-fellows'], ['/network/org-1', '/network/junior-espoir-foundation']]
    return moved.flatMap(([from, to]) => [
      { source: from, destination: to, permanent: true },
      { source: `${from}/:path*`, destination: `${to}/:path*`, permanent: true },
      { source: `/fr${from}`, destination: `/fr${to}`, permanent: true },
      { source: `/fr${from}/:path*`, destination: `/fr${to}/:path*`, permanent: true },
    ])
  },
};

export default nextConfig;
