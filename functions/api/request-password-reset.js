import { randomToken } from "../_lib/crypto.js";
import { sendPasswordResetEmail } from "../_lib/email.js";
import { json, normalizeEmail, readJson, siteOrigin } from "../_lib/http.js";

const TOKEN_TTL_MS = 1000 * 60 * 60;

export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  const email = normalizeEmail(body?.email);

  const user = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`)
    .bind(email)
    .first();

  // Always report success so this can't be used to enumerate accounts.
  if (user) {
    const token = randomToken(32);
    const expiresAt = Math.floor((Date.now() + TOKEN_TTL_MS) / 1000);

    await env.DB.batch([
      env.DB.prepare(
        `DELETE FROM verification_tokens WHERE user_id = ? AND purpose = 'password_reset'`
      ).bind(user.id),
      env.DB.prepare(
        `INSERT INTO verification_tokens (token, user_id, purpose, expires_at)
         VALUES (?, ?, 'password_reset', ?)`
      ).bind(token, user.id, expiresAt),
    ]);

    const url = `${siteOrigin(request, env)}/account.html?reset=${token}`;
    await sendPasswordResetEmail(env, { to: email, url });
  }

  return json({ ok: true });
}
