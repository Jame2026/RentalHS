import createNextIntlPlugin from "next-intl/plugin";

export default createNextIntlPlugin()({ serverExternalPackages: ["playwright", "playwright-core"] });
