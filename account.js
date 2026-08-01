// PK Makes — account page (signup / login / membership)

const views = {
  viewLoading: document.getElementById("viewLoading"),
  viewLogin: document.getElementById("viewLogin"),
  viewSignup: document.getElementById("viewSignup"),
  viewForgot: document.getElementById("viewForgot"),
  viewReset: document.getElementById("viewReset"),
  viewAccount: document.getElementById("viewAccount"),
};

const messageBox = document.getElementById("accountMessage");
const params = new URLSearchParams(location.search);

function showView(name) {
  Object.entries(views).forEach(([key, el]) => {
    el.hidden = key !== name;
  });
}

function showMessage(text, kind = "info") {
  messageBox.textContent = text;
  messageBox.className = `account-message is-${kind}`;
  messageBox.hidden = !text;
}

function clearMessage() {
  messageBox.hidden = true;
  messageBox.textContent = "";
}

// `translations` is a top-level const in app.js — a global binding, but not a
// property of window, so it has to be read as a bare identifier.
function t(key, fallback) {
  if (typeof translations === "undefined") return fallback;
  const lang = localStorage.getItem("pk-lang") === "th" ? "th" : "en";
  return translations[lang]?.[key] || fallback;
}

async function api(path, options = {}) {
  const res = await fetch(`/api/${path}`, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    /* empty body is fine */
  }
  if (!res.ok) throw new Error(data.error || t("account.genericError", "Something went wrong."));
  return data;
}

function busy(form, isBusy) {
  const button = form.querySelector("button[type=submit]");
  if (button) button.disabled = isBusy;
}

// ---------- membership rendering ----------

function renderAccount(me) {
  document.getElementById("accountEmail").textContent = me.email;

  const badge = document.getElementById("membershipBadge");
  const detail = document.getElementById("membershipDetail");
  const upgradeBlock = document.getElementById("upgradeBlock");

  if (me.member) {
    badge.textContent = t("account.statusMember", "Member");
    badge.className = "badge badge-live";
    upgradeBlock.hidden = true;

    if (me.plan === "lifetime") {
      detail.textContent = t("account.lifetimeDetail", "Lifetime access to every tool.");
    } else if (me.status === "past_due" && me.currentPeriodEnd) {
      const until = new Date(me.currentPeriodEnd * 1000).toLocaleDateString();
      detail.textContent = `${t("account.pastDueDetail", "Payment failed — access continues until")} ${until}`;
    } else {
      detail.textContent = t("account.subscriptionDetail", "Your membership is active.");
    }
  } else {
    badge.textContent = t("account.statusFree", "Free");
    badge.className = "badge badge-soon";
    detail.textContent = t("account.freeDetail", "You're on the free plan.");
    upgradeBlock.hidden = false;
  }

  showView("viewAccount");
}

async function refresh() {
  try {
    const me = await api("me");
    if (me.authenticated) renderAccount(me);
    else showView("viewLogin");
  } catch {
    showView("viewLogin");
  }
}

// ---------- forms ----------

document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearMessage();
  const form = e.target;
  busy(form, true);
  try {
    await api("login", {
      method: "POST",
      body: JSON.stringify({
        email: form.email.value,
        password: form.password.value,
      }),
    });
    form.reset();
    await refresh();
  } catch (err) {
    showMessage(err.message, "error");
  } finally {
    busy(form, false);
  }
});

document.getElementById("signupForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearMessage();
  const form = e.target;
  busy(form, true);
  try {
    await api("signup", {
      method: "POST",
      body: JSON.stringify({
        email: form.email.value,
        password: form.password.value,
      }),
    });
    form.reset();
    showView("viewLogin");
    showMessage(
      t("account.checkInbox", "Check your inbox for a verification link."),
      "success"
    );
  } catch (err) {
    showMessage(err.message, "error");
  } finally {
    busy(form, false);
  }
});

document.getElementById("forgotForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearMessage();
  const form = e.target;
  busy(form, true);
  try {
    await api("request-password-reset", {
      method: "POST",
      body: JSON.stringify({ email: form.email.value }),
    });
    form.reset();
    showView("viewLogin");
    showMessage(
      t("account.resetSent", "If that email has an account, a reset link is on its way."),
      "success"
    );
  } catch (err) {
    showMessage(err.message, "error");
  } finally {
    busy(form, false);
  }
});

document.getElementById("resetForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearMessage();
  const form = e.target;
  busy(form, true);
  try {
    await api("reset-password", {
      method: "POST",
      body: JSON.stringify({
        token: params.get("reset"),
        password: form.password.value,
      }),
    });
    form.reset();
    history.replaceState(null, "", location.pathname);
    showMessage(t("account.passwordSaved", "Password updated."), "success");
    await refresh();
  } catch (err) {
    showMessage(err.message, "error");
  } finally {
    busy(form, false);
  }
});

document.getElementById("logoutButton").addEventListener("click", async () => {
  clearMessage();
  try {
    await api("logout", { method: "POST" });
  } finally {
    showView("viewLogin");
  }
});

document.querySelectorAll("[data-show]").forEach((button) => {
  button.addEventListener("click", () => {
    clearMessage();
    showView(button.dataset.show);
  });
});

document.querySelectorAll(".plan-card").forEach((card) => {
  card.addEventListener("click", async () => {
    clearMessage();
    card.disabled = true;
    try {
      const { url } = await api("create-checkout-session", {
        method: "POST",
        body: JSON.stringify({ plan: card.dataset.plan }),
      });
      location.href = url;
    } catch (err) {
      showMessage(err.message, "error");
      card.disabled = false;
    }
  });
});

// ---------- entry point ----------

(async function start() {
  const verifyToken = params.get("verify");
  const resetToken = params.get("reset");
  const checkout = params.get("checkout");

  if (resetToken) {
    showView("viewReset");
    return;
  }

  if (verifyToken) {
    try {
      await api("verify-email", {
        method: "POST",
        body: JSON.stringify({ token: verifyToken }),
      });
      history.replaceState(null, "", location.pathname);
      showMessage(t("account.verified", "Email verified — you're signed in."), "success");
    } catch (err) {
      showMessage(err.message, "error");
    }
  }

  if (checkout === "success") {
    showMessage(
      t("account.checkoutSuccess", "Payment received — your membership is being activated."),
      "success"
    );
    history.replaceState(null, "", location.pathname);
  } else if (checkout === "cancelled") {
    showMessage(t("account.checkoutCancelled", "Checkout cancelled."), "info");
    history.replaceState(null, "", location.pathname);
  }

  await refresh();
})();
