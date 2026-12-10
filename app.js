(function () {
  var S = window.SITE || {};
  var app = document.getElementById("app");
  var header = document.getElementById("site-header");
  var footer = document.getElementById("site-footer");
  var current = null;
  var observers = [];

  var NAV = [
    ["start", "Start a Business"],
    ["cdl", "CDL or Non-CDL"],
    ["compliance", "Compliance"],
    ["dispatch", "Dispatch"],
    ["lease-on", "Lease On"],
    ["programs", "Programs"]
  ];

  var DEFAULT_DESC = "Practical hotshot trucking education, FMCSA compliance guides, dispatch, lease-on opportunities, and mentorship with Lennon Briggs (@lennonhauls).";

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  var icons = {
    tiktok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.6 5.8A4.3 4.3 0 0 1 15.5 3h-3.1v12.4a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.7a5.7 5.7 0 1 0 4.9 5.7V9.1a7.3 7.3 0 0 0 4.3 1.4V7.4a4.3 4.3 0 0 1-3.2-1.6z"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M14 8.5V6.6c0-.8.2-1.3 1.4-1.3H17V2.2c-.3 0-1.3-.2-2.5-.2-2.5 0-4.2 1.5-4.2 4.3v2.2H7.6v3.4h2.7V22H14v-10.1h2.7l.4-3.4H14z"/></svg>'
  };

  function socialLinks() {
    return [
      ["tiktok", "Visit Lennon Briggs on TikTok"],
      ["instagram", "Visit Lennon Briggs on Instagram"],
      ["facebook", "Visit Lennon Briggs on Facebook"]
    ].map(function (item) {
      var k = item[0];
      var ariaLabel = item[1];
      var url = S.social && S.social[k];
      if (!url) return "";
      return '<a class="social" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(ariaLabel) + '">' + icons[k] + "</a>";
    }).join("");
  }

  function parseRoute() {
    var h = decodeURIComponent(location.hash.slice(1));
    var q = "";
    var qi = h.indexOf("?");
    if (qi !== -1) {
      q = h.slice(qi + 1);
      h = h.slice(0, qi);
    }
    var parts = h.split("/");
    var page = parts[0] || "home";
    if (!document.getElementById("p-" + page)) page = "home";
    return { page: page, anchor: parts[1] || "", params: new URLSearchParams(q) };
  }

  function drawHeader(page) {
    header.classList.remove("open");
    header.innerHTML =
      '<div class="wrap nav-row">' +
      '<a class="logo" href="#home">' +
      '<span class="logo-wordmark">' + esc(S.brandName) + "</span>" +
      "</a>" +
      '<button type="button" class="nav-toggle" aria-expanded="false" aria-controls="nav-links">Menu</button>' +
      '<nav id="nav-links" class="nav-links" aria-label="Primary">' +
      NAV.map(function (n) {
        return '<a href="#' + n[0] + '"' + (page === n[0] ? ' aria-current="page"' : "") + ">" + esc(n[1]) + "</a>";
      }).join("") +
      '<a class="nav-cta" href="#contact"' + (page === "contact" ? ' aria-current="page"' : "") + ">Contact</a>" +
      "</nav></div>";

    var toggle = header.querySelector(".nav-toggle");
    toggle.addEventListener("click", function () {
      var open = header.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && header.classList.contains("open")) {
      header.classList.remove("open");
      var toggle = header.querySelector(".nav-toggle");
      if (toggle) {
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    }
  });

  function drawFooter() {
    var hasPhone = Boolean(S.phone && S.phone.trim());
    var phoneMarkup = hasPhone
      ? '<a href="tel:' + esc(S.phone) + '">' + esc(S.phone) + "</a>"
      : "";

    footer.innerHTML =
      '<div class="wrap foot-grid">' +
      '<div><p class="foot-brand">' + esc(S.brandName) + "</p>" +
      "<p>Practical hotshot trucking education, in-house dispatch, and owner-operator lease-on opportunities. Follow " + esc(S.handle) + ".</p>" +
      '<div class="socials">' + socialLinks() + "</div></div>" +
      '<div><p class="foot-h">Guides</p>' +
      '<a href="#start">Start a Business</a>' +
      '<a href="#cdl">CDL or Non-CDL</a>' +
      '<a href="#compliance">Compliance</a></div>' +
      '<div><p class="foot-h">Services</p>' +
      '<a href="#dispatch">Dispatch &amp; ' + esc(S.networkName) + "</a>" +
      '<a href="#lease-on">Lease On</a>' +
      '<a href="#programs">Programs &amp; Pricing</a>' +
      '<a href="library.html">My Guides (Customer Portal)</a>' +
      '<a href="#contact">Contact</a></div>' +
      '<div><p class="foot-h">Direct Contact</p>' +
      phoneMarkup +
      '<a href="mailto:' + esc(S.email) + '">' + esc(S.email) + "</a>" +
      '<a href="#contact">Send an inquiry</a></div>' +
      "</div>" +
      '<div class="wrap disclaimer">' +
      "<p><strong>Educational information only.</strong> Content on this site summarizes Federal Motor Carrier Safety Administration (FMCSA) and U.S. DOT regulations for general educational purposes and is not legal, tax, or insurance advice. " +
      esc(S.brandName) + " is not affiliated with or endorsed by FMCSA or U.S. DOT. Rules and filing fees change and vary by state: verify current requirements with <a href=\"https://www.fmcsa.dot.gov\" target=\"_blank\" rel=\"noopener\">fmcsa.dot.gov</a>, the <a href=\"https://www.ecfr.gov/current/title-49\" target=\"_blank\" rel=\"noopener\">eCFR (49 CFR)</a>, and your state agencies before relying on them. No specific loads, broker approvals, or earnings are guaranteed.</p>" +
      "<p>&copy; " + new Date().getFullYear() + " " + esc(S.brandName) + " (" + esc(S.handle) + "). Content reviewed " + esc(S.lastReviewed) + '. &middot; <a href="#privacy">Privacy Policy</a></p>' +
      "</div>";
  }

  var cachedGuides = null;

  function formatGuidePrice(g) {
    if (g.is_free || Number(g.original_price_cents) === 0) {
      return { current: "Free", original: "" };
    }
    var orig = "$" + (Number(g.original_price_cents) / 100).toFixed(2);
    if (g.discounted_price_cents !== null && g.discounted_price_cents !== undefined && Number(g.discounted_price_cents) < Number(g.original_price_cents)) {
      return {
        current: "$" + (Number(g.discounted_price_cents) / 100).toFixed(2),
        original: orig
      };
    }
    return { current: orig, original: "" };
  }

  function fetchPublishedGuides() {
    if (cachedGuides) return Promise.resolve(cachedGuides);
    var sb = S.supabase || {};
    if (!sb.url || !sb.publishableKey) return Promise.resolve([]);
    var endpoint =
      sb.url +
      "/rest/v1/guides?status=eq.published&select=id,slug,title,short_description,detailed_description,category,contents,original_price_cents,discounted_price_cents,is_free,cover_image_url,preview_pdf_url,is_featured&order=is_featured.desc,created_at.desc";
    return fetch(endpoint, {
      headers: {
        apikey: sb.publishableKey,
        Authorization: "Bearer " + sb.publishableKey
      }
    })
      .then(function (res) { return res.ok ? res.json() : []; })
      .then(function (rows) {
        cachedGuides = Array.isArray(rows) ? rows : [];
        return cachedGuides;
      })
      .catch(function () { return []; });
  }

  function hydratePublishedGuides(container) {
    var wrap = container.querySelector("[data-published-guides]");
    if (!wrap) return;
    fetchPublishedGuides().then(function (guides) {
      if (!guides.length) {
        wrap.hidden = true;
        return;
      }
      wrap.hidden = false;
      var cardsHtml = guides.map(function (g) {
        var price = formatGuidePrice(g);
        var coverHtml = g.cover_image_url
          ? '<div class="guide-card-media"><img src="' + esc(g.cover_image_url) + '" alt="' + esc(g.title) + '" loading="lazy"></div>'
          : "";
        var previewBtn = g.preview_pdf_url
          ? '<a class="btn btn-sm btn-ghost" href="' + esc(g.preview_pdf_url) + '" target="_blank" rel="noopener">Preview</a>'
          : "";
        var buyLabel = g.is_free ? "Get Free Guide" : "Buy Now";
        return (
          '<article class="card guide-card' + (g.is_featured ? " is-featured" : "") + '">' +
          coverHtml +
          '<div class="guide-card-body">' +
          '<div class="guide-card-meta">' +
          '<span class="guide-cat">' + esc(g.category) + "</span>" +
          (g.is_featured ? '<span class="guide-feat-pill">Featured</span>' : "") +
          "</div>" +
          "<h3>" + esc(g.title) + "</h3>" +
          '<div class="guide-price-row"><strong>' + esc(price.current) + "</strong>" +
          (price.original ? "<del>" + esc(price.original) + "</del>" : "") +
          "</div>" +
          "<p>" + esc(g.short_description) + "</p>" +
          '<div class="guide-card-actions">' +
          '<a class="btn btn-sm btn-primary" href="#guide?slug=' + encodeURIComponent(g.slug) + '&buy=1">' + esc(buyLabel) + "</a>" +
          '<a class="btn btn-sm btn-ghost" href="#guide?slug=' + encodeURIComponent(g.slug) + '">Details</a>' +
          previewBtn +
          "</div>" +
          "</div>" +
          "</article>"
        );
      }).join("");

      wrap.innerHTML =
        '<div class="published-guides-head">' +
        '<div><span class="eyebrow"><span class="eyebrow-num">Downloads</span> Digital Guides &amp; Playbooks</span>' +
        '<h3>Official Guides &amp; <em>Resources.</em></h3></div>' +
        '<a class="btn btn-sm btn-ghost" href="library.html">Already Purchased? My Guides &rarr;</a>' +
        "</div>" +
        '<div class="grid g3 published-guides-grid">' + cardsHtml + "</div>";
    });
  }

  function hydrateGuideDetail(container, params) {
    var box = container.querySelector("[data-guide-detail]");
    if (!box) return;
    var slug = params.get("slug");
    if (!slug) {
      box.innerHTML = '<p>Guide not specified. <a href="#home/free-guides">Browse Guides</a></p>';
      return;
    }

    fetchPublishedGuides().then(function (guides) {
      var g = guides.find(function (item) { return item.slug === slug; });
      if (!g) {
        box.innerHTML = '<p>Guide not found or no longer published. <a href="#home/free-guides">Return to Guides</a></p>';
        return;
      }

      document.title = g.title + " — " + S.brandName;
      var price = formatGuidePrice(g);
      var contentsList = Array.isArray(g.contents) && g.contents.length
        ? '<ul class="checks">' + g.contents.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>"
        : "";
      var previewHtml = g.preview_pdf_url
        ? '<a class="btn btn-ghost" href="' + esc(g.preview_pdf_url) + '" target="_blank" rel="noopener">View Public Preview (PDF)</a>'
        : "";
      var buyLabel = g.is_free ? "Get Free Guide Now" : "Buy Now (" + price.current + ")";

      box.innerHTML =
        '<p class="small" style="margin-bottom:18px"><a href="#home/free-guides">&larr; Back to Guides &amp; Resources</a></p>' +
        '<div class="guide-detail-grid">' +
        '<div class="guide-detail-media">' +
        (g.cover_image_url ? '<img src="' + esc(g.cover_image_url) + '" alt="' + esc(g.title) + '">' : '<div class="guide-no-cover">Digital Guide</div>') +
        "</div>" +
        '<div class="guide-detail-info">' +
        '<span class="eyebrow">' + esc(g.category) + (g.is_featured ? " · Featured" : "") + "</span>" +
        "<h1>" + esc(g.title) + "</h1>" +
        '<div class="guide-price-row large"><strong>' + esc(price.current) + "</strong>" +
        (price.original ? "<del>" + esc(price.original) + "</del>" : "") +
        "</div>" +
        '<p class="lead">' + esc(g.short_description) + "</p>" +
        (g.detailed_description ? "<p>" + esc(g.detailed_description).replace(/\n/g, "<br>") + "</p>" : "") +
        (contentsList ? "<h3>What's Included</h3>" + contentsList : "") +
        '<div class="btn-row" style="margin-top:24px">' +
        '<button type="button" class="btn btn-primary" id="guide-buy-trigger">' + esc(buyLabel) + "</button>" +
        previewHtml +
        "</div>" +
        '<div class="guide-order-box" id="guide-order-box"' + (params.get("buy") === "1" ? "" : " hidden") + ">" +
        "<h3>" + (g.is_free ? "Claim Free Guide Access" : "Complete Purchase Request") + "</h3>" +
        '<p class="small">' + (g.is_free
          ? "Enter your details to unlock instant download access in your Customer Portal."
          : "Enter your details to generate a unique Order ID and prewritten Instagram DM message for Lennon (@lennonhauls).") + "</p>" +
        '<form id="guide-order-form" class="form-grid">' +
        '<div><label for="ord-name">Full name <span class="req">*</span></label><input id="ord-name" type="text" required></div>' +
        '<div><label for="ord-email">Email <span class="req">*</span></label><input id="ord-email" type="email" required></div>' +
        '<div><label for="ord-phone">Phone</label><input id="ord-phone" type="tel"></div>' +
        '<div><label for="ord-ig">Instagram handle (optional)</label><input id="ord-ig" type="text" placeholder="@yourusername"></div>' +
        '<div class="full"><button type="submit" class="btn btn-primary" id="ord-submit-btn">' + (g.is_free ? "Unlock Free Guide" : "Generate Order ID &amp; Message") + "</button>" +
        '<p class="form-status" id="ord-status" role="status" aria-live="polite"></p></div>' +
        "</form>" +
        '<div id="guide-order-confirmation" hidden></div>' +
        "</div>" +
        "</div>" +
        "</div>";

      var buyBtn = box.querySelector("#guide-buy-trigger");
      var orderBox = box.querySelector("#guide-order-box");
      if (buyBtn && orderBox) {
        buyBtn.addEventListener("click", function () {
          orderBox.hidden = false;
          orderBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
      }

      var ordForm = box.querySelector("#guide-order-form");
      var ordConf = box.querySelector("#guide-order-confirmation");
      var ordStatus = box.querySelector("#ord-status");
      var ordSubmit = box.querySelector("#ord-submit-btn");

      ordForm.addEventListener("submit", function (e) {
        e.preventDefault();
        ordStatus.textContent = "";
        ordStatus.classList.remove("is-error");
        var name = box.querySelector("#ord-name").value.trim();
        var email = box.querySelector("#ord-email").value.trim();
        var phone = box.querySelector("#ord-phone").value.trim();
        var ig = box.querySelector("#ord-ig").value.trim();
        if (!name || !email) {
          ordStatus.classList.add("is-error");
          ordStatus.textContent = "Please enter your name and email address.";
          return;
        }

        ordSubmit.disabled = true;
        ordSubmit.textContent = "Creating Order...";

        var sb = S.supabase || {};
        fetch(sb.createOrderEndpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: sb.publishableKey,
            Authorization: "Bearer " + sb.publishableKey
          },
          body: JSON.stringify({
            guide_id: g.id,
            customer_name: name,
            customer_email: email,
            customer_phone: phone,
            instagram_handle: ig
          })
        })
          .then(function (res) { return res.json().then(function (d) { return { ok: res.ok, data: d }; }); })
          .then(function (r) {
            if (!r.ok || !r.data || !r.data.ok) {
              throw new Error((r.data && r.data.error) || "Could not create order.");
            }
            var ord = r.data.order;
            var igUrl = (S.social && S.social.instagram) || "https://www.instagram.com/lennonhauls/";
            ordForm.hidden = true;
            ordConf.hidden = false;

            if (ord.payment_status === "approved") {
              ordConf.innerHTML =
                '<div class="order-success-panel">' +
                '<p><strong>Access Unlocked!</strong> Order ID: <code>' + esc(ord.order_code) + "</code></p>" +
                '<p class="small">Sign in to the Customer Portal with <strong>' + esc(email) + "</strong> to download your PDF.</p>" +
                '<a class="btn btn-primary" href="library.html">Open My Guides Portal</a>' +
                "</div>";
              return;
            }

            ordConf.innerHTML =
              '<div class="order-success-panel">' +
              '<p><strong>Order Created!</strong> Your Order ID: <code>' + esc(ord.order_code) + "</code></p>" +
              '<p class="small">Copy this prewritten message, then open Lennon\'s Instagram to complete payment. Once verified, your guide will unlock in the Customer Portal.</p>' +
              '<textarea id="ord-msg-copy" rows="5" readonly style="width:100%;margin:10px 0">' + esc(ord.purchase_message) + "</textarea>" +
              '<div class="btn-row">' +
              '<button type="button" class="btn btn-sm btn-primary" id="copy-ord-msg-btn">Copy Purchase Message</button>' +
              '<a class="btn btn-sm btn-ghost" href="' + esc(igUrl) + '" target="_blank" rel="noopener">Open Lennon\'s Instagram</a>' +
              '<a class="btn btn-sm btn-ghost" href="library.html">Customer Portal</a>' +
              "</div>" +
              '<p class="small" id="copy-ord-feedback" style="margin-top:8px;color:#165B33"></p>' +
              "</div>";

            var copyBtn = ordConf.querySelector("#copy-ord-msg-btn");
            copyBtn.addEventListener("click", function () {
              var ta = ordConf.querySelector("#ord-msg-copy");
              ta.select();
              if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(ta.value);
              } else {
                document.execCommand("copy");
              }
              ordConf.querySelector("#copy-ord-feedback").textContent = "Copied! Paste it into your Instagram DM to @lennonhauls.";
            });
          })
          .catch(function (err) {
            ordSubmit.disabled = false;
            ordSubmit.textContent = g.is_free ? "Unlock Free Guide" : "Generate Order ID & Message";
            ordStatus.classList.add("is-error");
            ordStatus.textContent = (err && err.message) || "Unable to create purchase request.";
          });
      });
    });
  }

  function renderProgramButton(programId, activeLabel) {
    var url = S.paymentLinks && S.paymentLinks[programId];
    if (url && url.trim()) {
      return '<a class="btn btn-sm" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(activeLabel || "Get Started") + "</a>";
    }
    return '<a class="btn btn-sm" href="#contact?interest=' + encodeURIComponent(programId) + '">Inquire About This Program</a>';
  }

  function hydratePrograms(container) {
    var programs = S.programs || [];
    var byId = {};
    programs.forEach(function (p) { byId[p.id] = p; });

    // Homepage 3 featured program cards (Playbook, 1:1 Strategy Call, First 90 Days Mentorship)
    var homeGrid = container.querySelector("[data-home-programs]");
    if (homeGrid) {
      var featuredIds = ["playbook", "strategyCall", "mentorship"];
      homeGrid.innerHTML = featuredIds.map(function (id) {
        var p = byId[id];
        if (!p) return "";
        var coverAlt = p.name + " (" + p.price + ")";
        return (
          '<article class="card price-card' + (p.featured ? " featured" : "") + '">' +
          '<div class="price-card-media">' +
          '<img class="price-card-cover" src="' + esc(p.coverImage) + '" alt="' + esc(coverAlt) + '" loading="lazy">' +
          "</div>" +
          '<div class="price-card-actions">' +
          renderProgramButton(p.id, "Select Program") +
          "</div>" +
          "</article>"
        );
      }).join("");
    }

    // Full Programs Rate Sheet
    var rateSheet = container.querySelector("[data-programs-ratesheet]");
    if (rateSheet) {
      var hasAnyPaymentLink = programs.some(function (p) {
        return S.paymentLinks && S.paymentLinks[p.id] && S.paymentLinks[p.id].trim();
      });

      rateSheet.innerHTML = programs.map(function (p) {
        var listItems = p.includes.map(function (item) {
          return "<li>" + esc(item) + "</li>";
        }).join("");
        var btnUrl = S.paymentLinks && S.paymentLinks[p.id] && S.paymentLinks[p.id].trim();
        var btnClass = p.featured ? "btn btn-primary" : "btn";
        var btnMarkup = btnUrl
          ? '<a class="' + btnClass + '" href="' + esc(btnUrl) + '" target="_blank" rel="noopener">Proceed to Checkout</a>'
          : '<a class="' + btnClass + '" href="#contact?interest=' + encodeURIComponent(p.id) + '">Inquire About This Program</a>';

        return (
          '<article class="rate' + (p.featured ? " featured" : "") + '">' +
          '<div class="rate-head"><h3>' + esc(p.name) + '</h3><span class="leader" aria-hidden="true"></span></div>' +
          '<div class="rate-price">' + esc(p.price) + (p.priceSuffix ? "<small>" + esc(p.priceSuffix) + "</small>" : "") + "</div>" +
          '<div class="rate-body">' +
          "<div>" +
          '<span class="rate-tag">' + esc(p.tag) + "</span>" +
          (p.note ? '<p class="small">' + esc(p.note) + "</p>" : "") +
          '<ul class="checks">' + listItems + "</ul>" +
          "</div>" +
          btnMarkup +
          "</div></article>"
        );
      }).join("");

      var noteEl = container.querySelector("[data-programs-footnote]");
      if (noteEl) {
        noteEl.textContent = hasAnyPaymentLink
          ? "Programs provide education and coaching, not legal, tax, or insurance advice, and no specific income or load volume is guaranteed. Refund and enrollment terms are provided before checkout."
          : "Programs provide education and coaching, not legal, tax, or insurance advice, and no specific income or load volume is guaranteed. Use the inquiry button on any program to request enrollment details and next steps.";
      }
    }
  }

  function enhanceResponsiveTables(container) {
    container.querySelectorAll(".table-responsive table").forEach(function (table) {
      var headers = Array.prototype.map.call(table.querySelectorAll("thead th"), function (th) {
        return th.textContent.trim();
      });
      if (!headers.length) return;
      table.querySelectorAll("tbody tr").forEach(function (tr) {
        var colIndex = 0;
        Array.prototype.forEach.call(tr.children, function (cell) {
          var span = parseInt(cell.getAttribute("colspan") || "1", 10);
          if (!cell.hasAttribute("data-label")) {
            if (span > 1) {
              cell.setAttribute("data-label", "Applies to both setups");
            } else if (headers[colIndex]) {
              cell.setAttribute("data-label", headers[colIndex]);
            }
          }
          colIndex += span;
        });
      });
    });
  }

  function clearFieldErrors(form) {
    form.querySelectorAll(".field-error").forEach(function (el) { el.remove(); });
    form.querySelectorAll('[aria-invalid="true"]').forEach(function (el) {
      el.removeAttribute("aria-invalid");
    });
  }

  function setFieldError(targetContainer, inputEl, message, insertAfterEl) {
    if (inputEl) inputEl.setAttribute("aria-invalid", "true");
    var err = document.createElement("p");
    err.className = "field-error" + (insertAfterEl ? " full" : "");
    err.textContent = message;
    if (insertAfterEl && insertAfterEl.parentNode === targetContainer) {
      targetContainer.insertBefore(err, insertAfterEl.nextSibling);
    } else {
      targetContainer.appendChild(err);
    }
  }

  function validateForm(form) {
    clearFieldErrors(form);
    var firstInvalid = null;

    // Validate required radio/choice fieldsets
    form.querySelectorAll("fieldset").forEach(function (fs) {
      if (fs.closest("[hidden]")) return;
      var radios = fs.querySelectorAll('input[type="radio"]');
      if (!radios.length) return;
      var required = Array.prototype.some.call(radios, function (r) { return r.required && !r.disabled; });
      if (!required) return;
      var anyChecked = Array.prototype.some.call(radios, function (r) { return r.checked; });
      if (!anyChecked) {
        setFieldError(fs, radios[0], "Please select an option.");
        if (!firstInvalid) firstInvalid = radios[0];
      }
    });

    // Validate standard inputs, selects, textareas, and consent checkboxes
    form.querySelectorAll("input:not([type=radio]), select, textarea").forEach(function (el) {
      if (el.disabled || el.closest("[hidden]")) return;
      if (!el.checkValidity()) {
        var msg = el.validationMessage || "Please check this field.";
        if (el.type === "checkbox" && el.validity.valueMissing) {
          msg = "Please confirm consent before submitting.";
        } else if (el.validity.valueMissing) {
          msg = "This field is required.";
        } else if (el.type === "email" && el.validity.typeMismatch) {
          msg = "Please enter a valid email address.";
        }
        var consentLabel = el.closest(".consent");
        if (consentLabel) {
          setFieldError(consentLabel.parentElement, el, msg, consentLabel);
        } else {
          setFieldError(el.parentElement, el, msg);
        }
        if (!firstInvalid) firstInvalid = el;
      }
    });

    if (firstInvalid) {
      firstInvalid.focus();
      return false;
    }
    return true;
  }

  var PROGRAM_IDS = {
    playbook: true,
    strategyCall: true,
    authorityLaunch: true,
    mentorship: true,
    community: true
  };

  function generateUuid() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function bindForms(container, pageName, initialProgramId) {
    container.querySelectorAll("form[data-lead-form]").forEach(function (form) {
      form.setAttribute("novalidate", "");
      var formKey = form.getAttribute("data-lead-form");
      var status = form.querySelector(".form-status");
      var submitBtn = form.querySelector('button[type="submit"]');
      var defaultBtnText = submitBtn ? submitBtn.textContent : "Submit";
      var isSubmitting = false;

      if (!form._submissionToken) {
        form._submissionToken = generateUuid();
      }

      if (!form.querySelector('input[name="website_url"]')) {
        var hp = document.createElement("div");
        hp.className = "hp-field";
        hp.setAttribute("aria-hidden", "true");
        hp.innerHTML = '<label>Website<input type="text" name="website_url" tabindex="-1" autocomplete="off"></label>';
        form.appendChild(hp);
      }

      function clearSingleError(el) {
        if (!el) return;
        if (el.hasAttribute("aria-invalid")) {
          el.removeAttribute("aria-invalid");
        }
        var consentLabel = el.closest(".consent");
        if (consentLabel && consentLabel.nextElementSibling && consentLabel.nextElementSibling.classList.contains("field-error")) {
          consentLabel.nextElementSibling.remove();
          return;
        }
        var wrap = el.closest("fieldset") || el.parentElement;
        var err = wrap && wrap.querySelector(".field-error");
        if (err) err.remove();
      }

      form.addEventListener("input", function (e) { clearSingleError(e.target); });
      form.addEventListener("change", function (e) { clearSingleError(e.target); });

      form.addEventListener("submit", function (e) {
        e.preventDefault();
        if (isSubmitting) return;

        if (status) {
          status.textContent = "";
          status.classList.remove("is-error", "is-success");
        }
        if (!validateForm(form)) {
          if (status) {
            status.classList.add("is-error");
            status.textContent = "Please review the highlighted fields above.";
          }
          return;
        }

        var fd = new FormData(form);
        var answers = {};
        fd.forEach(function (val, key) {
          if (key === "name" || key === "email" || key === "phone" || key === "consent" || key === "website_url") return;
          var trimmed = typeof val === "string" ? val.trim() : val;
          if (trimmed !== "") {
            answers[key] = trimmed;
          }
        });

        var consentInput = form.querySelector('input[name="consent"]');
        var consentSpan = form.querySelector(".consent span");
        var consentText = consentSpan ? consentSpan.textContent.replace(/\s+/g, " ").trim() : "";

        var selectedInterest = answers.interest || "";
        var programId = PROGRAM_IDS[selectedInterest]
          ? selectedInterest
          : (PROGRAM_IDS[initialProgramId] ? initialProgramId : null);

        var payload = {
          submission_token: form._submissionToken,
          submission_type: formKey,
          source_page: pageName,
          program_id: programId,
          full_name: String(fd.get("name") || "").trim(),
          email: String(fd.get("email") || "").trim(),
          phone: String(fd.get("phone") || "").trim(),
          company_name: String(fd.get("company") || "").trim() || null,
          answers: answers,
          consent_given: Boolean(consentInput && consentInput.checked),
          consent_text: consentText,
          consent_version: (S.supabase && S.supabase.consentVersion) || "2026-12-v1",
          website_url: String(fd.get("website_url") || "").trim()
        };

        var endpoint =
          (S.formEndpoints && S.formEndpoints[formKey] && S.formEndpoints[formKey].trim()) ||
          (S.formEndpoint && S.formEndpoint.trim()) ||
          (S.supabase && S.supabase.submitEndpoint);

        if (!endpoint) {
          if (status) {
            status.classList.add("is-error");
            status.textContent = "Submission service is not configured. Please try again later.";
          }
          return;
        }

        var headers = {
          "Content-Type": "application/json",
          Accept: "application/json"
        };
        if (S.supabase && S.supabase.publishableKey) {
          headers.apikey = S.supabase.publishableKey;
          headers.Authorization = "Bearer " + S.supabase.publishableKey;
        }

        isSubmitting = true;
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = "Sending...";
        }

        fetch(endpoint, {
          method: "POST",
          headers: headers,
          body: JSON.stringify(payload)
        })
          .then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (data) {
              return { ok: res.ok, status: res.status, data: data };
            });
          })
          .then(function (result) {
            if (!result.ok || !result.data || result.data.ok !== true) {
              var err = new Error((result.data && result.data.error) || "Unable to submit your form right now.");
              err.fields = result.data && result.data.fields;
              throw err;
            }
            form.reset();
            form._submissionToken = generateUuid();
            form.dispatchEvent(new Event("change"));
            location.hash = "thank-you?submitted=1";
          })
          .catch(function (err) {
            isSubmitting = false;
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = defaultBtnText;
            }
            if (err && err.fields && typeof err.fields === "object") {
              Object.keys(err.fields).forEach(function (fieldKey) {
                var input = form.querySelector('[name="' + fieldKey + '"]');
                if (!input) return;
                var consentLabel = input.closest(".consent");
                if (consentLabel) {
                  setFieldError(consentLabel.parentElement, input, err.fields[fieldKey], consentLabel);
                } else {
                  setFieldError(input.closest("fieldset") || input.parentElement, input, err.fields[fieldKey]);
                }
              });
            }
            if (status) {
              status.classList.add("is-error");
              status.textContent = (err && err.message) || "We could not save your submission right now. Your answers have been kept — please try again.";
            }
          });
      });
    });
  }

  function bindConditionalFields(container) {
    container.querySelectorAll("[data-show-when]").forEach(function (el) {
      var parts = el.getAttribute("data-show-when").split("=");
      var fieldName = parts[0];
      var expectedValues = parts[1].split("|");
      var form = el.closest("form");
      if (!form) return;

      function update() {
        var checked = form.querySelector('[name="' + fieldName + '"]:checked') ||
                      form.querySelector('select[name="' + fieldName + '"]');
        var show = Boolean(checked && expectedValues.indexOf(checked.value) !== -1);
        el.hidden = !show;
        el.querySelectorAll("input, select, textarea").forEach(function (input) {
          input.disabled = !show;
          if (!show && input.hasAttribute("aria-invalid")) {
            input.removeAttribute("aria-invalid");
          }
        });
        if (!show) {
          el.querySelectorAll(".field-error").forEach(function (err) { err.remove(); });
        }
      }

      form.addEventListener("change", update);
      update();
    });
  }

  function render(route) {
    observers.forEach(function (o) { o.disconnect(); });
    observers = [];

    var tpl = document.getElementById("p-" + route.page);
    current = route.page;

    document.title = tpl.getAttribute("data-title") || S.brandName;
    var metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute("content", tpl.getAttribute("data-description") || DEFAULT_DESC);
    }

    drawHeader(route.page);
    app.innerHTML = "";
    app.appendChild(tpl.content.cloneNode(true));

    // Populate site tokens
    app.querySelectorAll("[data-site]").forEach(function (el) {
      var keyPath = el.getAttribute("data-site").split(".");
      var v = keyPath.reduce(function (o, k) { return o ? o[k] : ""; }, S);
      if (v) {
        if (el.tagName === "A" && keyPath[0] === "email") {
          el.href = "mailto:" + v;
        }
        el.textContent = v;
      }
    });

    // Hide phone blocks if no phone configured
    if (!S.phone || !S.phone.trim()) {
      app.querySelectorAll("[data-phone-block]").forEach(function (el) {
        el.hidden = true;
      });
    }

    app.querySelectorAll("[data-socials]").forEach(function (el) {
      el.innerHTML = socialLinks();
    });

    hydratePrograms(app);
    hydratePublishedGuides(app);
    if (route.page === "guide") {
      hydrateGuideDetail(app, route.params);
    }
    enhanceResponsiveTables(app);

    // Pre-select interest on contact form
    var interest = route.params.get("interest");
    if (interest) {
      var sel = app.querySelector('select[name="interest"]');
      if (sel) {
        Array.prototype.forEach.call(sel.options, function (opt) {
          if (opt.value === interest) sel.value = interest;
        });
      }
    }

    // Conditional notice on Thank You page if visited directly without submission
    var thankYouStatus = app.querySelector("[data-thank-you-status]");
    if (thankYouStatus && route.params.get("submitted") !== "1") {
      thankYouStatus.textContent = "If you have not submitted an inquiry yet, use the contact page to send us a message.";
    }

    bindConditionalFields(app);
    bindForms(app, route.page, interest);

    // Jump bar on educational pages
    var toc = app.querySelector(".page-hero .toc");
    if (toc) {
      var bar = document.createElement("nav");
      bar.className = "jumpbar";
      bar.setAttribute("aria-label", "On this page");
      bar.innerHTML = '<div class="wrap"><span class="jumpbar-label">On this page</span>' + toc.innerHTML + "</div>";
      toc.closest(".page-hero").after(bar);

      var links = bar.querySelectorAll("a");
      var targets = [];
      links.forEach(function (a) {
        var id = a.getAttribute("href").split("/")[1];
        var t = id && document.getElementById(id);
        if (t) targets.push([t, a]);
      });

      if ("IntersectionObserver" in window && targets.length) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            links.forEach(function (l) { l.classList.remove("active"); });
            targets.forEach(function (pair) {
              if (pair[0] === en.target) {
                pair[1].classList.add("active");
              }
            });
          });
        }, { rootMargin: "-30% 0px -60% 0px" });
        targets.forEach(function (pair) { io.observe(pair[0]); });
        observers.push(io);
      }
    }
  }

  function reveal() {
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var rv = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add("in");
          rv.unobserve(en.target);
        }
      });
    }, { rootMargin: "0px 0px -6% 0px" });
    observers.push(rv);
    app.querySelectorAll("section .section-head, section .lane-grid, section .process-steps, section .grid, section .ratesheet, section .index-list, section .steps > li, section .table-wrap").forEach(function (el) {
      if (el.getBoundingClientRect().top > innerHeight) {
        el.classList.add("reveal");
        rv.observe(el);
      }
    });
  }

  function go() {
    var route = parseRoute();
    if (route.page !== current || route.params.toString()) {
      render(route);
      window.scrollTo(0, 0);
      reveal();
    }
    header.classList.remove("open");
    var toggle = header.querySelector(".nav-toggle");
    if (toggle) toggle.setAttribute("aria-expanded", "false");

    if (route.anchor) {
      var target = document.getElementById(route.anchor);
      if (target) {
        target.scrollIntoView();
      }
    } else if (route.page === current) {
      window.scrollTo(0, 0);
    }
  }

  drawFooter();
  window.addEventListener("hashchange", go);
  go();
})();
