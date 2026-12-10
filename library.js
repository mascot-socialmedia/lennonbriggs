(function () {
  "use strict";

  var S = window.SITE || {};
  var sb = S.supabase || {};
  if (!sb.url || !sb.publishableKey || !window.supabase) return;

  var client = window.supabase.createClient(sb.url, sb.publishableKey);
  var authMode = "signin";
  var activeSession = null;

  var authSection = document.getElementById("lib-auth-section");
  var portalSection = document.getElementById("lib-portal-section");
  var logoutBtn = document.getElementById("lib-logout-btn");
  var userEmailEl = document.getElementById("lib-user-email");

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function setAuthMode(mode) {
    authMode = mode;
    document.getElementById("tab-signin").className = mode === "signin" ? "btn btn-sm btn-primary" : "btn btn-sm btn-ghost";
    document.getElementById("tab-signup").className = mode === "signup" ? "btn btn-sm btn-primary" : "btn btn-sm btn-ghost";
    document.getElementById("lib-auth-submit").textContent = mode === "signin" ? "Sign In" : "Create Account";
    document.getElementById("lib-auth-msg").textContent = "";
  }

  document.getElementById("tab-signin").addEventListener("click", function () { setAuthMode("signin"); });
  document.getElementById("tab-signup").addEventListener("click", function () { setAuthMode("signup"); });

  async function loadPortal(session) {
    activeSession = session;
    if (!session || !session.user) {
      authSection.hidden = false;
      portalSection.hidden = true;
      logoutBtn.hidden = true;
      userEmailEl.textContent = "";
      return;
    }

    authSection.hidden = true;
    portalSection.hidden = false;
    logoutBtn.hidden = false;
    userEmailEl.textContent = session.user.email || "";

    var [accRes, ordRes] = await Promise.all([
      client
        .from("customer_guide_access")
        .select("id, granted_at, guides(id, slug, title, short_description, category, cover_image_url, preview_pdf_url)")
        .is("revoked_at", null)
        .order("granted_at", { ascending: false }),
      client
        .from("orders")
        .select("order_code, amount_cents, payment_status, created_at, guides(title)")
        .order("created_at", { ascending: false })
    ]);

    renderGuides(accRes.data || []);
    renderOrders(ordRes.data || []);
  }

  function renderGuides(accessRows) {
    var grid = document.getElementById("lib-guides-grid");
    grid.innerHTML = "";
    if (!accessRows.length) {
      var empty = el("p", "small", "You do not have any approved guides yet. Once your purchase is verified, your guides will appear here automatically.");
      grid.appendChild(empty);
      return;
    }

    accessRows.forEach(function (row) {
      var g = row.guides;
      if (!g) return;
      var card = el("article", "card guide-card");
      if (g.cover_image_url) {
        var media = el("div", "guide-card-media");
        var img = document.createElement("img");
        img.src = g.cover_image_url;
        img.alt = g.title;
        media.appendChild(img);
        card.appendChild(media);
      }

      var body = el("div", "guide-card-body");
      body.appendChild(el("span", "guide-cat", g.category));
      body.appendChild(el("h3", null, g.title));
      body.appendChild(el("p", null, g.short_description));

      var actions = el("div", "guide-card-actions");
      var dlBtn = el("button", "btn btn-sm btn-primary", "Download Full PDF");
      dlBtn.type = "button";
      var msg = el("p", "lib-msg", "");

      dlBtn.addEventListener("click", async function () {
        dlBtn.disabled = true;
        dlBtn.textContent = "Preparing Link...";
        msg.textContent = "";
        msg.className = "lib-msg";
        try {
          var res = await fetch(sb.guideDownloadEndpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: sb.publishableKey,
              Authorization: "Bearer " + activeSession.access_token
            },
            body: JSON.stringify({ guide_id: g.id })
          });
          var data = await res.json();
          if (!res.ok || !data.ok || !data.signed_url) {
            throw new Error((data && data.error) || "Download not authorized.");
          }
          window.open(data.signed_url, "_blank", "noopener");
          msg.className = "lib-msg is-ok";
          msg.textContent = "Download link opened (expires in 60s).";
        } catch (err) {
          msg.className = "lib-msg is-error";
          msg.textContent = (err && err.message) || "Unable to download guide.";
        } finally {
          dlBtn.disabled = false;
          dlBtn.textContent = "Download Full PDF";
        }
      });

      actions.appendChild(dlBtn);
      body.appendChild(actions);
      body.appendChild(msg);
      card.appendChild(body);
      grid.appendChild(card);
    });
  }

  function renderOrders(orders) {
    var tbody = document.getElementById("lib-orders-tbody");
    tbody.innerHTML = "";
    if (!orders.length) {
      var trE = document.createElement("tr");
      var tdE = el("td", "small", "No orders found for your account.");
      tdE.colSpan = 5;
      tdE.style.padding = "14px";
      trE.appendChild(tdE);
      tbody.appendChild(trE);
      return;
    }

    orders.forEach(function (o) {
      var tr = document.createElement("tr");
      [
        o.order_code,
        (o.guides && o.guides.title) || "Guide",
        o.amount_cents === 0 ? "Free" : "$" + (Number(o.amount_cents) / 100).toFixed(2),
        o.payment_status.replace(/_/g, " "),
        new Date(o.created_at).toLocaleDateString()
      ].forEach(function (val) {
        var td = el("td", null, val);
        td.style.padding = "12px 14px";
        td.style.borderBottom = "1px solid var(--border)";
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  }

  document.getElementById("lib-auth-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var msgEl = document.getElementById("lib-auth-msg");
    var btn = document.getElementById("lib-auth-submit");
    msgEl.textContent = "";
    msgEl.className = "lib-msg";
    btn.disabled = true;

    var email = document.getElementById("lib-email").value.trim();
    var password = document.getElementById("lib-password").value;

    try {
      if (authMode === "signin") {
        var res = await client.auth.signInWithPassword({ email: email, password: password });
        if (res.error) throw res.error;
        await loadPortal(res.data.session);
      } else {
        var upRes = await client.auth.signUp({ email: email, password: password });
        if (upRes.error) throw upRes.error;
        if (upRes.data.session) {
          await loadPortal(upRes.data.session);
        } else {
          msgEl.className = "lib-msg is-ok";
          msgEl.textContent = "Account created! Check your email to confirm, then sign in.";
        }
      }
    } catch (err) {
      msgEl.className = "lib-msg is-error";
      msgEl.textContent = (err && err.message) || "Authentication failed.";
    } finally {
      btn.disabled = false;
    }
  });

  logoutBtn.addEventListener("click", async function () {
    await client.auth.signOut();
    await loadPortal(null);
  });

  client.auth.getSession().then(function (res) {
    loadPortal(res.data && res.data.session);
  });
})();
