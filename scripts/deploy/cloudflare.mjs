import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { stripVTControlCharacters } from "node:util";
import { fileURLToPath } from "node:url";

const worker = "nimantha-portfolio";
const hostname = "nimantha.online";
const namespace = "VINEXT_KV_CACHE";
const bindings = {
  ASSETS: "assets", IMAGES: "images", [namespace]: "kv",
  NEXT_PUBLIC_SITE_URL: "text", NEXT_PUBLIC_SUPABASE_URL: "text",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "text", PORTFOLIO_REVISION: "text",
};
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

function requireState(ok, description) {
  if (!ok) throw new ReleaseError(description);
}

class ReleaseError extends Error {}

export function checkBuild(config, env) {
  requireState(config.name === worker && config.manifest?.mainModule, "Wrong Worker build");
  requireState(/^[0-9a-f]{32}$/.test(env.CLOUDFLARE_KV_NAMESPACE_ID ?? "") &&
    config.env[namespace]?.id === env.CLOUDFLARE_KV_NAMESPACE_ID, "Pin the existing KV namespace");
  requireState(Object.keys(config.env).length === Object.keys(bindings).length, "Review unexpected bindings");
  for (const [key, type] of Object.entries(bindings)) {
    const binding = config.env[key];
    requireState(binding?.type === type, "Missing or changed binding type");
    if (type === "text") requireState(env[key] && binding.value === env[key], "Build and runtime values disagree");
  }
  requireState(env.NEXT_PUBLIC_SITE_URL === "https://" + hostname &&
    env.PORTFOLIO_REVISION === env.GITHUB_SHA && /^[a-f0-9]{40}$/.test(env.GITHUB_SHA ?? ""),
    "Unexpected production origin or revision");
}

export function checkVersion(version, env, uploaded) {
  const remote = version.resources?.bindings;
  requireState(Array.isArray(remote), "Cannot verify Worker bindings");
  for (const binding of remote) {
    const type = Object.hasOwn(bindings, binding.name) && bindings[binding.name];
    requireState(type && (type === "text" ? binding.type === "plain_text" :
      type === "kv" ? binding.type === "kv_namespace" : binding.type === type), "Unexpected dashboard binding. Review before promotion.");
    if (type === "kv") requireState(binding.namespace_id === env.CLOUDFLARE_KV_NAMESPACE_ID, "Existing KV mismatch");
    if (type === "text" && (uploaded || binding.name.startsWith("NEXT_PUBLIC_")))
      requireState(binding.text === env[binding.name], "Worker text binding mismatch");
  }
  for (const name of Object.keys(bindings)) {
    if (name !== "PORTFOLIO_REVISION" || uploaded)
      requireState(remote.some(binding => binding.name === name), "Required Worker binding absent");
  }
}

// Capture both streams. cf can include text bindings or API diagnostics in its output.
function cf(args) {
  const result = spawnSync("./node_modules/.bin/cf", args, {
    encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 300000,
  });
  requireState(result.status === 0 && !result.error,
    "Cloudflare command failed. Check deployment history before retrying.");
  return stripVTControlCharacters(result.stdout + "\n" + result.stderr);
}

async function release(env) {
  requireState(env.GITHUB_ACTIONS === "true" && env.GITHUB_EVENT_NAME === "workflow_dispatch" &&
    env.GITHUB_REF === "refs/heads/main" && env.GITHUB_REPOSITORY === "Hews99vi/Nimantha-Hewawasam-Portfolio" &&
    env.RELEASE_APPROVED === "true" && env.CLOUDFLARE_DEPLOY_ENABLED === "true", "Production deployment is locked");
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, GITHUB_SHA: sha } = env;
  requireState(/^[a-f0-9]{32}$/.test(account ?? "") && token, "Missing Cloudflare credentials");
  const config = JSON.parse(await readFile(".cloudflare/output/v1/workers/default/worker.config.json", "utf8"));
  checkBuild(config, env);
  const api = async path => {
    const response = await fetch("https://api.cloudflare.com/client/v4/accounts/" + account + "/workers/" + path, {
      headers: { Authorization: "Bearer " + token }, redirect: "error", signal: AbortSignal.timeout(15000),
    });
    requireState(response.ok, "Cloudflare read check failed: " + response.status);
    const data = await response.json();
    requireState(data.success && data.result, "Cloudflare read check failed");
    return data.result;
  };
  const script = "scripts/" + worker;
  async function current() {
    const domains = await api("domains?hostname=" + hostname);
    requireState(domains.some(d => d.hostname === hostname && d.service === worker &&
      d.environment === "production" && d.enabled !== false), "Existing custom domain mismatch");
    const { deployments } = await api(script + "/deployments");
    const [latest, prior] = deployments.sort((a, b) => Date.parse(b.created_on) - Date.parse(a.created_on));
    requireState(Date.parse(latest?.created_on) > (prior ? Date.parse(prior.created_on) : 0),
      "Deployment order is ambiguous");
    const active = latest?.versions;
    requireState(active?.length === 1 && active[0].percentage === 100 && uuid.test(active[0].version_id),
      "Missing Worker or traffic split detected");
    return active[0].version_id;
  }

  const previous = await current();
  checkVersion(await api(script + "/versions/" + previous), env, false);
  console.log("Previous Worker version for manual rollback:", previous);
  const log = cf(["workers", "versions", "create", "--prebuilt", "--tag", sha, "--message", "Git " + sha]);
  const ids = Array.from(log.matchAll(/Worker Version ID:\s*([\da-f-]{36})\b/gi), match => match[1]);
  const id = ids.length === 1 ? ids[0] : undefined;
  requireState(uuid.test(id ?? "") && id !== previous, "No unique uploaded version confirmed");
  const candidate = await api(script + "/versions/" + id);
  requireState(candidate.id === id && candidate.annotations?.["workers/tag"] === sha, "Uploaded tag mismatch");
  checkVersion(candidate, env, true);
  requireState(await current() === previous, "Active deployment changed during upload");
  cf(["workers", "deployments", "create", "--worker", worker, "--strategy", "percentage",
    "--versions", JSON.stringify([{ version_id: id, percentage: 100 }])]);
  requireState(await current() === id, "Deployment mismatch. Inspect the Worker before retrying.");
  console.log("Activated Worker version", id, "for", sha);
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  release(process.env).catch(error => {
    console.error(error instanceof ReleaseError ? error.message :
      "Deployment stopped. Check approvals, remote bindings, version metadata and Cloudflare permissions.");
    process.exitCode = 1;
  });
}
