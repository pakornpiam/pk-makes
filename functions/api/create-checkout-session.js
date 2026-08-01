import { error, json, readJson, siteOrigin } from "../_lib/http.js";
import { currentUser } from "../_lib/session.js";
import { stripeRequest } from "../_lib/stripe.js";

export async function onRequestPost({ request, env }) {
  const user = await currentUser(env, request);
  if (!user) return error("Sign in first.", 401);

  const body = await readJson(request);
  const plan = body?.plan;
  if (plan !== "subscription" && plan !== "lifetime") {
    return error("Choose a valid plan.");
  }

  const priceId =
    plan === "subscription" ? env.STRIPE_PRICE_SUBSCRIPTION : env.STRIPE_PRICE_LIFETIME;
  if (!priceId) return error("This plan is not available yet.", 503);

  const origin = siteOrigin(request, env);

  try {
    let customerId = user.stripe_customer_id;
    if (!customerId) {
      const customer = await stripeRequest(env, "/customers", {
        email: user.email,
        metadata: { user_id: user.id },
      });
      customerId = customer.id;
      await env.DB.prepare(`UPDATE users SET stripe_customer_id = ? WHERE id = ?`)
        .bind(customerId, user.id)
        .run();
    }

    const session = await stripeRequest(env, "/checkout/sessions", {
      mode: plan === "subscription" ? "subscription" : "payment",
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${origin}/account.html?checkout=success`,
      cancel_url: `${origin}/account.html?checkout=cancelled`,
      client_reference_id: user.id,
      metadata: { user_id: user.id, plan },
    });

    return json({ url: session.url });
  } catch (err) {
    console.error("[checkout]", err.message);
    return error("Could not start checkout. Try again.", 502);
  }
}
