import { hashPassword, randomToken } from "../_lib/crypto.js";
import { sendVerificationEmail } from "../_lib/email.js";
import {
  error,
  isValidEmail,
  json,
  normalizeEmail,
  passwordProblem,
  readJson,
  siteOrigin,
} from "../_lib/http.js";

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24;

export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  if (!body) return error("Invalid request body.");

  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) return error("Enter a valid email address.");

  const problem = passwordProblem(body.password);
  if (problem) return error(problem);

  const existing = await env.DB.prepare(
    `SELECT id, email_verified FROM users WHERE email = ?`
  )
    .bind(email)
    .first();

  // Never reveal whether an address is already registered.
  if (existing) {
    if (!existing.email_verified) {
      await issueVerification(env, request, existing.id, email);
    }
    return json({ ok: true });
  }

  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  const passwordHash = await hashPassword(body.password);

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO users (id, email, password_hash, email_verified, created_at)
       VALUES (?, ?, ?, 0, ?)`
    ).bind(id, email, passwordHash, now),
    env.DB.prepare(
      `INSERT INTO membership (user_id, plan, status, updated_at)
       VALUES (?, 'free', 'inactive', ?)`
    ).bind(id, now),
  ]);

  await issueVerification(env, request, id, email);
  return json({ ok: true });
}

async function issueVerification(env, request, userId, email) {
  const token = randomToken(32);
  const expiresAt = Math.floor((Date.now() + TOKEN_TTL_MS) / 1000);

  await env.DB.batch([
    env.DB.prepare(
      `DELETE FROM verification_tokens WHERE user_id = ? AND purpose = 'email_verify'`
    ).bind(userId),
    env.DB.prepare(
      `INSERT INTO verification_tokens (token, user_id, purpose, expires_at)
       VALUES (?, ?, 'email_verify', ?)`
    ).bind(token, userId, expiresAt),
  ]);

  const url = `${siteOrigin(request, env)}/account.html?verify=${token}`;
  await sendVerificationEmail(env, { to: email, url });
}
