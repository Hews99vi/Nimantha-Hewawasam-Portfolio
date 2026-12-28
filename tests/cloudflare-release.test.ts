import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/health/route";
import { validateWorkerBuild } from "@/lib/environment";
import { checkBuild, checkVersion } from "../scripts/deploy/cloudflare.mjs";

const revision = "a".repeat(40);
const namespace = "1".repeat(32);
const env = {
  PORTFOLIO_REVISION: revision,
  GITHUB_SHA: revision,
  PORTFOLIO_DEPLOY_TARGET: "cloudflare",
  CLOUDFLARE_KV_NAMESPACE_ID: namespace,
  NEXT_PUBLIC_SITE_URL: "https://nimantha.online",
  NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_synthetic",
};
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Cloudflare release boundaries", () => {
  it("rejects a local origin, an unknown release or privileged credentials before bundling", () => {
    expect(validateWorkerBuild(env).siteUrl).toBe(env.NEXT_PUBLIC_SITE_URL);
    const claims = Buffer.from(JSON.stringify({ role: "service_role", ref: "demo" })).toString("base64url");
    for (const overrides of [
      { NEXT_PUBLIC_SITE_URL: "http://localhost:3000" },
      { PORTFOLIO_REVISION: "main" },
      { NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_secret_fixture" },
      { NEXT_PUBLIC_SUPABASE_ANON_KEY: "test." + claims + ".test" },
    ]) expect(() => validateWorkerBuild({ ...env, ...overrides })).toThrow();
  });

  it("rejects the wrong target, missing KV, unexpected bindings and stale versions", () => {
    const texts = Object.entries(env)
      .filter(([key]) => key.startsWith("NEXT_PUBLIC_") || key === "PORTFOLIO_REVISION");
    const config = {
      name: "nimantha-portfolio", manifest: { mainModule: "worker.js" },
      env: {
        ASSETS: { type: "assets" }, IMAGES: { type: "images" },
        VINEXT_KV_CACHE: { type: "kv", id: namespace },
        ...Object.fromEntries(texts.map(([name, value]) => [name, { type: "text", value }])),
      },
    };
    checkBuild(config, env);
    expect(() => checkBuild({ ...config, name: "other" }, env)).toThrow();
    expect(() => checkBuild(config, { ...env, GITHUB_SHA: "b".repeat(40) })).toThrow();
    expect(() => checkBuild(config, { ...env, CLOUDFLARE_KV_NAMESPACE_ID: "" })).toThrow();
    const remote = [
      { name: "ASSETS", type: "assets" }, { name: "IMAGES", type: "images" },
      { name: "VINEXT_KV_CACHE", type: "kv_namespace", namespace_id: namespace },
      ...texts.map(([name, text]) => ({ name, type: "plain_text", text })),
    ];
    const version = { resources: { bindings: remote } };
    checkVersion(version, env, true);
    expect(() => checkVersion(version, { ...env, CLOUDFLARE_KV_NAMESPACE_ID: "2".repeat(32) }, false)).toThrow();
    expect(() => checkVersion({ resources: { bindings: [...remote, { name: "EXTRA", type: "secret_text" }] } }, env, false)).toThrow();
    expect(() => checkVersion(version, { ...env, PORTFOLIO_REVISION: "c".repeat(40) }, true)).toThrow();
  });

  it("checks a fresh singleton on each request and fails closed without a Worker revision", async () => {
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const get = vi.fn().mockResolvedValueOnce(Response.json([{ id: "site-intro" }]))
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json({ internal: "sensitive" }, { status: 403 }))
      .mockRejectedValueOnce(new Error("synthetic outage"));
    vi.stubGlobal("fetch", get);
    const ok = await GET();
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ status: "ok", revision });
    expect(get).toHaveBeenCalledWith(expect.stringContaining("/rest/v1/site_intro?"),
      expect.objectContaining({ cache: "no-store" }));
    for (let i = 0; i < 4; i++) {
      if (i === 3) vi.stubEnv("PORTFOLIO_REVISION", undefined);
      const failure = await GET();
      expect(failure.status).toBe(503);
      expect(failure.headers.get("cache-control")).toContain("no-store");
      expect(await failure.json()).toEqual({ status: "unavailable" });
    }
    expect(get).toHaveBeenCalledTimes(4);
    expect(warn.mock.calls.map(([, details]) => details)).toEqual([
      { stage: "upstream-sentinel", timedOut: false },
      { stage: "upstream-access", timedOut: false },
      { stage: "upstream-request", timedOut: false },
      { stage: "release-identity", timedOut: false },
    ]);
  });

  it("keeps configuration and upstream timeout diagnostics out of the HTTP response", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const get = vi.fn().mockRejectedValue(new DOMException("private fixture", "TimeoutError"));
    vi.stubGlobal("fetch", get);
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    for (const valid of [true, false]) {
      if (!valid) vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
      const result = await GET();
      expect(result.status).toBe(503);
      expect(await result.json()).toEqual({ status: "unavailable" });
    }
    expect(get).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls.map(([, details]) => details)).toEqual([
      { stage: "upstream-request", timedOut: true },
      { stage: "configuration", timedOut: false },
    ]);
  });
});
