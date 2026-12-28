import { chromium } from "@playwright/test";
import { HealthError, verifyHealth } from "./health.mjs";

const production = process.argv.includes("--live");
const site = "https://nimantha.online";
const preview = "http://localhost:4182";
const revision = process.env.PORTFOLIO_REVISION;
const storage = process.env.NEXT_PUBLIC_SUPABASE_URL;
const fixture = storage === "http://127.0.0.1:4318";
// The synthetic backend also forwards local HTML so test images are same-origin under production CSP.
const base = production ? site : fixture ? storage : preview;
class SmokeError extends Error {}
function check(condition, message) {
  if (!condition) throw new SmokeError(message);
}

async function get(url, status = 200) {
  const response = await fetch(url, {
    cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(15000),
  });
  check(response.status === status, `Expected ${status}, received ${response.status} at ${new URL(url).pathname}`);
  return response;
}

const health = phase => verifyHealth({ base, revision, production, phase });

async function verify() {
  check(/^[0-9a-f]{40}$/.test(revision ?? "") && storage && process.env.NEXT_PUBLIC_SITE_URL === site,
    "Missing revision, storage origin or canonical origin");
  if (production) {
    if (process.env.GITHUB_SHA) check(revision === process.env.GITHUB_SHA, "Expected revision differs from Actions SHA");
    check(!fixture, "Live checks require hosted storage");
    await health("readiness");
    const suffix = "/work?smoke=redirect";
    const redirect = await get(site.replace("https://", "https://www.") + suffix, 301);
    check(redirect.headers.get("location") === site + suffix, "www redirect mismatch");
    const http = await fetch(site.replace("https:", "http:") + suffix, { redirect: "manual", signal: AbortSignal.timeout(10000) });
    check([301, 308].includes(http.status) && http.headers.get("location") === site + suffix, "HTTPS redirect mismatch");
  }
  await health("pre-browser");
  const sitemap = await (await get(base + "/sitemap.xml")).text();
  const urls = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), match => new URL(match[1]));
  const publicPaths = ["/", "/work", "/blog", "/about", "/services", "/contact"];
  check(urls.every(url => url.origin === site && !url.username && !url.password && !url.search && !url.hash) &&
    publicPaths.every(path => urls.some(url => url.pathname === path)), "Invalid canonical sitemap");
  check((await (await get(base + "/robots.txt")).text()).includes(site + "/sitemap.xml"), "Invalid robots origin");
  const projects = urls.filter(url => url.pathname.startsWith("/work/"));
  check(projects.length > 0, "Empty project sitemap");
  const articles = urls.filter(url => url.pathname.startsWith("/blog/"));
  const api = await get(base + "/api/admin/bootstrap", 401);
  check(/no-store/.test(api.headers.get("cache-control")) && (await api.json()).success === false, "Anonymous admin protection failed");

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(15000);
    const originals = new Set();
    let broken = false;
    page.on("pageerror", () => { broken = true; });
    page.on("request", req => {
      if (req.url().includes("/storage/v1/render/image/")) broken = true;
    });
    page.on("response", res => {
      if (res.request().resourceType() === "image" &&
          (!res.ok() || !res.headers()["content-type"]?.startsWith("image/"))) broken = true;
    });
    check(fixture || articles.length, "Published article missing from sitemap");
    for (const path of ["/", "/work", ...projects.map(url => url.pathname), "/blog",
      ...articles.map(url => url.pathname), "/about", "/services", "/contact", "/admin"]) {
      console.log("Checking", path);
      const response = await page.goto(base + path, { waitUntil: "domcontentloaded" });
      check(response?.status() === 200 && page.url() === base + path, "Route failed: " + path);
      const headers = response.headers();
      const csp = headers["content-security-policy"] ?? "";
      check(headers["x-content-type-options"] === "nosniff" && headers["x-frame-options"] === "DENY" &&
        headers["referrer-policy"] === "strict-origin-when-cross-origin" &&
        csp.includes("frame-ancestors 'none'") && csp.includes("object-src 'none'") && !csp.includes("unsafe-eval"), "Security header mismatch: " + path);
      await page.locator("h1").first().waitFor({ state: "attached" });
      if (path === "/admin") {
        const script = csp.split(";").find(s => s.trim().startsWith("script-src ")) ?? "";
        check(script.includes("'nonce-") && !script.includes("unsafe-inline") && /private.*no-store/.test(headers["cache-control"]),
          "Admin CSP or cache policy mismatch");
        await page.getByRole("button", { name: /sign in/i }).waitFor();
        check(await page.getByRole("button", { name: /sign in/i }).isEnabled(), "Login did not hydrate");
        continue;
      }
      const stats = await page.evaluate(async ({ storage, site }) => {
        const sources = [];
        let webp = 0;
        const images = Array.from(document.images);
        for (const img of images) img.loading = "eager";
        for (const img of images) {
          if (!img.getClientRects().length) continue;
          await img.decode();
          if (!img.naturalWidth) throw new Error("Image failed");
          const url = new URL(img.currentSrc);
          if (url.pathname.startsWith("/images/optimized/") && url.pathname.endsWith(".webp") && img.srcset) webp++;
          if (img.closest(".project-cover,.gallery-open,.about-work-image,.lightbox-stage,.lightbox-thumbnails")) {
            if (!img.currentSrc.startsWith(storage + "/storage/v1/object/public/project-images/") ||
                img.srcset || url.search || url.hash) throw new Error("Unexpected project source");
            sources.push(img.currentSrc);
          }
        }
        const wrongCanonical = [...document.querySelectorAll("link[rel=canonical]")].some(el =>
          el.href !== new URL(location.pathname, site).href);
        // vinext adds absolute module preloads for the current preview origin during hydration.
        const loopback = [...document.querySelectorAll("[href],[src],[action]")].some(el =>
          ["href", "src", "action"].some(attr => {
            const value = el.getAttribute(attr);
            if (!value || !/^(?:https?:)?\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/i.test(value)) return false;
            const url = new URL(value, location.href);
            if (url.origin === location.origin && el.matches("link[rel=modulepreload]") &&
                url.pathname.startsWith("/_next/")) return false;
            return !value.startsWith(storage + "/storage/v1/object/public/project-images/");
          }));
        const invalid = wrongCanonical || loopback;
        return { sources, webp, invalid, failed: !!document.querySelector(".image-error") };
      }, { storage, site });
      check(!stats.invalid && !stats.failed && !broken, "Image, canonical or browser failure: " + path);
      if (["/", "/about"].includes(path)) check(stats.webp >= 2, "Responsive WebP missing");
      if (path === "/work") check(stats.sources.length >= (fixture ? 1 : 9), "Project covers missing");
      if (path.startsWith("/work/") && !fixture) check(stats.sources.length > 0, "Gallery missing");
      for (const src of stats.sources) originals.add(src);
    }
    check(originals.size >= (fixture ? 2 : 42), "Missing expected project screenshots");
    console.log(`Verified ${projects.length} projects, ${originals.size} originals, protected routes and public assets.`);
  } finally {
    await browser.close();
  }
  await health("final");
  console.log("Healthy release", revision);
}

// Avoid printing browser request URLs, upstream responses or environment values.
verify().catch(error => {
  console.error((error instanceof SmokeError || error instanceof HealthError) && !/https?:|\n/.test(error.message)
    ? error.message.slice(0, 150) : "Worker smoke checks failed. Inspect route status and browser diagnostics.");
  process.exitCode = 1;
});
