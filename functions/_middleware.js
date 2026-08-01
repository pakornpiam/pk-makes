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

export async function onRequest({ request, env, next }) {
  if (env.ACCOUNTS_ENABLED === "1") return next();

  const { pathname } = new URL(request.url);
  if (GATED.some((re) => re.test(pathname))) {
    return new Response("Not found", {
      status: 404,
      headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
    });
  }

  return next();
}
