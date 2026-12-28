# Nimantha Hewawasam Portfolio

Next.js App Router portfolio with a Supabase CMS. Public pages: Home, Work, project details, About, Services, Blog/article details, and Contact. `/admin` uses Supabase Auth plus membership in `public.admins`.

## Local development

Use Node.js 22 LTS (22.12 or newer within Node 22) and npm. Install with `npm ci`, copy `.env.example` to `.env.local`, and set your Supabase URL, public anon key, and canonical site URL. Run `npm run dev`.

Only `next dev` without Supabase configuration uses development content. Configured database failures are explicit errors in both public pages and admin; collections deliberately left empty stay empty. Production build/start requires valid Supabase settings and a complete canonical origin. Use `NEXT_PUBLIC_SITE_URL=http://localhost:3000` locally and your real HTTPS origin in production. Database failures never create editable sample records. Successful ISR entries remain subject to Next.js revalidation behavior; unavailable content offers retry.

## Hero actions

Introduction keeps editable primary and secondary action labels/destinations. The defaults are **View projects** (`/work`) and **Get in touch** (`/contact`). Exact original seed pairs are upgraded consistently when content is read by the public site and admin; customized values are preserved. No database command or reseeding is needed for this refinement. Saving Introduction invalidates the shared public content cache.

## Social icons

Admin → Social Links provides **LinkedIn**, **GitHub**, and **WhatsApp** brand icons with live previews. Existing `LinkedIn` + `briefcaseBusiness` and `GitHub` + `code2` pairs display the corresponding brand logo in both public content and admin; other custom selections are preserved. Saving an item persists the selected key. URLs remain separately editable: use a complete `https://` profile URL, without a leading `#`. No migration or reseeding is needed.

