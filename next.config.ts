import createNextIntlPlugin from "next-intl/plugin";

const apiOrigin = (process.env.API_URL ?? "http://127.0.0.1:5000").replace(
  /\/+$/,
  "",
);

export default createNextIntlPlugin()({
  poweredByHeader: false,
  experimental: {
    // Lets a page a user may not open answer 403; see forbidden.tsx.
    authInterrupts: true,
    // Reuse recent page segments during rapid local navigation only.
    ...(process.env.NODE_ENV === "development"
      ? { staleTimes: { dynamic: 5 } }
      : {}),
    optimizePackageImports: ["@tanstack/react-query", "next-intl"],
  },
  // exceljs loads unzipper, whose optional S3 support requires a package we do not install.
  serverExternalPackages: ["exceljs", "playwright", "playwright-core"],
  outputFileTracingIncludes: {
    "/*": [
      "./src/frontend/fonts/aptos/*.woff2",
      "./src/frontend/fonts/khmer-os/*.ttf",
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Stop other sites from framing the app and tricking users into clicks.
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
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
      {
        source: "/:locale(en|km)/reports/:key/print",
        destination: `${apiOrigin}/:locale/reports/:key/print`,
      },
    ];
  },
});
