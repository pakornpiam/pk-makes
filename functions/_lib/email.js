const FROM = "PK Makes <noreply@pkroaming.com>";

async function send(env, { to, subject, html, url }) {
  // Opt-in via .dev.vars only, so a production deploy missing its API key
  // fails loudly instead of silently dropping mail.
  if (env.DEV_LOG_EMAILS === "1") {
    console.log(`[dev-email] to=${to} subject=${subject} url=${url}`);
    return;
  }

  if (!env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: env.EMAIL_FROM || FROM, to, subject, html }),
  });

  if (!res.ok) {
    throw new Error(`Resend responded ${res.status}: ${await res.text()}`);
  }
}

function layout(heading, body, buttonLabel, buttonUrl) {
  return `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;background:#0a0e17;color:#eaf0fb;padding:32px">
  <div style="max-width:520px;margin:0 auto;background:#141b2a;border:1px solid #26314a;border-radius:14px;padding:32px">
    <h1 style="margin:0 0 16px;font-size:20px;color:#eaf0fb">${heading}</h1>
    <p style="margin:0 0 24px;color:#9aa7bf;font-size:15px;line-height:1.6">${body}</p>
    <a href="${buttonUrl}" style="display:inline-block;background:#2f80ff;color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px">${buttonLabel}</a>
    <p style="margin:24px 0 0;color:#6f7d97;font-size:13px;line-height:1.6">If the button doesn't work, paste this link into your browser:<br />${buttonUrl}</p>
  </div>
</div>`;
}

export async function sendVerificationEmail(env, { to, url }) {
  await send(env, {
    to,
    url,
    subject: "Verify your PK Makes account",
    html: layout(
      "Confirm your email",
      "Click below to verify your email address and finish setting up your PK Makes account. This link expires in 24 hours.",
      "Verify email",
      url
    ),
  });
}

export async function sendPasswordResetEmail(env, { to, url }) {
  await send(env, {
    to,
    url,
    subject: "Reset your PK Makes password",
    html: layout(
      "Reset your password",
      "Click below to choose a new password. This link expires in 1 hour. If you didn't request this, you can ignore this email.",
      "Reset password",
      url
    ),
  });
}
