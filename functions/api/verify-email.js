import { error, json, readJson } from "../_lib/http.js";
import { createSession } from "../_lib/session.js";

export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  const token = typeof body?.token === "string" ? body.token : "";
  if (!token) return error("Missing verification token.");

  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    `SELECT user_id, expires_at FROM verification_tokens
      WHERE token = ? AND purpose = 'email_verify'`
  )
    .bind(token)
    .first();

  if (!row || row.expires_at < now) {
    return error("This verification link is invalid or has expired.", 400);
  }

  await env.DB.batch([
    env.DB.prepare(`UPDATE users SET email_verified = 1 WHERE id = ?`).bind(
      row.user_id
    ),
    env.DB.prepare(`DELETE FROM verification_tokens WHERE token = ?`).bind(token),
  ]);

  // Verifying proves control of the inbox, so log them straight in.
  const { cookie } = await createSession(env, request, row.user_id);
  return json({ ok: true }, 200, { "Set-Cookie": cookie });
}
