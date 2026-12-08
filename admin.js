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

  var loginSection = document.getElementById("admin-login-section");
  var deniedSection = document.getElementById("admin-denied-section");
  var dashSection = document.getElementById("admin-dashboard-section");
  var userBar = document.getElementById("admin-user-bar");
  var userEmailEl = document.getElementById("admin-user-email");

  var allSubmissions = [];
  var filteredSubmissions = [];
  var selectedId = null;

  function formatDate(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString(undefined, {
      year: "numeric", month: "short", day: "numeric",
      hour: "numeric", minute: "2-digit"
    });
  }

  function safeCsvCell(val) {
    var str = val === null || val === undefined ? "" : String(val);
    if (/^[=+\-@\t\r]/.test(str)) {
      str = "'" + str;
    }
    return '"' + str.replace(/"/g, '""') + '"';
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function showSection(mode) {
    loginSection.hidden = mode !== "login";
    deniedSection.hidden = mode !== "denied";
    dashSection.hidden = mode !== "dashboard";
    userBar.hidden = mode !== "dashboard";
  }

  async function verifyAdminAndLoad(session) {
    if (!session || !session.user) {
      showSection("login");
      return;
    }

    var { data: adminRow, error: adminErr } = await client
      .from("admin_users")
      .select("user_id, email, role")
      .eq("user_id", session.user.id)
      .maybeSingle();

    if (adminErr || !adminRow) {
      showSection("denied");
      return;
    }

    userEmailEl.textContent = adminRow.email || session.user.email || "";
    showSection("dashboard");
    await loadSubmissions();
  }

  async function loadSubmissions() {
    var { data, error } = await client
      .from("submissions")
      .select("*")
      .order("submitted_at", { ascending: false });

    if (error) {
      document.getElementById("admin-stats").textContent = "Error loading submissions: " + error.message;
      return;
    }

    allSubmissions = data || [];
    applyFilters();
  }

  function applyFilters() {
    var q = document.getElementById("filter-search").value.trim().toLowerCase();
    var typeFilter = document.getElementById("filter-type").value;
    var progFilter = document.getElementById("filter-program").value;
    var statusFilter = document.getElementById("filter-status").value;
    var dateFrom = document.getElementById("filter-date-from").value;
    var dateTo = document.getElementById("filter-date-to").value;

    filteredSubmissions = allSubmissions.filter(function (row) {
      if (typeFilter && row.submission_type !== typeFilter) return false;
      if (progFilter && row.program_id !== progFilter) return false;
      if (statusFilter && row.status !== statusFilter) return false;
      if (dateFrom) {
        var fromMs = new Date(dateFrom + "T00:00:00").getTime();
        if (new Date(row.submitted_at).getTime() < fromMs) return false;
      }
      if (dateTo) {
        var toMs = new Date(dateTo + "T23:59:59.999").getTime();
        if (new Date(row.submitted_at).getTime() > toMs) return false;
      }
      if (q) {
        var hay = [
          row.id,
          row.full_name,
          row.email,
          row.phone,
          row.company_name || ""
        ].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    renderStats();
    renderTable();
    if (selectedId) {
      var match = filteredSubmissions.find(function (r) { return r.id === selectedId; });
      if (match) renderDetail(match);
    }
  }

  function renderStats() {
    var statsEl = document.getElementById("admin-stats");
    var newCount = filteredSubmissions.filter(function (r) { return r.status === "New"; }).length;
    statsEl.textContent = "Showing " + filteredSubmissions.length + " of " + allSubmissions.length + " submissions · " + newCount + " New";
  }

  function renderTable() {
    var tbody = document.getElementById("submissions-tbody");
    tbody.innerHTML = "";

    if (!filteredSubmissions.length) {
      var trEmpty = document.createElement("tr");
      var tdEmpty = el("td", null, "No matching submissions found.");
      tdEmpty.colSpan = 4;
      tdEmpty.style.color = "var(--text-2)";
      trEmpty.appendChild(tdEmpty);
      tbody.appendChild(trEmpty);
      return;
    }

    filteredSubmissions.forEach(function (row) {
      var tr = document.createElement("tr");
      if (row.id === selectedId) tr.classList.add("is-selected");
      tr.addEventListener("click", function () {
        selectedId = row.id;
        renderTable();
        renderDetail(row);
      });

      var tdDate = el("td", null, formatDate(row.submitted_at));

      var tdPerson = document.createElement("td");
      tdPerson.appendChild(el("strong", null, row.full_name));
      tdPerson.appendChild(document.createElement("br"));
      var subLine = row.email + (row.company_name ? " · " + row.company_name : "");
      tdPerson.appendChild(el("span", "small", subLine));

      var tdType = document.createElement("td");
      tdType.appendChild(el("div", null, TYPE_LABELS[row.submission_type] || row.submission_type));
      if (row.program_id) {
        tdType.appendChild(el("span", "small", PROGRAM_LABELS[row.program_id] || row.program_id));
      }

      var tdStatus = document.createElement("td");
      var pill = el("span", "status-pill status-" + row.status.replace(/\s+/g, ""), row.status);
      tdStatus.appendChild(pill);

      tr.appendChild(tdDate);
      tr.appendChild(tdPerson);
      tr.appendChild(tdType);
      tr.appendChild(tdStatus);
      tbody.appendChild(tr);
    });
  }

  function renderDetail(row) {
    var box = document.getElementById("submission-detail");
    box.innerHTML = "";

    box.appendChild(el("h2", null, row.full_name));
    box.appendChild(el("p", "small", "ID: " + row.id));

    var dl = document.createElement("dl");
    dl.className = "admin-meta-grid";
    var metaItems = [
      ["Form Type", TYPE_LABELS[row.submission_type] || row.submission_type],
      ["Program", row.program_id ? (PROGRAM_LABELS[row.program_id] || row.program_id) : "—"],
      ["Email", row.email],
      ["Phone", row.phone],
      ["Company", row.company_name || "—"],
      ["Source Page", row.source_page || "—"],
      ["Submitted", formatDate(row.submitted_at)],
      ["Last Updated", formatDate(row.updated_at)]
    ];
    metaItems.forEach(function (pair) {
      dl.appendChild(el("dt", null, pair[0]));
      dl.appendChild(el("dd", null, pair[1]));
    });
    box.appendChild(dl);

    var ansWrap = document.createElement("div");
    ansWrap.className = "admin-answers";
    ansWrap.appendChild(el("h3", null, "Submitted Answers"));
    var answers = row.answers || {};
    var keys = Object.keys(answers);
    if (!keys.length) {
      ansWrap.appendChild(el("p", "small", "No additional form fields."));
    } else {
      keys.forEach(function (k) {
        var r = document.createElement("div");
        r.className = "answer-row";
        r.appendChild(el("strong", null, FIELD_LABELS[k] || k.replace(/_/g, " ")));
        r.appendChild(el("span", null, answers[k]));
        ansWrap.appendChild(r);
      });
    }
    box.appendChild(ansWrap);

    var consentBox = document.createElement("div");
    consentBox.className = "consent-box";
    consentBox.appendChild(el("strong", null, "Consent (" + row.consent_version + "): "));
    consentBox.appendChild(document.createTextNode(row.consent_text));
    box.appendChild(consentBox);

    var statusWrap = document.createElement("div");
    statusWrap.className = "admin-field";
    statusWrap.style.marginBottom = "12px";
    var statusLabel = el("label", null, "Status");
    statusLabel.setAttribute("for", "detail-status");
    var statusSelect = document.createElement("select");
    statusSelect.id = "detail-status";
    ["New", "Contacted", "In Progress", "Closed", "Spam"].forEach(function (st) {
      var opt = document.createElement("option");
      opt.value = st;
      opt.textContent = st;
      if (row.status === st) opt.selected = true;
      statusSelect.appendChild(opt);
    });
    statusWrap.appendChild(statusLabel);
    statusWrap.appendChild(statusSelect);
    box.appendChild(statusWrap);

    var notesWrap = document.createElement("div");
    notesWrap.className = "admin-field";
    notesWrap.style.marginBottom = "14px";
    var notesLabel = el("label", null, "Internal Notes");
    notesLabel.setAttribute("for", "detail-notes");
    var notesArea = document.createElement("textarea");
    notesArea.id = "detail-notes";
    notesArea.rows = 4;
    notesArea.value = row.internal_notes || "";
    notesWrap.appendChild(notesLabel);
    notesWrap.appendChild(notesArea);
    box.appendChild(notesWrap);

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
        .update({
          status: statusSelect.value,
          internal_notes: notesArea.value
        })
        .eq("id", row.id)
        .select("*")
        .single();

      saveBtn.disabled = false;
      if (updErr || !updated) {
        saveMsg.className = "admin-msg is-error";
        saveMsg.textContent = "Failed to save: " + ((updErr && updErr.message) || "Unknown error");
        return;
      }

      var idx = allSubmissions.findIndex(function (r) { return r.id === updated.id; });
      if (idx !== -1) allSubmissions[idx] = updated;
      applyFilters();
      renderDetail(updated);
      var refreshedMsg = document.getElementById("submission-detail").querySelector(".admin-msg");
      if (refreshedMsg) {
        refreshedMsg.className = "admin-msg is-ok";
        refreshedMsg.textContent = "Saved at " + formatDate(updated.updated_at);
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
    filteredSubmissions.forEach(function (r) {
      rows.push([
        r.id,
        r.submitted_at,
        r.updated_at,
        r.status,
        TYPE_LABELS[r.submission_type] || r.submission_type,
        r.source_page,
        r.program_id ? (PROGRAM_LABELS[r.program_id] || r.program_id) : "",
        r.full_name,
        r.email,
        r.phone,
        r.company_name || "",
        JSON.stringify(r.answers || {}),
        r.consent_version,
        r.consent_text,
        r.internal_notes || ""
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
    selectedId = null;
    allSubmissions = [];
    filteredSubmissions = [];
    showSection("login");
  }

  document.getElementById("admin-logout-btn").addEventListener("click", signOut);
  document.getElementById("denied-logout-btn").addEventListener("click", signOut);
  document.getElementById("refresh-btn").addEventListener("click", loadSubmissions);
  document.getElementById("export-csv-btn").addEventListener("click", exportCsv);

  ["filter-search", "filter-type", "filter-program", "filter-status", "filter-date-from", "filter-date-to"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", applyFilters);
    document.getElementById(id).addEventListener("change", applyFilters);
  });

  client.auth.getSession().then(function (res) {
    verifyAdminAndLoad(res.data && res.data.session);
  });
})();
