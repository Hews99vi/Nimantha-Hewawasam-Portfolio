import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "nimantha-portfolio",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-28",
    compatibilityFlags: ["nodejs_compat"],

    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: [
        "/*",
        "!/_next/static/*",
        "!/*/_next/static/*",
      ],
    },

    env: {
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
      VINEXT_KV_CACHE: bindings.kv({ id: process.env.CLOUDFLARE_KV_NAMESPACE_ID }),
      PORTFOLIO_REVISION: bindings.text(process.env.PORTFOLIO_REVISION ?? ""),

      NEXT_PUBLIC_SUPABASE_URL: bindings.text(
        process.env.NEXT_PUBLIC_SUPABASE_URL!
      ),

      NEXT_PUBLIC_SUPABASE_ANON_KEY: bindings.text(
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),

      NEXT_PUBLIC_SITE_URL: bindings.text(
        process.env.NEXT_PUBLIC_SITE_URL!
      ),
    },
  }),
});
