export type PublicEnvironment = { supabaseUrl: string; anonKey: string; siteUrl: string };
export const productionOrigin = "https://nimantha.online";

// Only public client credentials belong in NEXT_PUBLIC_* or Worker text bindings.
export function validateWorkerBuild(values: Record<string, string | undefined>) {
  const env = validateEnvironment(values);
  if (env.siteUrl !== productionOrigin || values.PORTFOLIO_DEPLOY_TARGET !== "cloudflare")
    throw new Error("Cloudflare requires the production origin and deployment target.");
  if (!/^[0-9a-f]{40}$/.test(values.PORTFOLIO_REVISION ?? ""))
    throw new Error("Provide a full Git commit for PORTFOLIO_REVISION.");
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(env.supabaseUrl))
    throw new Error("Use the hosted Supabase project origin.");
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.anonKey)) {
    try {
      const [header, payload, signature, extra] = env.anonKey.split(".");
      const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
      if (!header || !signature || extra !== undefined || claims.role !== "anon" ||
          claims.ref !== new URL(env.supabaseUrl).hostname.split(".")[0]) throw new Error();
    } catch {
      throw new Error("Use the project's public Supabase anon or publishable key.");
    }
  }
  return env;
}
export function validateEnvironment(values: Record<string, string | undefined> = process.env): PublicEnvironment {
  const supabaseUrl = values.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anonKey = values.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const siteUrl = values.NEXT_PUBLIC_SITE_URL ?? "";
  for (const [name, value] of [["NEXT_PUBLIC_SUPABASE_URL", supabaseUrl], ["NEXT_PUBLIC_SITE_URL", siteUrl]]) {
    try {
      const url = new URL(value);
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== "/") throw new Error();
    } catch { throw new Error(`${name} must be a complete http(s) origin, for example https://example.com.`); }
  }
  if (!anonKey || /YOUR_|REPLACE_/i.test(anonKey)) throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is missing or is a placeholder.");
  return { supabaseUrl, anonKey, siteUrl };
}
