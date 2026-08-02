// Kill switch for the membership feature.
//
// The accounts backend is built and deployed but intentionally switched off.
// To turn it back on, set ACCOUNTS_ENABLED=1 on the Pages project:
//   npx wrangler pages secret put ACCOUNTS_ENABLED --project-name=pk-makes
// and restore the "Account" link in the header nav of index.html (its
// `nav.account` translation key is deliberately kept in app.js for that).
//
// Runs for every request to the project, so the account page and its API are
// both hidden — not just unlinked.

const GATED = [/^\/account(\.html)?$/, /^\/api\//];

// The design-system card sources live in the repo so they're versioned and
// reviewable, but the repo root is deployed as-is — without this they'd be
// public and crawlable on the marketing site. Blocked unconditionally, and
// deliberately checked BEFORE the accounts kill switch: folding it into GATED
// would expose it the moment ACCOUNTS_ENABLED is set.
const NEVER_PUBLIC = [/^\/design-system(\/|$)/];

const notFound = () =>
  new Response("Not found", {
    status: 404,
    headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
  });

export async function onRequest({ request, env, next }) {
  const { pathname } = new URL(request.url);

  if (NEVER_PUBLIC.some((re) => re.test(pathname))) return notFound();

  if (env.ACCOUNTS_ENABLED === "1") return next();

  if (GATED.some((re) => re.test(pathname))) return notFound();

  return next();
}
