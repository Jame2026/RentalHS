import createNextIntlPlugin from "next-intl/plugin";

export default createNextIntlPlugin()({
  serverExternalPackages: ["playwright", "playwright-core"],
  outputFileTracingIncludes: {
    "/*": ["./src/frontend/fonts/aptos/*.woff2"],
    "/api/**": [
      "./src/frontend/fonts/kantumruy-pro/KantumruyPro-Regular.woff2",
    ],
  },
});