The inline SVG logos use unchanged artwork from [Font Awesome Free 7.3.1](https://github.com/FortAwesome/Font-Awesome/tree/7.x/svgs/brands), copyright 2026 Fonticons, Inc., under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Attribution is retained in the SVG descriptions and source. They inherit the existing text color and require no external icon service.

## WhatsApp contact

For an existing database, run `supabase/migrations/202611240001_contact_whatsapp.sql` once in the Supabase SQL editor before deploying this feature. It adds an optional column and format constraint without changing contact content or access policies. New databases using `supabase/schema.sql` already include it. Do not reseed.

In **Admin → Contact**, enter **WhatsApp number (optional)** with `+` and the country code, for example `+94 77 123 4567` (format example only), then **Save Changes**. Omit the local leading zero. Spaces, brackets and hyphens are accepted and removed when saved. Clear the field and save to hide WhatsApp. Invalid input or failed saves keep your edits; missing migration errors name the SQL file to apply.

The Contact panel shows the saved number with the recognizable WhatsApp logo and a **Chat on WhatsApp** link. It follows [WhatsApp’s documented click-to-chat format](https://faq.whatsapp.com/5913398998672934). No message is sent by the website. Confirm the number belongs to your active WhatsApp account; format validation cannot establish account ownership or availability. Older contact records remain usable with the field empty. Saving Contact invalidates the shared public cache.

## Database upgrade — existing installations

1. Back up the database. Apply `supabase/migrations/202610270001_project_galleries.sql`, `supabase/migrations/202611240001_contact_whatsapp.sql`, and `supabase/migrations/202611240002_admin_integrity.sql` in order in the Supabase SQL editor, skipping already-applied migrations. They are additive/idempotent; the integrity migration installs admin-only transaction functions without rewriting content.
2. Confirm that `projects` has `slug` and `images`, and Storage has the `project-images` bucket with a 20 MB limit and the supplied admin policies.
3. Review the [Cloudflare release instructions](#cloudflare-worker-releases) before enabling the production job. Rebuild after changing any public setting.
4. Use a synthetic or staging project to test admin uploads and write operations. Public release checks use GET requests.

For a new database use `supabase/schema.sql`. **Do not run `supabase/seed.sql` against an existing installation:** it deliberately deletes and replaces content. Its testimonial examples are inactive.

The migration is additive and leaves project IDs/content intact. Existing project slugs are generated once; changing a title does not change its URL. The database trigger makes featured-project changes atomic. Only exact unchanged shipped testimonial examples are deactivated. The previous application can run against the upgraded schema; preserve the new columns and bucket when rolling back. Do not delete originals as part of rollback.

## Project images

Save a project before uploading. Add PNG, JPEG, or WebP files up to 20 MB, at most 10 per project. Uploads use TUS directly to Supabase with progress, cancellation, retry, and resumption, avoiding Namecheap request-body limits. Retry resumes an interrupted transfer within the same editor session; a new file selection starts a new upload. Files are sent unchanged under unique object paths. There is no overwrite policy: replacement means a new upload.

Add alternative text, optional captions, and order images before saving the project. The first image is the cover. Removal is saved before detached files are deleted. A cleanup failure does not undo a successful save; use **Clean up discarded uploads** to retry. Abandoned files from closed admin sessions can remain in Storage: inspect database references before manually removing them. Storage policies prohibit deleting originals still referenced by a saved project.

Use sharp source screenshots, ideally 2400–3200 px wide for desktop work. Originals retain their uploaded bytes and dimensions. Next.js serves responsive previews at quality 90 and large gallery images at quality 95; the original-view/zoom paths bypass transformation. Screenshots are public portfolio assets, including direct URLs to their originals; disabling a project removes it from browsing but does not revoke already shared file URLs.

## Blog journal

`/blog` features one published article and an archive with topic links and a GET search form. Filters use `?q=…&topic=…` URLs, support browser Back/refresh and retain native navigation without JavaScript. Search checks titles, excerpts and active topic names; drafts remain excluded from discovery, related reading and direct URLs.

Admin → Blog Settings keeps the existing fields: **Page heading** is the former eyebrow, **Opening statement** is the former title, and Introduction opens under **About this journal**. Featured title supplies the feature section’s accessible name; featured introduction appears below it. There is no schema change or reseeding.

Article pages keep their existing slugs, SEO fields and Markdown content. Contents links are generated from Markdown level-2/3 headings, with stable unique anchors; related reading favors shared topics. The reading-position line enhances the page without hiding content when scripts are unavailable.

Existing uploaded cover URLs are preserved. Missing, failed, and exact shipped `/images/nimantha-hero.png` placeholder covers use native geometric editorial artwork, chosen by topic; no portfolio screenshots or article claims are fabricated. Replace the cover in Blog Posts whenever genuine editorial imagery is available. Reduced motion disables the featured connection trace.

## Feedback

The existing Testimonials editor controls the Home feedback section. Add genuine quotes with the customer's name and role/company. New entries are private/inactive until **Publicly visible** is enabled. Empty feedback collections render no public section.

Feedback appears on Home after the brands and before the contact invitation. The six-second rail preserves full quotes, saved order and initials-only attribution. It pauses while hovered/focused, out of view, in a hidden tab or under reduced motion. Focused cards explicitly align with the counter; manual controls remain available without a playback button or scrollbar.

## Verification

- `npm run lint`
- `npm run typecheck` (build first after moving routes to refresh Next's generated types)
- `npm test` — media validation, authorization, project normalization, and PostgreSQL migration/RLS tests using PGlite.
- `npx playwright install chromium`, then `npm run test:e2e` — starts an isolated local backend and Next dev server; exercises public browsing, the image viewer, mobile menu, and viewport layouts. Screenshots go to `.impeccable/review/`.
- `npm run test:standalone` — builds an isolated production bundle against the synthetic backend and verifies nonce CSP, headers, login hydration, public routes, assets, sitemap and health.
- `npm run build` — production compilation against the configured Supabase and environment validation.
- `npm audit --audit-level=moderate` — the release security gate.

Browser fixtures are explicitly synthetic and exist only under `tests/`; they are not application fallbacks. Local browser tests fulfill optimized image requests using fixture bytes, so they do not establish real Supabase/Next image delivery or upload integrity.

Before release against real Supabase, upload both a detailed PNG and a JPEG/WebP, including a file above 6 MB. Interrupt/resume an upload, save/reload, reorder/replace/remove, and test anonymous/non-admin access. Download each original and compare SHA-256 to the local source (`shasum -a 256`). Inspect quality-90/95 derivatives on a high-density screen, original zoom, transparency, and screenshot text. The browser suite also checks the real Next.js image optimizer with a local transparent source (quality allowlist, dimensions, no upscaling, and unchanged original bytes). Live service testing requires configured credentials and was not performed during offline implementation.

## Safe admin writes and rendering

Blog create/update and collection reordering call transaction functions from `202611240002_admin_integrity.sql`. Missing migration errors keep edits and identify the file to apply. Failed saves roll back article text, publication, categories and feature selection together. Existing HTTP endpoints and successful response shapes remain; malformed requests use 400, uniqueness conflicts use 409, expired sessions use 401, non-admin users use 403 and service outages use 503. API errors avoid raw database details. About and other saves share cache invalidation.

Publication inputs are converted from the editor's local time to ISO with an offset/UTC before submission. API timestamps without a timezone are rejected. Social profiles need complete HTTP/HTTPS URLs without a leading `#`; valid mailto destinations are supported. Hero links also support local routes and section anchors. Contact email is validated.

Article Markdown is retained unchanged in the database and sanitized on every render. Scripts, handlers, unsafe URL schemes, embedded forms/frames/SVG and inline styles are removed while headings, contents anchors, code, lists, tables and ordinary images remain. Admin pages use per-request script/style nonces with verified Supabase cookie refresh; API authorization remains independent of the proxy. Public CSP retains cache compatibility (its script policy allows Next's inline bootstrap), and blocks inline event handlers, framing, unsafe base URLs and object embeds. It is not a strict nonce CSP for public pages. All responses receive nosniff, DENY framing and a restrictive referrer policy.

## Image delivery

Home's hero, both About portraits, and the navigation logo use prebuilt responsive WebP variants served directly from `public/images/optimized/`. Content-hashed filenames receive immutable one-year caching and avoid cold Next.js transformations on shared hosting. Hero/About opening images preload responsively; the Home About teaser stays lazy. Source PNG files are preserved byte for byte.

After replacing one of those source files, run `npm run images:prepare` and commit the generated variants plus `lib/local-image-assets.json`. The script uses Sharp, preserves alpha and aspect ratio, never upscales, and produces quality-90 hero/logo and quality-95 About variants. Existing variants may remain for old browser caches.

The standalone Next.js build uses quality-90/95 previews. On Cloudflare, vinext would rewrite public Supabase project URLs to a disabled image transformation endpoint. Cards, galleries and thumbnails therefore share the same original URL. Lazy loading defers offscreen images, but even a small preview can transfer the full upload. The Images binding handles local optimizer requests only. Check transfer sizes and LCP after deployment.

## Cloudflare Worker releases

The delivery target is the existing **nimantha-portfolio** Worker. GitHub Actions is the sole release driver. Leave the Git integration in Workers Builds disconnected. The Worker uses the existing dashboard custom domain, www redirect rule, TLS settings and workers.dev switch. Keep the current compatibility date, Node compatibility, asset routing, Images and KV configuration together in `cloudflare.config.ts`. No Wrangler configuration is needed.

### Local verification

Use Node 22 (22.22.3 in CI), the committed lockfile and a gitignored `.env` in this worktree. Next development can use `.env.local`. Keep these two files consistent when both exist. Use the three names in `.env.example`, the public project origin without a trailing slash and a public Supabase anon key. For a production preview set `NEXT_PUBLIC_SITE_URL=https://nimantha.online` in the ignored build file. Keep local dev origins in the local development configuration. The release validator checks the public key type and the legacy JWT's project and role before production compilation. The public values are included in browser bundles and Worker text bindings. Treat all build outputs as private. Never use a service-role key, database password, private signing key or Cloudflare API token in these files.

```sh
npm ci
npm audit --audit-level=moderate
npm run lint
npm run typecheck
npm test
./node_modules/.bin/playwright install chromium
npm run test:e2e
npm run test:standalone
export PORTFOLIO_DEPLOY_TARGET=cloudflare
export PORTFOLIO_RELEASE=production
export PORTFOLIO_REVISION="$(git rev-parse HEAD)"
node --env-file=.env --run build:vinext
node --env-file=.env --run check:vinext >/dev/null
node --env-file=.env --run start:vinext -- --port 4182 --strictPort
```

In another shell export the same revision, then run `node --env-file=.env --run smoke:vinext`. Use `npm run dev:vinext` for hot reload. A dirty local build carries HEAD for comparison only. Workers run locally with simulated KV and Images. The preview checks read public Supabase data. The production job rebuilds a clean checkout and sets the SHA from GitHub. A dry run validates the Worker package without authenticating or checking the live account. Never publish the synthetic PR build.

### Integration and approvals

1. Disable the previous hosting workflow in Actions before merging. Its old push trigger is still present on the current default branch. Disable any external builds for the same Worker. Preserve the old server and its rollback access. The prior workflow remains in Git history. Retire hosting credentials separately after the fallback window.
2. Protect main with PR reviews, the validate check, and restricted pushes. Require review of changes to workflows, build tools and deployment scripts. Recheck `git fetch origin main`, `git rev-list --left-right --count HEAD...origin/main` and `git diff --stat HEAD origin/main`. If the base has substantive changes, reconcile them on the migration branch and repeat validation before review. Use a PR targeting main. The environment lock remains off during initial checks.
3. Create the GitHub **production** environment under Settings → Environments. Allow the main branch only, require a reviewer and prevent self-approval/bypass. If those protections are unavailable, keep the release lock closed until equivalent approval is enforced. Store production inputs at environment scope only. Use the existing account, namespace and Worker. Inspect the active version's bindings before enabling deployment.
4. Under Settings → Secrets and variables → Actions, create the **repository variable** `CLOUDFLARE_DEPLOY_ENABLED` with value `false`. Job conditions run before the environment opens. Configure these entries in **production**:

| Kind | Name | Source and purpose |
| --- | --- | --- |
| Variable | `NEXT_PUBLIC_SUPABASE_URL` | Existing hosted project origin, used by client, Worker, CSP and smoke checks |
| Secret | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Existing browser-safe public key, masked in the runner. It is public when served. |
| Variable | `CLOUDFLARE_KV_NAMESPACE_ID` | 32 lowercase hex characters from the active Worker's VINEXT_KV_CACHE binding. Use the namespace ID, never its display name. |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | Existing 32-character account ID, supplied only during release |
| Secret | `CLOUDFLARE_API_TOKEN` | Restricted account token supplied only during release |

In the Cloudflare dashboard use My Profile → API Tokens → Create Token → Custom token. Select only the hosting account and Account → Workers Scripts → Edit (includes the read checks). Set an expiry and rotate before it expires. The script uses Workers reads, a version upload with static assets and a percentage deployment. No DNS edits, zone routes edits or KV creation are part of this process. If the account requests additional permissions, inspect the specific denied operation before expanding scope. Never use the global API key. Keep Cloudflare credentials out of repository-level secrets. The workflow fixes the canonical site origin and sets `PORTFOLIO_REVISION` to the exact SHA. The three NEXT_PUBLIC values must match at compile time and runtime.

### First controlled release

The workflow validates PRs into main, pushes to the migration branch and main, and manual runs. It uses a synthetic Supabase backend, a dummy KV identifier, a local Worker and an unauthenticated dry run. It consumes no production credentials. CI uses the lockfile's local cf executable and the same prebuilt output used by the vinext adapter.

1. Review successful PR and main checks. Confirm the checklist above, one active Worker version at 100%, the existing custom domain and KV namespace, and record the previous version ID, traffic and bindings. Check that production public variables match. Additional dashboard bindings and secrets need explicit review and migration before activation. Confirm the schema prerequisites with the database owner. The historic schema preflight includes RPC POSTs and is excluded from this read-only pipeline.
2. Change the repository variable to `true`. Under Actions → Cloudflare portfolio → Run workflow choose **main** and tick **deploy**. Confirm the SHA and approve the production environment. For CLI dispatch use `gh workflow run deploy-cloudflare.yml --ref main -f deploy=true`. This is also the manual deployment procedure. Return the switch to `false` after the controlled run. Every production release requires explicit dispatch. A push or a re-run of validation alone cannot promote.
3. The production job serializes releases, rebuilds the approved SHA, dry runs, tests the local Worker and checks main for superseding changes. Before upload it checks the build, account, domain mapping, existing version and KV ID. It uses `cf workers versions create --prebuilt`, verifies the new version's tag and bindings, checks for concurrent changes and uses `cf workers deployments create` for that exact version. These commands separate code from triggers. Avoid direct `cf deploy` or the generic vinext deploy command, which can reconcile triggers or provision resources. Avoid overriding current dashboard settings mid-release.
4. Confirm [all three live health checkpoints](#release-health-checks) report the expected Git SHA and healthy database sentinel. Review the Chromium checks on all public sections, sitemap, robots, published work and article, project originals, responsive WebPs, anonymous admin protection, CSP, HTTPS and www redirect. The release gate expects at least nine covers and 42 unique screenshots. Update those minima with any intentional content reduction. With the same public settings and the **deployed** SHA use `node --env-file=.env --run smoke:vinext -- --live` to repeat read-only checks. Review Workers & Pages → nimantha-portfolio → Deployments and Observability → Logs. Filter by time and version. Keep cookies, authorization headers, request bodies and raw environment data out of logs.
5. For an application regression lock deployments, inspect active traffic and manually redeploy the recorded healthy version from Deployments. Confirm its previous SHA and repeat checks. A pre-migration Worker lacking the SHA binding will return 503 from health, so also record a baseline of the old public routes before the first deployment. Worker rollback does not rewind KV data, external systems or database changes. Keep the existing namespace, and review cache/schema compatibility. DNS rollback is a separate owner-approved operation requiring the previously recorded DNS, redirect, TLS and hosting settings. Keep the domain and hosting intact for application rollbacks.

### Release health checks

The live smoke script checks `/api/health` immediately after promotion, after redirect checks and again after Chromium closes. Each checkpoint requires a fresh HTTP 200, `status: ok`, the full expected 40-character Git SHA and a `no-store` cache directive. Local smoke probes remain single-attempt. Each Worker request makes one uncached database sentinel read with a five-second upstream timeout.

| Live checkpoint | Attempts including the first | Waits between attempts | Request and wait budget |
| --- | ---: | --- | ---: |
| Readiness | 12 | 5 seconds | 175 seconds |
| Before browsing | 4 | 2, 4, 8 seconds | 54 seconds |
| After browsing | 4 | 2, 4, 8 seconds | 54 seconds |

Each request has a 10-second timeout. A different valid SHA can indicate propagation or a competing release. It must converge to the expected SHA. Timeouts, transient network errors and HTTP 408, 429, 500, 502–504 and 520–524 can retry within the limits above. Redirects, denied access, malformed responses, invalid SHA formats and missing cache protection fail immediately. The limits apply separately to each checkpoint. Retries only repeat the health GET.

Actions records phase, attempt, HTTP status, latency, next delay and abbreviated revision identifiers. The comparison uses all 40 characters. For repeated 503s, correlate time and Worker version with `Health check unavailable` in Worker logs. Check the reported stage for configuration, release identity, upstream access, throttling, request timeout, response format or sentinel failure. A 503 alone cannot distinguish these causes. The public response stays generic.

Failed verification exits nonzero even when promotion succeeded. Inspect the active version before deciding whether to repeat the read-only live smoke command above. Keep the deployment switch disabled during diagnosis. A later successful check documents recovery and leaves the original Actions conclusion intact. Retrying a probe never repeats the browser suite, uploads code, switches traffic or rolls back.

References: [cf in CI](https://developers.cloudflare.com/cf/ci/), [cf projects](https://developers.cloudflare.com/cf/projects/), [environment](https://developers.cloudflare.com/cf/environment-variables/), [custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), [Worker versions](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/), [rollback constraints](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/).

### Legacy hosting archive

These commands describe the former cPanel deployment for recovery reference only. The workflow was retired on the migration branch. The hosting account is managed separately.

<details>
<summary>Historical setup and troubleshooting</summary>

Keep these repository secrets: `CPANEL_HOST`, `CPANEL_PORT`, `CPANEL_USERNAME`, `CPANEL_APP_PATH`, `CPANEL_SSH_KEY`, optional `CPANEL_SSH_PASSPHRASE`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_SITE_URL`. The site URL must be the public HTTPS origin. Use the new Supabase project's public anon key, never a service-role credential. Apply database migrations before merging; the workflow checks prerequisites but never changes database schema or content.

The hosting application must use **Node 22.12 or newer within Node 22**, Production mode, and the existing application root. If the previous app used Node 20, select Node 22 once in cPanel. If you already changed the startup file to `server.cjs` during an earlier setup attempt, change it back to `server.js`. If you have made neither change, no release folders or JSON pointers need to be created manually.

`CPANEL_KNOWN_HOSTS` is optional: when supplied, the workflow uses that pinned host entry; otherwise it discovers the host key with `ssh-keyscan`, matching the old workflow. Discovery encrypts the connection but does not independently authenticate the server; pinning a verified key is stronger. Host checking remains enabled for SCP transfers.

The standalone bundle includes public build settings in a generated `server.js` wrapper, which loads `portfolio-runtime/server.js`. This keeps runtime Supabase/site configuration aligned with the build even if cPanel still contains old public values. Existing server `.env` files are preserved and never uploaded; secret credentials are not injected. `PORTFOLIO_REVISION` identifies the uploaded commit. Do not publish the application root as a static document root.

CloudLinux reserves the application-root `node_modules` path for its virtual-environment symlink. The bundle places the complete Next.js server, dependencies, `.next`, and `public` inside **portfolio-runtime/**; it never uploads root `node_modules`. A packaging guard rejects bundles containing that root path before any hosting transfer. Keep startup `server.js` at the application root.

If an earlier deployment left a real `node_modules` directory in the application root, make a hosting backup and **rename that physical directory** to an unused backup name in File Manager (do not delete it or rename an existing Selector symlink). Then save Node 22 in Setup Node.js App and confirm the activation command uses `/22/`. Deploy this corrected bundle and restart. Old root files can remain for recovery; the new wrapper loads the nested runtime. No cPanel NPM Install is needed for the bundled runtime. Future deployments preserve the managed root symlink.

The workflow uploads the complete bundle before replacing its startup entry, then uploads `tmp/restart.txt`. It verifies the expected revision and public pages/assets through `/api/health` and smoke checks. Release artifacts are retained for 14 days. Uploads happen **in place**, like the original deployment: a failed upload can leave mixed files, and there is no automatic rollback. Keep a hosting backup and the previous successful artifact; restore that artifact to the same root and restart if recovery is needed. Neither a failed health check nor a missing asset is reported as a successful deployment.

The optional versioned-release helpers remain in `scripts/deploy/release.mjs` and `launcher.cjs` for reference and regression coverage, but the active workflow uses `direct.mjs`. Their staging modes and setup variable are not part of normal deployment.


</details>

### Release verification status — 24 November 2026

The repair pass passed 94 unit/integration tests, 26 development browser regressions, TypeScript, ESLint, dependency audit (zero reported vulnerabilities), and an isolated production build against the configured public Supabase content. A production standalone server also passed the release smoke test. Desktop and mobile fixture screenshots were reviewed; fixtures do not certify authenticated live integration.

The read-only live database preflight did **not** pass: the required admin transaction functions or their anonymous-access grants could not be verified. Apply `supabase/migrations/202611240002_admin_integrity.sql`, then rerun `node --env-file=.env scripts/deploy/preflight.mjs` (or use the corresponding production environment). Do not reseed. Resolve this prerequisite and confirm the Node runtime before deploying. Authenticated live admin saves, large resumable uploads/original-byte verification, and a real Namecheap rollback rehearsal remain release checks; no live migration, deployment, or hosting change was performed in this repair pass.
