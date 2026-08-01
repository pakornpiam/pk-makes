import { verifyStripeSignature } from "../_lib/stripe.js";

export async function onRequestPost({ request, env }) {
  const payload = await request.text();
  const valid = await verifyStripeSignature(
    env,
    payload,
    request.headers.get("Stripe-Signature")
  );
  if (!valid) return new Response("Invalid signature", { status: 400 });

  let event;
  try {
    event = JSON.parse(payload);
  } catch {
    return new Response("Invalid payload", { status: 400 });
  }

  const object = event.data?.object;

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const userId = object.client_reference_id || object.metadata?.user_id;
        if (!userId) break;

        if (object.mode === "payment") {
          await setMembership(env, userId, {
            plan: "lifetime",
            status: "active",
            subscriptionId: null,
            periodEnd: null,
          });
        } else if (object.mode === "subscription") {
          await setMembership(env, userId, {
            plan: "subscription",
            status: "active",
            subscriptionId: object.subscription || null,
            periodEnd: null,
          });
        }
        break;
      }

      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const userId = await userIdForCustomer(env, object.customer);
        if (!userId) break;

        // A lifetime purchase outranks any subscription lifecycle event.
        const current = await env.DB.prepare(
          `SELECT plan FROM membership WHERE user_id = ?`
        )
          .bind(userId)
          .first();
        if (current?.plan === "lifetime") break;

        const active = object.status === "active" || object.status === "trialing";
        await setMembership(env, userId, {
          plan: "subscription",
          status: active
            ? "active"
            : object.status === "past_due"
              ? "past_due"
              : "canceled",
          subscriptionId: object.id,
          periodEnd: object.current_period_end || null,
        });
        break;
      }

      case "invoice.payment_failed": {
        const userId = await userIdForCustomer(env, object.customer);
        if (!userId) break;

        const current = await env.DB.prepare(
          `SELECT plan FROM membership WHERE user_id = ?`
        )
          .bind(userId)
          .first();
        if (current?.plan !== "subscription") break;

        await env.DB.prepare(
          `UPDATE membership SET status = 'past_due', updated_at = ? WHERE user_id = ?`
        )
          .bind(Math.floor(Date.now() / 1000), userId)
          .run();
        break;
      }
    }
  } catch (err) {
    console.error("[stripe-webhook]", event.type, err.message);
    // 500 tells Stripe to retry, which is what we want for transient failures.
    return new Response("Handler error", { status: 500 });
  }

  return new Response("ok");
}

async function userIdForCustomer(env, customerId) {
  if (!customerId) return null;
  const row = await env.DB.prepare(
    `SELECT id FROM users WHERE stripe_customer_id = ?`
  )
    .bind(customerId)
    .first();
  return row?.id || null;
}

async function setMembership(env, userId, { plan, status, subscriptionId, periodEnd }) {
  await env.DB.prepare(
    `INSERT INTO membership
       (user_id, plan, status, stripe_subscription_id, current_period_end, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       plan = excluded.plan,
       status = excluded.status,
       stripe_subscription_id = excluded.stripe_subscription_id,
       current_period_end = excluded.current_period_end,
       updated_at = excluded.updated_at`
  )
    .bind(
      userId,
      plan,
      status,
      subscriptionId,
      periodEnd,
      Math.floor(Date.now() / 1000)
    )
    .run();
}
