import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { validateEnvironment } from "@/lib/environment";
export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "no-store, max-age=0" };
  // Keep operational detail in Worker logs, never in the public health response.
  let stage = "configuration";
  try {
    const { supabaseUrl, anonKey } = validateEnvironment();
    stage = "release-identity";
    // Only the legacy standalone release has a filesystem marker.
    const revision = process.env.PORTFOLIO_REVISION ??
      (process.env.PORTFOLIO_DEPLOY_TARGET === "cloudflare"
        ? ""
        : (await readFile(join(process.cwd(), "DEPLOYED_SHA"), "utf8")).trim());
    if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error("Release identity missing");
    stage = "upstream-request";
    const response = await fetch(`${supabaseUrl}/rest/v1/site_intro?select=id&id=eq.site-intro&limit=1`, { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` }, cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (response.status !== 200) {
      stage = response.status === 401 || response.status === 403 ? "upstream-access" :
        response.status === 429 ? "upstream-throttled" :
        response.status >= 500 ? "upstream-5xx" : "upstream-rejected";
      throw new Error();
    }
    stage = "upstream-json";
    const rows: unknown = await response.json();
    stage = "upstream-sentinel";
    if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.id !== "site-intro") throw new Error("Content service unavailable");
    return NextResponse.json({ status: "ok", revision }, { headers });
  } catch (error) {
    const timedOut = error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name);
    console.warn("Health check unavailable", { stage, timedOut });
    return NextResponse.json({ status: "unavailable" }, { status: 503, headers });
  }
}
