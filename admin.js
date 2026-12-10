(function () {
  "use strict";

  var S = window.SITE || {};
  var sbConfig = S.supabase || {};
  if (!sbConfig.url || !sbConfig.publishableKey || !window.supabase) {
    document.getElementById("login-error").textContent = "Supabase client configuration is missing.";
    return;
  }

  var client = window.supabase.createClient(sbConfig.url, sbConfig.publishableKey);

  var TYPE_LABELS = {
    "quick-contact": "Quick Contact",
    "start-company": "Startup Assistance",
    "dispatch": "Dispatch Application",
    "lease-on": "Lease-On / Driver",
    "contact": "General Contact"
  };

  var PROGRAM_LABELS = {
    playbook: "Hotshot Launch Playbook ($47)",
    strategyCall: "1:1 Strategy Call ($197)",
    authorityLaunch: "Authority Launch ($697)",
    mentorship: "First 90 Days Mentorship ($1,497)",
    community: "Lennon Lanes Community ($29/mo)"
  };

  var FIELD_LABELS = {
    interest: "Inquiry Interest",
    message: "Message / Notes",
    state: "Home State",
    stage: "Current Business Stage",
    cdl: "CDL Status",
    usdot_mc: "USDOT / MC Number",
    equipment: "Truck & Trailer Equipment",
    company: "Company Name",
    mc: "MC Number",
    usdot: "USDOT Number",
    authority_age: "Authority Age",
    trailer_type: "Trailer Type",
    trailer_length: "Trailer Length (ft)",
    truck: "Truck",
    max_payload: "Max Cargo Payload (lbs)",
    home_base: "Home Base (City, State)",
    truck_count: "Number of Trucks",
    lanes: "Preferred Lanes & Home Time",
    factoring: "Factoring Status",
    applying_as: "Applicant Type",
    location: "Location (City, State)",
    license: "License Type",
    experience: "Commercial Driving Experience",
    medical_card: "DOT Medical Card Current",
    trailer: "Trailer (Type & Length)",
    own_authority: "Current Authority Status",
    source: "Referral Source"
  };

  var SECTION_TITLES = {
    dashboard: "Dashboard",
    submissions: "Submissions",
    guides: "Manage Guides",
    orders: "Orders",
    customers: "Customers",
    community: "Community",
    analytics: "Analytics",
    settings: "Settings"
  };

  var loginSection = document.getElementById("admin-login-section");
  var deniedSection = document.getElementById("admin-denied-section");
  var dashSection = document.getElementById("admin-dashboard-section");
  var sidebarEl = document.getElementById("dash-sidebar");
  var userEmailEl = document.getElementById("admin-user-email");

  var state = {
    session: null,
    adminRow: null,
    section: "dashboard",
    submissions: [],
    filteredSubmissions: [],
    selectedSubmissionId: null,
    guides: [],
    orders: [],
    filteredOrders: [],
    selectedOrderId: null,
    accessRows: [],
    adminUsers: []
  };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function formatDate(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString(undefined, {
      year: "numeric", month: "short", day: "numeric",
      hour: "numeric", minute: "2-digit"
    });
  }

  function formatMoney(cents, isFree) {
    if (isFree || cents === 0) return "Free";
    return "$" + (Number(cents || 0) / 100).toFixed(2);
  }

  function slugify(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 90) || ("guide-" + Date.now());
  }

  function safeCsvCell(val) {
    var str = val === null || val === undefined ? "" : String(val);
    if (/^[=+\-@\t\r]/.test(str)) str = "'" + str;
    return '"' + str.replace(/"/g, '""') + '"';
  }

  function showAuthScreen(mode) {
    loginSection.hidden = mode !== "login";
    deniedSection.hidden = mode !== "denied";
    dashSection.hidden = mode !== "dashboard";
  }

  function switchSection(name) {
    if (!SECTION_TITLES[name]) name = "dashboard";
    state.section = name;
    document.getElementById("topbar-title").textContent = SECTION_TITLES[name];
    document.querySelectorAll(".dash-nav-btn").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-section") === name);
    });
    document.querySelectorAll(".dash-view").forEach(function (v) {
      v.hidden = v.id !== "view-" + name;
    });
    sidebarEl.classList.remove("is-open");
  }

  async function verifyAdminAndLoad(session) {
    state.session = session;
    if (!session || !session.user) {
      showAuthScreen("login");
      return;
    }

    var { data: adminRow, error: adminErr } = await client
      .from("admin_users")
      .select("user_id, email, role, created_at")
      .eq("user_id", session.user.id)
      .maybeSingle();

    if (adminErr || !adminRow) {
      showAuthScreen("denied");
      return;
    }

    state.adminRow = adminRow;
    userEmailEl.textContent = adminRow.email || session.user.email || "";
    showAuthScreen("dashboard");
    await refreshAllData();
  }

  async function refreshAllData() {
    var [subRes, guideRes, orderRes, accRes, admRes] = await Promise.all([
      client.from("submissions").select("*").order("submitted_at", { ascending: false }),
      client.from("guides").select("*").order("created_at", { ascending: false }),
      client.from("orders").select("*, guides(title, slug)").order("created_at", { ascending: false }),
      client.from("customer_guide_access").select("*, guides(title)").is("revoked_at", null).order("granted_at", { ascending: false }),
      client.from("admin_users").select("user_id, email, role, created_at")
    ]);

    state.submissions = subRes.data || [];
    state.guides = guideRes.data || [];
    state.orders = orderRes.data || [];
    state.accessRows = accRes.data || [];
    state.adminUsers = admRes.data || [];

    updateBadges();
    renderDashboard();
    applySubmissionFilters();
    renderGuidesTable();
    applyOrderFilters();
    renderCustomers();
    renderCommunity();
    renderAnalytics();
    renderSettings();
  }

  function updateBadges() {
    var newSubs = state.submissions.filter(function (s) { return s.status === "New"; }).length;
    var pubGuides = state.guides.filter(function (g) { return g.status === "published"; }).length;
    var pendingOrders = state.orders.filter(function (o) { return o.payment_status === "pending_verification"; }).length;

    document.getElementById("badge-submissions").textContent = String(newSubs);
    document.getElementById("badge-guides").textContent = String(pubGuides);
    document.getElementById("badge-orders").textContent = String(pendingOrders);
  }

  /* ---------------- 1. DASHBOARD OVERVIEW ---------------- */
  function renderDashboard() {
    var totalSubs = state.submissions.length;
    var newSubs = state.submissions.filter(function (s) { return s.status === "New"; }).length;
    var pubGuides = state.guides.filter(function (g) { return g.status === "published"; }).length;
    var pendingOrders = state.orders.filter(function (o) { return o.payment_status === "pending_verification"; }).length;
    var approvedOrders = state.orders.filter(function (o) { return o.payment_status === "approved"; });
    var revenueCents = approvedOrders.reduce(function (sum, o) { return sum + Number(o.amount_cents || 0); }, 0);

    var kpis = [
      { label: "Total Submissions", val: totalSubs, sub: newSubs + " awaiting review" },
      { label: "Published Guides", val: pubGuides, sub: state.guides.length + " total in catalog" },
      { label: "Pending Orders", val: pendingOrders, sub: approvedOrders.length + " approved orders" },
      { label: "Verified Revenue", val: "$" + (revenueCents / 100).toFixed(2), sub: "From approved guide purchases" },
      { label: "Active Customers", val: state.accessRows.length, sub: "Granted guide access" }
    ];

    var kpiWrap = document.getElementById("dashboard-kpis");
    kpiWrap.innerHTML = "";
    kpis.forEach(function (k) {
      var card = el("div", "kpi-card");
      card.appendChild(el("div", "kpi-label", k.label));
      card.appendChild(el("div", "kpi-value", k.val));
      card.appendChild(el("div", "kpi-sub", k.sub));
      kpiWrap.appendChild(card);
    });

    var recentSubsEl = document.getElementById("overview-recent-submissions");
    recentSubsEl.innerHTML = "";
    var topSubs = state.submissions.slice(0, 5);
    if (!topSubs.length) {
      recentSubsEl.appendChild(el("p", null, "No submissions yet."));
    } else {
      topSubs.forEach(function (s) {
        var row = el("div", "answer-row");
        row.style.cursor = "pointer";
        row.appendChild(el("strong", null, (TYPE_LABELS[s.submission_type] || s.submission_type) + " · " + s.status));
        row.appendChild(el("span", null, s.full_name + " (" + s.email + ") — " + formatDate(s.submitted_at)));
        row.addEventListener("click", function () {
          state.selectedSubmissionId = s.id;
          switchSection("submissions");
          applySubmissionFilters();
          renderSubmissionDetail(s);
        });
        recentSubsEl.appendChild(row);
      });
    }

    var pendingOrdersEl = document.getElementById("overview-pending-orders");
    pendingOrdersEl.innerHTML = "";
    var pendList = state.orders.filter(function (o) { return o.payment_status === "pending_verification"; }).slice(0, 5);
    if (!pendList.length) {
      pendingOrdersEl.appendChild(el("p", null, "No pending purchase verifications."));
    } else {
      pendList.forEach(function (o) {
        var row = el("div", "answer-row");
        row.style.cursor = "pointer";
        var guideTitle = (o.guides && o.guides.title) || "Guide";
        row.appendChild(el("strong", null, o.order_code + " · " + formatMoney(o.amount_cents, o.amount_cents === 0)));
        row.appendChild(el("span", null, o.customer_name + " (" + o.customer_email + ") — " + guideTitle));
        row.addEventListener("click", function () {
          state.selectedOrderId = o.id;
          switchSection("orders");
          applyOrderFilters();
          renderOrderDetail(o);
        });
        pendingOrdersEl.appendChild(row);
      });
    }
  }

  /* ---------------- 2. SUBMISSIONS ---------------- */
  function applySubmissionFilters() {
    var q = document.getElementById("filter-search").value.trim().toLowerCase();
    var typeFilter = document.getElementById("filter-type").value;
    var progFilter = document.getElementById("filter-program").value;
    var statusFilter = document.getElementById("filter-status").value;
    var dateFrom = document.getElementById("filter-date-from").value;
    var dateTo = document.getElementById("filter-date-to").value;

    state.filteredSubmissions = state.submissions.filter(function (row) {
      if (typeFilter && row.submission_type !== typeFilter) return false;
      if (progFilter && row.program_id !== progFilter) return false;
      if (statusFilter && row.status !== statusFilter) return false;
      if (dateFrom && new Date(row.submitted_at).getTime() < new Date(dateFrom + "T00:00:00").getTime()) return false;
      if (dateTo && new Date(row.submitted_at).getTime() > new Date(dateTo + "T23:59:59.999").getTime()) return false;
      if (q) {
        var hay = [row.id, row.full_name, row.email, row.phone, row.company_name || ""].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var newCount = state.filteredSubmissions.filter(function (r) { return r.status === "New"; }).length;
    document.getElementById("admin-stats").textContent =
      "Showing " + state.filteredSubmissions.length + " of " + state.submissions.length + " submissions · " + newCount + " New";

    renderSubmissionsTable();
    if (state.selectedSubmissionId) {
      var m = state.filteredSubmissions.find(function (r) { return r.id === state.selectedSubmissionId; });
      if (m) renderSubmissionDetail(m);
    }
  }

  function renderSubmissionsTable() {
    var tbody = document.getElementById("submissions-tbody");
    tbody.innerHTML = "";
    if (!state.filteredSubmissions.length) {
      var trE = document.createElement("tr");
      var tdE = el("td", null, "No matching submissions found.");
      tdE.colSpan = 4;
      trE.appendChild(tdE);
      tbody.appendChild(trE);
      return;
    }

    state.filteredSubmissions.forEach(function (row) {
      var tr = document.createElement("tr");
      tr.className = "is-clickable" + (row.id === state.selectedSubmissionId ? " is-selected" : "");
      tr.addEventListener("click", function () {
        state.selectedSubmissionId = row.id;
        renderSubmissionsTable();
        renderSubmissionDetail(row);
      });

      var tdDate = el("td", null, formatDate(row.submitted_at));
      var tdPerson = document.createElement("td");
      tdPerson.appendChild(el("strong", null, row.full_name));
      tdPerson.appendChild(document.createElement("br"));
      tdPerson.appendChild(el("span", "small", row.email + (row.company_name ? " · " + row.company_name : "")));

      var tdType = document.createElement("td");
      tdType.appendChild(el("div", null, TYPE_LABELS[row.submission_type] || row.submission_type));
      if (row.program_id) tdType.appendChild(el("span", "small", PROGRAM_LABELS[row.program_id] || row.program_id));

      var tdStatus = document.createElement("td");
      tdStatus.appendChild(el("span", "status-pill pill-" + row.status.replace(/\s+/g, ""), row.status));

      tr.appendChild(tdDate);
      tr.appendChild(tdPerson);
      tr.appendChild(tdType);
      tr.appendChild(tdStatus);
      tbody.appendChild(tr);
    });
  }

  function renderSubmissionDetail(row) {
    var box = document.getElementById("submission-detail");
    box.innerHTML = "";
    box.appendChild(el("h2", null, row.full_name));
    box.appendChild(el("p", "small", "ID: " + row.id));

    var dl = el("dl", "meta-grid");
    [
      ["Form Type", TYPE_LABELS[row.submission_type] || row.submission_type],
      ["Program", row.program_id ? (PROGRAM_LABELS[row.program_id] || row.program_id) : "—"],
      ["Email", row.email],
      ["Phone", row.phone],
      ["Company", row.company_name || "—"],
      ["Source Page", row.source_page || "—"],
      ["Submitted", formatDate(row.submitted_at)],
      ["Last Updated", formatDate(row.updated_at)]
    ].forEach(function (pair) {
      dl.appendChild(el("dt", null, pair[0]));
      dl.appendChild(el("dd", null, pair[1]));
    });
    box.appendChild(dl);

    var ansWrap = document.createElement("div");
    ansWrap.appendChild(el("h3", null, "Submitted Answers"));
    var answers = row.answers || {};
    var keys = Object.keys(answers);
    if (!keys.length) {
      ansWrap.appendChild(el("p", "small", "No additional form fields."));
    } else {
      keys.forEach(function (k) {
        var r = el("div", "answer-row");
        r.appendChild(el("strong", null, FIELD_LABELS[k] || k.replace(/_/g, " ")));
        r.appendChild(el("span", null, answers[k]));
        ansWrap.appendChild(r);
      });
    }
    box.appendChild(ansWrap);

    var consentBox = el("div", "consent-box");
    consentBox.appendChild(el("strong", null, "Consent (" + row.consent_version + "): "));
    consentBox.appendChild(document.createTextNode(row.consent_text));
    box.appendChild(consentBox);

    var statusField = el("div", "admin-field");
    statusField.style.marginBottom = "12px";
    var statusLabel = el("label", null, "Status");
    var statusSel = document.createElement("select");
    ["New", "Contacted", "In Progress", "Closed", "Spam"].forEach(function (st) {
      var opt = el("option", null, st);
      opt.value = st;
      if (row.status === st) opt.selected = true;
      statusSel.appendChild(opt);
    });
    statusField.appendChild(statusLabel);
    statusField.appendChild(statusSel);
    box.appendChild(statusField);

    var notesField = el("div", "admin-field");
    notesField.style.marginBottom = "12px";
    notesField.appendChild(el("label", null, "Internal Notes"));
    var notesArea = document.createElement("textarea");
    notesArea.rows = 4;
    notesArea.value = row.internal_notes || "";
    notesField.appendChild(notesArea);
    box.appendChild(notesField);

    var saveBtn = el("button", "btn btn-primary", "Save Changes");
    saveBtn.type = "button";
    saveBtn.style.width = "100%";
    var saveMsg = el("p", "admin-msg", "");
    saveBtn.addEventListener("click", async function () {
      saveBtn.disabled = true;
      saveMsg.textContent = "Saving...";
      saveMsg.className = "admin-msg";
      var { data: updated, error: updErr } = await client
        .from("submissions")
        .update({ status: statusSel.value, internal_notes: notesArea.value })
        .eq("id", row.id)
        .select("*")
        .single();
      saveBtn.disabled = false;
      if (updErr || !updated) {
        saveMsg.className = "admin-msg is-error";
        saveMsg.textContent = "Failed: " + ((updErr && updErr.message) || "Unknown error");
        return;
      }
      var idx = state.submissions.findIndex(function (r) { return r.id === updated.id; });
      if (idx !== -1) state.submissions[idx] = updated;
      updateBadges();
      renderDashboard();
      applySubmissionFilters();
      renderSubmissionDetail(updated);
      var msgEl = document.getElementById("submission-detail").querySelector(".admin-msg");
      if (msgEl) {
        msgEl.className = "admin-msg is-ok";
        msgEl.textContent = "Saved at " + formatDate(updated.updated_at);
      }
    });
    box.appendChild(saveBtn);
    box.appendChild(saveMsg);
  }

  function exportCsv() {
    var headers = [
      "ID", "Submitted At", "Updated At", "Status", "Form Type", "Source Page",
      "Program", "Full Name", "Email", "Phone", "Company", "Answers (JSON)",
      "Consent Version", "Consent Text", "Internal Notes"
    ];
    var rows = [headers.map(safeCsvCell).join(",")];
    state.filteredSubmissions.forEach(function (r) {
      rows.push([
        r.id, r.submitted_at, r.updated_at, r.status,
        TYPE_LABELS[r.submission_type] || r.submission_type, r.source_page,
        r.program_id ? (PROGRAM_LABELS[r.program_id] || r.program_id) : "",
        r.full_name, r.email, r.phone, r.company_name || "",
        JSON.stringify(r.answers || {}), r.consent_version, r.consent_text, r.internal_notes || ""
      ].map(safeCsvCell).join(","));
    });
    var blob = new Blob([rows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "lennon-briggs-submissions-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /* ---------------- 3. MANAGE GUIDES ---------------- */
  var guideEditorPanel = document.getElementById("guide-editor-panel");
  var currentEditingGuide = null;

  function openGuideEditor(guide) {
    currentEditingGuide = guide || null;
    guideEditorPanel.hidden = false;
    document.getElementById("guide-editor-heading").textContent = guide ? "Edit Guide: " + guide.title : "Upload New Guide";
    document.getElementById("guide-id").value = guide ? guide.id : "";
    document.getElementById("guide-title").value = guide ? guide.title : "";
    document.getElementById("guide-category").value = guide ? guide.category : "Startup & Compliance";
    document.getElementById("guide-status").value = guide ? guide.status : "draft";
    document.getElementById("guide-short").value = guide ? guide.short_description : "";
    document.getElementById("guide-detailed").value = guide ? guide.detailed_description : "";
    document.getElementById("guide-contents").value = guide && Array.isArray(guide.contents) ? guide.contents.join("\n") : "";
    document.getElementById("guide-price").value = guide ? (Number(guide.original_price_cents || 0) / 100).toFixed(2) : "47.00";
    document.getElementById("guide-discount").value = guide && guide.discounted_price_cents !== null ? (Number(guide.discounted_price_cents) / 100).toFixed(2) : "";
    document.getElementById("guide-is-free").checked = Boolean(guide && guide.is_free);
    document.getElementById("guide-is-featured").checked = Boolean(guide && guide.is_featured);

    document.getElementById("guide-cover-file").value = "";
    document.getElementById("guide-preview-file").value = "";
    document.getElementById("guide-full-file").value = "";
    document.getElementById("guide-cover-existing").textContent = guide && guide.cover_image_path ? "Current: " + guide.cover_image_path : "";
    document.getElementById("guide-preview-existing").textContent = guide && guide.preview_pdf_path ? "Current: " + guide.preview_pdf_path : "";
    document.getElementById("guide-full-existing").textContent = guide && guide.full_pdf_path ? "Current: " + guide.full_pdf_path : "";
    document.getElementById("guide-save-msg").textContent = "";

    updateLivePreview();
    guideEditorPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function updateLivePreview() {
    var title = document.getElementById("guide-title").value.trim() || "Untitled Guide";
    var cat = document.getElementById("guide-category").value;
    var shortDesc = document.getElementById("guide-short").value.trim() || "Your short description will appear here.";
    var isFree = document.getElementById("guide-is-free").checked;
    var orig = parseFloat(document.getElementById("guide-price").value || "0") || 0;
    var discRaw = document.getElementById("guide-discount").value;
    var disc = discRaw !== "" ? parseFloat(discRaw) : null;

    document.getElementById("live-preview-cat").textContent = cat;
    document.getElementById("live-preview-title").textContent = title;
    document.getElementById("live-preview-short").textContent = shortDesc;

    var priceEl = document.getElementById("live-preview-price");
    priceEl.innerHTML = "";
    if (isFree) {
      priceEl.appendChild(el("strong", null, "Free"));
    } else if (disc !== null && !isNaN(disc) && disc < orig) {
      priceEl.appendChild(el("strong", null, "$" + disc.toFixed(2)));
      priceEl.appendChild(el("del", null, "$" + orig.toFixed(2)));
    } else {
      priceEl.appendChild(el("strong", null, "$" + orig.toFixed(2)));
    }

    var contentsEl = document.getElementById("live-preview-contents");
    contentsEl.innerHTML = "";
    document.getElementById("guide-contents").value
      .split(/\r?\n/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean)
      .slice(0, 6)
      .forEach(function (item) {
        contentsEl.appendChild(el("li", null, item));
      });

    var coverFile = document.getElementById("guide-cover-file").files[0];
    var coverWrap = document.getElementById("live-preview-cover");
    if (coverFile) {
      var reader = new FileReader();
      reader.onload = function (ev) {
        coverWrap.innerHTML = "";
        var img = document.createElement("img");
        img.src = ev.target.result;
        img.alt = title;
        coverWrap.appendChild(img);
      };
      reader.readAsDataURL(coverFile);
    } else if (currentEditingGuide && currentEditingGuide.cover_image_url) {
      coverWrap.innerHTML = "";
      var existingImg = document.createElement("img");
      existingImg.src = currentEditingGuide.cover_image_url;
      existingImg.alt = title;
      coverWrap.appendChild(existingImg);
    } else {
      coverWrap.textContent = "No cover selected";
    }
  }

  async function uploadGuideAsset(bucket, path, file) {
    var { error } = await client.storage.from(bucket).upload(path, file, {
      cacheControl: "3600",
      upsert: true,
      contentType: file.type || undefined
    });
    if (error) throw error;
    if (bucket === "guide-files") return { path: path, url: "" };
    var { data: pub } = client.storage.from(bucket).getPublicUrl(path);
    return { path: path, url: pub ? pub.publicUrl : "" };
  }

  document.getElementById("guide-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var msgEl = document.getElementById("guide-save-msg");
    var saveBtn = document.getElementById("save-guide-btn");
    msgEl.className = "admin-msg";
    msgEl.textContent = "Uploading & saving...";
    saveBtn.disabled = true;

    try {
      var guideId = document.getElementById("guide-id").value.trim();
      var title = document.getElementById("guide-title").value.trim();
      var isFree = document.getElementById("guide-is-free").checked;
      var origCents = isFree ? 0 : Math.round((parseFloat(document.getElementById("guide-price").value || "0") || 0) * 100);
      var discVal = document.getElementById("guide-discount").value.trim();
      var discCents = !isFree && discVal !== "" ? Math.round(parseFloat(discVal) * 100) : null;
      var contentsArr = document.getElementById("guide-contents").value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
      var slug = currentEditingGuide ? currentEditingGuide.slug : slugify(title) + "-" + Math.random().toString(36).slice(2, 6);

      var coverPath = currentEditingGuide ? currentEditingGuide.cover_image_path : "";
      var coverUrl = currentEditingGuide ? currentEditingGuide.cover_image_url : "";
      var previewPath = currentEditingGuide ? currentEditingGuide.preview_pdf_path : "";
      var previewUrl = currentEditingGuide ? currentEditingGuide.preview_pdf_url : "";
      var fullPath = currentEditingGuide ? currentEditingGuide.full_pdf_path : "";

      var coverFile = document.getElementById("guide-cover-file").files[0];
      if (coverFile) {
        var extC = coverFile.name.split(".").pop().toLowerCase() || "jpg";
        var upC = await uploadGuideAsset("guide-covers", slug + "/cover-" + Date.now() + "." + extC, coverFile);
        coverPath = upC.path;
        coverUrl = upC.url;
      }

      var previewFile = document.getElementById("guide-preview-file").files[0];
      if (previewFile) {
        var upP = await uploadGuideAsset("guide-previews", slug + "/preview-" + Date.now() + ".pdf", previewFile);
        previewPath = upP.path;
        previewUrl = upP.url;
      }

      var fullFile = document.getElementById("guide-full-file").files[0];
      if (fullFile) {
        var upF = await uploadGuideAsset("guide-files", slug + "/full-" + Date.now() + ".pdf", fullFile);
        fullPath = upF.path;
      }

      var record = {
        slug: slug,
        title: title,
        short_description: document.getElementById("guide-short").value.trim(),
        detailed_description: document.getElementById("guide-detailed").value.trim(),
        category: document.getElementById("guide-category").value,
        contents: contentsArr,
        original_price_cents: origCents,
        discounted_price_cents: discCents,
        is_free: isFree,
        cover_image_path: coverPath,
        cover_image_url: coverUrl,
        preview_pdf_path: previewPath,
        preview_pdf_url: previewUrl,
        full_pdf_path: fullPath,
        is_featured: document.getElementById("guide-is-featured").checked,
        status: document.getElementById("guide-status").value,
        created_by: state.session.user.id
      };

      var dbRes = guideId
        ? await client.from("guides").update(record).eq("id", guideId).select("*").single()
        : await client.from("guides").insert(record).select("*").single();

      if (dbRes.error) throw dbRes.error;

      msgEl.className = "admin-msg is-ok";
      msgEl.textContent = "Guide saved successfully.";
      await refreshAllData();
      if (!guideId) openGuideEditor(dbRes.data);
    } catch (err) {
      msgEl.className = "admin-msg is-error";
      msgEl.textContent = (err && err.message) || "Failed to save guide.";
    } finally {
      saveBtn.disabled = false;
    }
  });

  function renderGuidesTable() {
    var tbody = document.getElementById("guides-tbody");
    tbody.innerHTML = "";
    if (!state.guides.length) {
      var trE = document.createElement("tr");
      var tdE = el("td", null, "No guides uploaded yet. Click 'Upload New Guide' to add your first digital product.");
      tdE.colSpan = 6;
      trE.appendChild(tdE);
      tbody.appendChild(trE);
      return;
    }

    state.guides.forEach(function (g) {
      var tr = document.createElement("tr");
      var tdTitle = document.createElement("td");
      tdTitle.appendChild(el("strong", null, g.title));
      if (g.is_featured) {
        tdTitle.appendChild(document.createTextNode(" "));
        tdTitle.appendChild(el("span", "status-pill pill-Contacted", "Featured"));
      }
      tdTitle.appendChild(document.createElement("br"));
      tdTitle.appendChild(el("span", "small", "/" + g.slug));

      var tdCat = el("td", null, g.category);
      var effPrice = g.discounted_price_cents !== null && g.discounted_price_cents < g.original_price_cents
        ? formatMoney(g.discounted_price_cents, g.is_free) + " (was " + formatMoney(g.original_price_cents, false) + ")"
        : formatMoney(g.original_price_cents, g.is_free);
      var tdPrice = el("td", null, effPrice);

      var tdStatus = document.createElement("td");
      tdStatus.appendChild(el("span", "status-pill pill-" + g.status, g.status));

      var tdFiles = document.createElement("td");
      var docLinks = el("div", "btn-row-sm");
      if (g.cover_image_url) {
        var coverA = el("a", "btn btn-sm btn-ghost", "Cover");
        coverA.href = g.cover_image_url;
        coverA.target = "_blank";
        coverA.rel = "noopener";
        docLinks.appendChild(coverA);
      }
      if (g.preview_pdf_url) {
        var prevA = el("a", "btn btn-sm btn-ghost", "Preview PDF");
        prevA.href = g.preview_pdf_url;
        prevA.target = "_blank";
        prevA.rel = "noopener";
        docLinks.appendChild(prevA);
      }
      if (g.full_pdf_path) {
        var fullBtn = el("button", "btn btn-sm btn-ghost", "Full PDF");
        fullBtn.type = "button";
        fullBtn.addEventListener("click", async function () {
          fullBtn.disabled = true;
          fullBtn.textContent = "Loading...";
          try {
            var res = await fetch(sbConfig.guideDownloadEndpoint, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                apikey: sbConfig.publishableKey,
                Authorization: "Bearer " + state.session.access_token
              },
              body: JSON.stringify({ guide_id: g.id })
            });
            var data = await res.json();
            if (res.ok && data.ok && data.signed_url) {
              window.open(data.signed_url, "_blank", "noopener");
            }
          } finally {
            fullBtn.disabled = false;
            fullBtn.textContent = "Full PDF";
          }
        });
        docLinks.appendChild(fullBtn);
      }
      if (!g.cover_image_url && !g.preview_pdf_url && !g.full_pdf_path) {
        docLinks.appendChild(el("span", "small", "No documents uploaded"));
      }
      tdFiles.appendChild(docLinks);

      var tdActions = document.createElement("td");
      var rowBtns = el("div", "btn-row-sm");

      var editBtn = el("button", "btn btn-sm btn-ghost", "Edit");
      editBtn.type = "button";
      editBtn.addEventListener("click", function () { openGuideEditor(g); });

      var togglePubBtn = el("button", "btn btn-sm btn-primary", g.status === "published" ? "Unpublish" : "Publish");
      togglePubBtn.type = "button";
      togglePubBtn.addEventListener("click", async function () {
        var nextStatus = g.status === "published" ? "draft" : "published";
        await client.from("guides").update({ status: nextStatus }).eq("id", g.id);
        await refreshAllData();
      });

      var archBtn = el("button", "btn btn-sm btn-ghost", "Archive");
      archBtn.type = "button";
      archBtn.addEventListener("click", async function () {
        await client.from("guides").update({ status: "archived" }).eq("id", g.id);
        await refreshAllData();
      });

      rowBtns.appendChild(editBtn);
      rowBtns.appendChild(togglePubBtn);
      if (g.status !== "archived") rowBtns.appendChild(archBtn);
      tdActions.appendChild(rowBtns);

      tr.appendChild(tdTitle);
      tr.appendChild(tdCat);
      tr.appendChild(tdPrice);
      tr.appendChild(tdStatus);
      tr.appendChild(tdFiles);
      tr.appendChild(tdActions);
      tbody.appendChild(tr);
    });
  }

  /* ---------------- 4. ORDERS ---------------- */
  function applyOrderFilters() {
    var q = document.getElementById("order-search").value.trim().toLowerCase();
    var st = document.getElementById("order-status-filter").value;

    state.filteredOrders = state.orders.filter(function (o) {
      if (st && o.payment_status !== st) return false;
      if (q) {
        var hay = [o.order_code, o.customer_name, o.customer_email, o.instagram_handle || ""].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    renderOrdersTable();
    if (state.selectedOrderId) {
      var m = state.filteredOrders.find(function (o) { return o.id === state.selectedOrderId; });
      if (m) renderOrderDetail(m);
    }
  }

  function renderOrdersTable() {
    var tbody = document.getElementById("orders-tbody");
    tbody.innerHTML = "";
    if (!state.filteredOrders.length) {
      var trE = document.createElement("tr");
      var tdE = el("td", null, "No orders found.");
      tdE.colSpan = 4;
      trE.appendChild(tdE);
      tbody.appendChild(trE);
      return;
    }

    state.filteredOrders.forEach(function (o) {
      var tr = document.createElement("tr");
      tr.className = "is-clickable" + (o.id === state.selectedOrderId ? " is-selected" : "");
      tr.addEventListener("click", function () {
        state.selectedOrderId = o.id;
        renderOrdersTable();
        renderOrderDetail(o);
      });

      var tdCode = el("td", null, o.order_code);
      var tdCust = document.createElement("td");
      tdCust.appendChild(el("strong", null, o.customer_name));
      tdCust.appendChild(document.createElement("br"));
      tdCust.appendChild(el("span", "small", o.customer_email));

      var tdGuide = document.createElement("td");
      tdGuide.appendChild(el("div", null, (o.guides && o.guides.title) || "Guide"));
      tdGuide.appendChild(el("span", "small", formatMoney(o.amount_cents, o.amount_cents === 0)));

      var tdSt = document.createElement("td");
      tdSt.appendChild(el("span", "status-pill pill-" + o.payment_status, o.payment_status.replace(/_/g, " ")));

      tr.appendChild(tdCode);
      tr.appendChild(tdCust);
      tr.appendChild(tdGuide);
      tr.appendChild(tdSt);
      tbody.appendChild(tr);
    });
  }

  function renderOrderDetail(o) {
    var box = document.getElementById("order-detail");
    box.innerHTML = "";
    box.appendChild(el("h2", null, "Order " + o.order_code));
    box.appendChild(el("p", "small", "Created: " + formatDate(o.created_at)));

    var dl = el("dl", "meta-grid");
    [
      ["Customer", o.customer_name],
      ["Email", o.customer_email],
      ["Phone", o.customer_phone || "—"],
      ["Instagram", o.instagram_handle || "—"],
      ["Guide", (o.guides && o.guides.title) || o.guide_id],
      ["Amount", formatMoney(o.amount_cents, o.amount_cents === 0)],
      ["Status", o.payment_status],
      ["Verified At", formatDate(o.verified_at)]
    ].forEach(function (p) {
      dl.appendChild(el("dt", null, p[0]));
      dl.appendChild(el("dd", null, p[1]));
    });
    box.appendChild(dl);

    if (o.purchase_message) {
      var msgBox = el("div", "consent-box");
      msgBox.appendChild(el("strong", null, "Purchase Message: "));
      msgBox.appendChild(document.createTextNode(o.purchase_message));
      box.appendChild(msgBox);
    }

    var notesField = el("div", "admin-field");
    notesField.style.marginBottom = "12px";
    notesField.appendChild(el("label", null, "Verification Notes"));
    var notesInput = document.createElement("textarea");
    notesInput.rows = 3;
    notesInput.value = o.admin_notes || "";
    notesField.appendChild(notesInput);
    box.appendChild(notesField);

    var btnRow = el("div", "btn-row-sm");
    var approveBtn = el("button", "btn btn-primary", "Approve Payment & Grant Access");
    approveBtn.type = "button";
    var rejectBtn = el("button", "btn btn-ghost", "Reject");
    rejectBtn.type = "button";
    var statusMsg = el("p", "admin-msg", "");

    async function handleOrderAction(action) {
      approveBtn.disabled = true;
      rejectBtn.disabled = true;
      statusMsg.className = "admin-msg";
      statusMsg.textContent = "Processing...";
      try {
        var res = await fetch(sbConfig.approveOrderEndpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: sbConfig.publishableKey,
            Authorization: "Bearer " + state.session.access_token
          },
          body: JSON.stringify({
            order_id: o.id,
            action: action,
            admin_notes: notesInput.value
          })
        });
        var data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || "Action failed");
        await refreshAllData();
        var refreshed = state.orders.find(function (x) { return x.id === o.id; });
        if (refreshed) renderOrderDetail(refreshed);
      } catch (err) {
        statusMsg.className = "admin-msg is-error";
        statusMsg.textContent = (err && err.message) || "Failed to update order.";
      } finally {
        approveBtn.disabled = false;
        rejectBtn.disabled = false;
      }
    }

    approveBtn.addEventListener("click", function () { handleOrderAction("approve"); });
    rejectBtn.addEventListener("click", function () { handleOrderAction("reject"); });
    btnRow.appendChild(approveBtn);
    btnRow.appendChild(rejectBtn);
    box.appendChild(btnRow);
    box.appendChild(statusMsg);
  }

  /* ---------------- 5. CUSTOMERS ---------------- */
  function renderCustomers() {
    var tbody = document.getElementById("customers-tbody");
    tbody.innerHTML = "";
    if (!state.accessRows.length) {
      var trE = document.createElement("tr");
      var tdE = el("td", null, "No approved customers yet.");
      tdE.colSpan = 4;
      trE.appendChild(tdE);
      tbody.appendChild(trE);
      return;
    }

    var byEmail = {};
    state.accessRows.forEach(function (a) {
      var em = a.customer_email.toLowerCase();
      if (!byEmail[em]) byEmail[em] = { email: em, guides: [], latest: a.granted_at };
      byEmail[em].guides.push((a.guides && a.guides.title) || a.guide_id);
      if (new Date(a.granted_at) > new Date(byEmail[em].latest)) byEmail[em].latest = a.granted_at;
    });

    Object.keys(byEmail).forEach(function (em) {
      var cust = byEmail[em];
      var matchOrder = state.orders.find(function (o) { return o.customer_email.toLowerCase() === em; });
      var tr = document.createElement("tr");
      tr.appendChild(el("td", null, cust.email));
      tr.appendChild(el("td", null, matchOrder ? matchOrder.customer_name : "—"));
      tr.appendChild(el("td", null, cust.guides.join(", ")));
      tr.appendChild(el("td", null, formatDate(cust.latest)));
      tbody.appendChild(tr);
    });
  }

  /* ---------------- 6. COMMUNITY ---------------- */
  function renderCommunity() {
    var tbody = document.getElementById("community-tbody");
    tbody.innerHTML = "";
    var rows = state.submissions.filter(function (s) {
      return s.program_id === "community" || s.program_id === "mentorship" ||
        (s.answers && (s.answers.interest === "community" || s.answers.interest === "mentorship"));
    });

    if (!rows.length) {
      var trE = document.createElement("tr");
      var tdE = el("td", null, "No Community or Mentorship inquiries yet.");
      tdE.colSpan = 5;
      trE.appendChild(tdE);
      tbody.appendChild(trE);
      return;
    }

    rows.forEach(function (s) {
      var tr = document.createElement("tr");
      tr.appendChild(el("td", null, formatDate(s.submitted_at)));
      tr.appendChild(el("td", null, s.full_name + " (" + s.email + ")"));
      tr.appendChild(el("td", null, PROGRAM_LABELS[s.program_id] || (s.answers && s.answers.interest) || "Community"));
      var tdSt = document.createElement("td");
      tdSt.appendChild(el("span", "status-pill pill-" + s.status.replace(/\s+/g, ""), s.status));
      tr.appendChild(tdSt);
      var tdAct = document.createElement("td");
      var btn = el("button", "btn btn-sm btn-ghost", "Open");
      btn.type = "button";
      btn.addEventListener("click", function () {
        state.selectedSubmissionId = s.id;
        switchSection("submissions");
        applySubmissionFilters();
        renderSubmissionDetail(s);
      });
      tdAct.appendChild(btn);
      tr.appendChild(tdAct);
      tbody.appendChild(tr);
    });
  }

  /* ---------------- 7. ANALYTICS ---------------- */
  function renderAnalytics() {
    var wrap = document.getElementById("analytics-grid");
    wrap.innerHTML = "";

    var byType = {};
    state.submissions.forEach(function (s) {
      var lbl = TYPE_LABELS[s.submission_type] || s.submission_type;
      byType[lbl] = (byType[lbl] || 0) + 1;
    });

    var card1 = el("div", "panel-card");
    var h1 = el("div", "panel-head");
    h1.appendChild(el("h2", null, "Submissions by Form Type"));
    card1.appendChild(h1);
    Object.keys(byType).forEach(function (k) {
      var r = el("div", "answer-row");
      r.appendChild(el("strong", null, k));
      r.appendChild(el("span", null, byType[k] + " submissions"));
      card1.appendChild(r);
    });
    if (!Object.keys(byType).length) card1.appendChild(el("p", "small", "No submissions recorded yet."));

    var card2 = el("div", "panel-card");
    var h2 = el("div", "panel-head");
    h2.appendChild(el("h2", null, "Orders & Revenue by Guide"));
    card2.appendChild(h2);
    var byGuide = {};
    state.orders.forEach(function (o) {
      var title = (o.guides && o.guides.title) || "Unknown Guide";
      if (!byGuide[title]) byGuide[title] = { count: 0, approved: 0, cents: 0 };
      byGuide[title].count += 1;
      if (o.payment_status === "approved") {
        byGuide[title].approved += 1;
        byGuide[title].cents += Number(o.amount_cents || 0);
      }
    });
    Object.keys(byGuide).forEach(function (t) {
      var g = byGuide[t];
      var r = el("div", "answer-row");
      r.appendChild(el("strong", null, t));
      r.appendChild(el("span", null, g.approved + " approved / " + g.count + " total · $" + (g.cents / 100).toFixed(2)));
      card2.appendChild(r);
    });
    if (!Object.keys(byGuide).length) card2.appendChild(el("p", "small", "No guide orders recorded yet."));

    wrap.appendChild(card1);
    wrap.appendChild(card2);
  }

  /* ---------------- 8. SETTINGS ---------------- */
  function renderSettings() {
    var admList = document.getElementById("settings-admins-list");
    admList.innerHTML = "";
    state.adminUsers.forEach(function (a) {
      var r = el("div", "answer-row");
      r.appendChild(el("strong", null, a.role.toUpperCase()));
      r.appendChild(el("span", null, a.email + " (Added " + formatDate(a.created_at) + ")"));
      admList.appendChild(r);
    });

    var info = document.getElementById("settings-platform-info");
    info.innerHTML = "";
    [
      ["Supabase Project", sbConfig.url],
      ["Instagram Handle", S.handle || "@lennonhauls"],
      ["Instagram URL", (S.social && S.social.instagram) || "—"],
      ["Consent Version", sbConfig.consentVersion || "2026-12-v1"]
    ].forEach(function (p) {
      info.appendChild(el("dt", null, p[0]));
      info.appendChild(el("dd", null, p[1]));
    });
  }

  /* ---------------- EVENT WIRING ---------------- */
  document.getElementById("admin-login-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var errEl = document.getElementById("login-error");
    var btn = document.getElementById("login-submit-btn");
    errEl.textContent = "";
    errEl.className = "admin-msg";
    btn.disabled = true;
    btn.textContent = "Signing in...";

    var email = document.getElementById("login-email").value.trim();
    var password = document.getElementById("login-password").value;
    var { data, error } = await client.auth.signInWithPassword({ email: email, password: password });
    btn.disabled = false;
    btn.textContent = "Sign In";

    if (error || !data.session) {
      errEl.className = "admin-msg is-error";
      errEl.textContent = (error && error.message) || "Invalid email or password.";
      return;
    }
    await verifyAdminAndLoad(data.session);
  });

  async function signOut() {
    await client.auth.signOut();
    state.session = null;
    state.adminRow = null;
    showAuthScreen("login");
  }

  document.getElementById("admin-logout-btn").addEventListener("click", signOut);
  document.getElementById("denied-logout-btn").addEventListener("click", signOut);
  document.getElementById("mobile-menu-btn").addEventListener("click", function () {
    sidebarEl.classList.toggle("is-open");
  });
  document.getElementById("global-refresh-btn").addEventListener("click", refreshAllData);
  document.getElementById("export-csv-btn").addEventListener("click", exportCsv);

  document.querySelectorAll(".dash-nav-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      switchSection(btn.getAttribute("data-section"));
    });
  });

  document.querySelectorAll("[data-jump]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      switchSection(btn.getAttribute("data-jump"));
    });
  });

  document.getElementById("topbar-new-guide-btn").addEventListener("click", function () {
    switchSection("guides");
    openGuideEditor(null);
  });
  document.getElementById("new-guide-btn").addEventListener("click", function () { openGuideEditor(null); });
  document.getElementById("close-guide-editor-btn").addEventListener("click", function () {
    guideEditorPanel.hidden = true;
  });

  ["guide-title", "guide-category", "guide-short", "guide-contents", "guide-price", "guide-discount", "guide-is-free", "guide-cover-file"].forEach(function (id) {
    var node = document.getElementById(id);
    node.addEventListener("input", updateLivePreview);
    node.addEventListener("change", updateLivePreview);
  });

  ["filter-search", "filter-type", "filter-program", "filter-status", "filter-date-from", "filter-date-to"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", applySubmissionFilters);
    document.getElementById(id).addEventListener("change", applySubmissionFilters);
  });

  ["order-search", "order-status-filter"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", applyOrderFilters);
    document.getElementById(id).addEventListener("change", applyOrderFilters);
  });

  client.auth.getSession().then(function (res) {
    verifyAdminAndLoad(res.data && res.data.session);
  });
})();
