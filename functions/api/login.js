import { verifyPassword } from "../_lib/crypto.js";
import { error, json, normalizeEmail, readJson } from "../_lib/http.js";
import { createSession } from "../_lib/session.js";

// Any invalid-credential path must cost roughly the same as a real check,
// otherwise response time leaks whether an account exists.
const DUMMY_HASH =
  "pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  if (!body) return error("Invalid request body.");

  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";

  const user = await env.DB.prepare(
    `SELECT id, password_hash, email_verified FROM users WHERE email = ?`
  )
    .bind(email)
    .first();

  const ok = await verifyPassword(password, user?.password_hash || DUMMY_HASH);
  if (!user || !ok) return error("Email or password is incorrect.", 401);

  if (!user.email_verified) {
    return error("Verify your email address before signing in.", 403);
  }

  const { cookie } = await createSession(env, request, user.id);
  return json({ ok: true }, 200, { "Set-Cookie": cookie });
}
