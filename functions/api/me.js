import { json } from "../_lib/http.js";
import { currentUser, isMember } from "../_lib/session.js";

// The tool apps live on sibling subdomains, so they read this cross-origin
// with credentials — which requires echoing an exact origin, never "*".
function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return {};

  let host;
  try {
    host = new URL(origin).hostname;
  } catch {
    return {};
  }

  const allowed =
    host === "pkroaming.com" || host.endsWith(".pkroaming.com") || host === "localhost";
  if (!allowed) return {};

  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    Vary: "Origin",
  };
}

export function onRequestOptions({ request }) {
  return new Response(null, {
    status: 204,
    headers: {
      ...corsHeaders(request),
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

export async function onRequestGet({ request, env }) {
  const cors = { ...corsHeaders(request), "Cache-Control": "no-store" };
  const user = await currentUser(env, request);

  if (!user) return json({ authenticated: false, member: false }, 200, cors);

  return json(
    {
      authenticated: true,
      email: user.email,
      plan: user.plan || "free",
      status: user.status || "inactive",
      currentPeriodEnd: user.current_period_end || null,
      member: isMember(user),
    },
    200,
    cors
  );
}
