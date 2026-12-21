import createNextIntlPlugin from "next-intl/plugin";

const apiOrigin = (process.env.API_URL ?? "http://127.0.0.1:4000").replace(
  /\/+$/,
  "",
);

export default createNextIntlPlugin()({
  experimental: {
    optimizePackageImports: ["@tanstack/react-query", "next-intl"],
  },
  serverExternalPackages: ["playwright", "playwright-core"],
  outputFileTracingIncludes: {
    "/*": ["./src/frontend/fonts/aptos/*.woff2"],
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiOrigin}/api/:path*`,
      },
      {
        source: "/:locale(en|km)/contracts/:id/agreement/print",
        destination: `${apiOrigin}/:locale/contracts/:id/agreement/print`,
      },
      {
        source: "/:locale(en|km)/tenants/:id/ledger/print",
        destination: `${apiOrigin}/:locale/tenants/:id/ledger/print`,
      },
    ];
  },
});
