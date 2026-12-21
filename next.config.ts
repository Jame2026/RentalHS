import createNextIntlPlugin from "next-intl/plugin";

export default createNextIntlPlugin()({
  experimental: {
    optimizePackageImports: ["@tanstack/react-query", "next-intl"],
  },
  serverExternalPackages: ["playwright", "playwright-core"],
  outputFileTracingIncludes: {
    "/*": ["./src/frontend/fonts/aptos/*.woff2"],
    "/api/**": [
      "./src/frontend/fonts/kantumruy-pro/KantumruyPro-Regular.woff2",
    ],
  },
});
