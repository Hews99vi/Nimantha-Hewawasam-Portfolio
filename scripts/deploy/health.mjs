import { setTimeout as sleep } from "node:timers/promises";

const isRevision = value => typeof value === "string" && /^[0-9a-f]{40}$/.test(value);
const transient = new Set([408, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524]);
const transport = new Set([
  "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "EAI_AGAIN", "EPIPE",
  "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT", "UND_ERR_SOCKET",
]);

export class HealthError extends Error {}

async function probe(url, expected) {
  const signal = AbortSignal.timeout(10000);
  let response;
  try {
    response = await fetch(url, { cache: "no-store", redirect: "manual", signal });
    const { status, headers } = response;
    if (status !== 200) {
      await response.body?.cancel();
      return { status, reason: "http-error", retry: transient.has(status) };
    }

    const data = await response.json();
    if (data?.status !== "ok" || !isRevision(data.revision))
      return { status, reason: "invalid-health-payload" };
    if (!headers.get("cache-control")?.split(",").some(s => s.trim().toLowerCase() === "no-store"))
      return { status, reason: "missing-no-store" };
    if (data.revision !== expected)
      return { status, reason: "revision-mismatch", retry: true, observed: data.revision.slice(0, 12) };
    return { status, reason: "healthy" };
  } catch (error) {
    if (signal.aborted || error?.name === "TimeoutError" || error?.name === "AbortError")
      return { reason: "timeout", retry: true };
    const code = error?.cause?.code ?? error?.code;
    if (transport.has(code) || (!response && !code && error instanceof TypeError))
      return { reason: "network-error", retry: true };
    return { reason: response ? "invalid-health-response" : "request-failed" };
  }
}

// Only retry the read-only live probe. A failure must never repeat the promotion or browser suite.
export async function verifyHealth({ base, revision, production, phase }) {
  if (!isRevision(revision)) throw new HealthError("Invalid expected release revision");
  const readiness = phase === "readiness";
  const attempts = production ? (readiness ? 12 : 4) : 1;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const started = Date.now();
    const result = await probe(base + "/api/health", revision);
    const retry = result.retry && attempt < attempts;
    const delay = readiness ? 5000 : 2000 * 2 ** (attempt - 1);
    // Never log response bodies, arbitrary headers or exception messages.
    const log = {
      phase, attempt, attempts, http: result.status, reason: result.reason,
      expected: revision.slice(0, 12), observed: result.observed,
      elapsedMs: Date.now() - started, retryInMs: retry ? delay : 0,
    };
    if (result.reason === "healthy") {
      console.log("Release health", log);
      return;
    }
    console.warn("Release health", log);
    if (!retry) {
      const outcome = result.retry ? "retry budget exhausted" : "non-retryable failure";
      throw new HealthError(`Release health ${phase}: ${result.reason} (${outcome}, ${attempt}/${attempts} attempts). Inspect Worker logs and active version.`);
    }
    await sleep(delay);
  }
}
