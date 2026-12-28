import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setTimeout as sleep } from "node:timers/promises";
import { HealthError, verifyHealth } from "../scripts/deploy/health.mjs";

vi.mock("node:timers/promises", () => ({ setTimeout: vi.fn(async () => {}) }));

const revision = "a".repeat(40);
const previous = "a".repeat(39) + "b";
const release = { base: "https://example.test", revision, production: true, phase: "readiness" };
const final = { ...release, phase: "final" };
const fetcher = vi.fn<typeof fetch>();
const healthy = (sha = revision) => Response.json({ status: "ok", revision: sha }, {
  headers: { "Cache-Control": "private, no-store" },
});

beforeEach(() => {
  vi.stubGlobal("fetch", fetcher);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("Worker release verification", () => {
  it("recovers from the observed 200 → 503 → 200 sequence without retrying the release", async () => {
    fetcher.mockResolvedValueOnce(healthy())
      .mockResolvedValueOnce(new Response("private fixture", { status: 503 }))
      .mockResolvedValueOnce(healthy());
    await verifyHealth(release);
    await verifyHealth({ ...release, phase: "pre-browser" });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledExactlyOnceWith(2000);
    expect(console.warn).toHaveBeenCalledWith("Release health", expect.objectContaining({
      phase: "pre-browser", http: 503, attempt: 1, retryInMs: 2000,
    }));
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain("private fixture");
  });

  it("waits for propagation, requiring the entire SHA even when the prefix matches", async () => {
    fetcher.mockResolvedValueOnce(healthy(previous)).mockResolvedValueOnce(healthy());
    await verifyHealth(release);
    expect(sleep).toHaveBeenCalledExactlyOnceWith(5000);
    expect(console.warn).toHaveBeenCalledWith("Release health",
      expect.objectContaining({ reason: "revision-mismatch" }));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("fails the final gate when another valid revision persists", async () => {
    fetcher.mockImplementation(async () => healthy(previous));
    await expect(verifyHealth(final)).rejects.toThrow(/revision-mismatch.*exhausted/);
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(vi.mocked(sleep).mock.calls.map(([ms]) => ms)).toEqual([2000, 4000, 8000]);
  });

  it("bounds timeouts and retries network interruptions without printing exception details", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    fetcher.mockRejectedValueOnce(new DOMException("private fixture", "TimeoutError"))
      .mockRejectedValueOnce(new TypeError("private fixture", { cause: { code: "ECONNRESET" } }))
      .mockResolvedValueOnce(healthy());
    await verifyHealth(final);
    expect(timeout.mock.calls).toEqual([[10000], [10000], [10000]]);
    for (const [url, init] of fetcher.mock.calls) {
      expect(url).toBe(release.base + "/api/health");
      expect(init).toMatchObject({ cache: "no-store", redirect: "manual", signal: expect.any(AbortSignal) });
    }
    const logs = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(logs).toContain("timeout");
    expect(logs).toContain("network-error");
    expect(logs).not.toContain("private fixture");
  });

  it("exhausts the readiness budget without a trailing sleep or a successful result", async () => {
    fetcher.mockImplementation(async () => new Response(null, { status: 503 }));
    await expect(verifyHealth(release)).rejects.toThrow(/retry budget exhausted/);
    expect(fetcher).toHaveBeenCalledTimes(12);
    expect(sleep).toHaveBeenCalledTimes(11);
    expect(console.log).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenLastCalledWith("Release health",
      expect.objectContaining({ attempt: 12, retryInMs: 0 }));
  });

  it("fails immediately on redirects, denied access, malformed health and cacheable responses", async () => {
    for (const response of [
      new Response(null, { status: 301 }), new Response(null, { status: 401 }),
      new Response(null, { status: 403 }), new Response(null, { status: 404 }),
      new Response("private fixture"), Response.json({ status: "unavailable", revision }),
      healthy("bad"), healthy([revision] as unknown as string),
      Response.json({ status: "ok", revision }, { headers: { "Cache-Control": "no-store-fake" } }),
    ]) {
      fetcher.mockResolvedValueOnce(response);
      await expect(verifyHealth(final)).rejects.toThrow(/non-retryable/);
    }
    expect(sleep).not.toHaveBeenCalled();
    expect(console.log).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain("private fixture");
  });

  it("rejects an invalid expected revision before fetching and never retries local checks", async () => {
    await expect(verifyHealth({ ...release, revision: "main" })).rejects.toThrow(HealthError);
    expect(fetcher).not.toHaveBeenCalled();
    fetcher.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(verifyHealth({ ...final, production: false })).rejects.toThrow(HealthError);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});
