import { defineConfig } from "vite";
import { validateWorkerBuild } from "./lib/environment";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { kvDataAdapter } from "@vinext/cloudflare/cache/kv-data-adapter";
import { imagesOptimizer } from "@vinext/cloudflare/images/images-optimizer";

export default defineConfig({
  // Keep the Worker render and hydrated image props in sync, including vite dev.
  define: { "process.env.PORTFOLIO_DEPLOY_TARGET": JSON.stringify("cloudflare") },
  plugins: [
    {
      name: "portfolio-worker-build",
      apply: "build",
      config() {
        if (process.env.PORTFOLIO_RELEASE === "production") validateWorkerBuild(process.env);
      },
    },
    vinext({
      cache: { data: kvDataAdapter() },
      images: { optimizer: imagesOptimizer() },
    }),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
