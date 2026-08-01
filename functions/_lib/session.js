import { randomToken } from "./crypto.js";

const COOKIE_NAME = "pk_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const SHARED_DOMAIN = "pkroaming.com";

// Domain is only set on the real site — localhost/*.pages.dev must stay
// host-only or the browser silently drops the cookie.
function cookieAttrs(request) {
  const url = new URL(request.url);
  const secure = url.protocol === "https:";
  const shared =
    url.hostname === SHARED_DOMAIN || url.hostname.endsWith(`.${SHARED_DOMAIN}`);

  let attrs = `Path=/; HttpOnly; SameSite=Lax`;
  if (secure) attrs += "; Secure";
  if (shared) attrs += `; Domain=.${SHARED_DOMAIN}`;
  return attrs;
}

export function readSessionId(request) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE_NAME) return rest.join("=");
  }
  return null;
}

export async function createSession(env, request, userId) {
  const id = randomToken(32);
  await env.SESSIONS.put(
    id,
    JSON.stringify({ userId, createdAt: Date.now() }),
    { expirationTtl: SESSION_TTL_SECONDS }
  );
  const cookie = `${COOKIE_NAME}=${id}; ${cookieAttrs(request)}; Max-Age=${SESSION_TTL_SECONDS}`;
  return { id, cookie };
}

export async function destroySession(env, request) {
  const id = readSessionId(request);
  if (id) await env.SESSIONS.delete(id);
  return `${COOKIE_NAME}=; ${cookieAttrs(request)}; Max-Age=0`;
}

export async function currentUser(env, request) {
  const id = readSessionId(request);
  if (!id) return null;

  const raw = await env.SESSIONS.get(id);
  if (!raw) return null;

  let session;
  try {
    session = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!session?.userId) return null;

  return env.DB.prepare(
    `SELECT u.id, u.email, m.plan, m.status, m.current_period_end
       FROM users u
       LEFT JOIN membership m ON m.user_id = u.id
      WHERE u.id = ?`
  )
    .bind(session.userId)
    .first();
}

// A user is entitled to paid features while active, and — for subscriptions
// that failed a renewal payment — until the period they already paid for ends.
export function isMember(row) {
  if (!row) return false;
  if (row.plan === "lifetime" && row.status === "active") return true;
  if (row.plan === "subscription") {
    if (row.status === "active") return true;
    if (row.status === "past_due" && row.current_period_end) {
      return row.current_period_end * 1000 > Date.now();
    }
  }
  return false;
}
