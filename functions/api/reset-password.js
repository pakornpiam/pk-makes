import { hashPassword } from "../_lib/crypto.js";
import { error, json, passwordProblem, readJson } from "../_lib/http.js";
import { createSession } from "../_lib/session.js";

export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  const token = typeof body?.token === "string" ? body.token : "";
  if (!token) return error("Missing reset token.");

  const problem = passwordProblem(body?.password);
  if (problem) return error(problem);

  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    `SELECT user_id, expires_at FROM verification_tokens
      WHERE token = ? AND purpose = 'password_reset'`
  )
    .bind(token)
    .first();

  if (!row || row.expires_at < now) {
    return error("This reset link is invalid or has expired.", 400);
  }

  const passwordHash = await hashPassword(body.password);

  await env.DB.batch([
    // Completing a reset also proves inbox control, so verify at the same time.
    env.DB.prepare(
      `UPDATE users SET password_hash = ?, email_verified = 1 WHERE id = ?`
    ).bind(passwordHash, row.user_id),
    env.DB.prepare(`DELETE FROM verification_tokens WHERE user_id = ?`).bind(
      row.user_id
    ),
  ]);

  const { cookie } = await createSession(env, request, row.user_id);
  return json({ ok: true }, 200, { "Set-Cookie": cookie });
}
