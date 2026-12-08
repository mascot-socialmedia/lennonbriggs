import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const PROGRAM_IDS = new Set([
  "playbook",
  "strategyCall",
  "authorityLaunch",
  "mentorship",
  "community",
]);

const FORM_RULES: Record<
  string,
  {
    interests?: Set<string>;
    stages?: Set<string>;
    cdl?: Set<string>;
    authorityAge?: Set<string>;
    trailerTypes?: Set<string>;
    factoring?: Set<string>;
    applyingAs?: Set<string>;
    licenses?: Set<string>;
    experiences?: Set<string>;
    yesNo?: Set<string>;
    ownAuthority?: Set<string>;
    sources?: Set<string>;
  }
> = {
  "quick-contact": {
    interests: new Set(["start-company", "dispatch", "lease-on", "mentorship", "other"]),
  },
  "start-company": {
    stages: new Set([
      "just-researching",
      "have-truck-no-authority",
      "have-llc",
      "authority-pending",
      "authority-active",
    ]),
    cdl: new Set(["cdl", "non-cdl", "unsure"]),
  },
  dispatch: {
    authorityAge: new Set(["pending", "under-90-days", "90-days-1-year", "1-year-plus"]),
    cdl: new Set(["cdl", "non-cdl"]),
    trailerTypes: new Set([
      "Gooseneck flatbed",
      "Dovetail / ramps",
      "Deckover",
      "Bumper pull",
      "Car hauler (wedge)",
      "Other",
    ]),
    factoring: new Set(["yes", "no", "need-help"]),
  },
  "lease-on": {
    applyingAs: new Set(["owner-operator", "company-driver"]),
    licenses: new Set([
      "Class A CDL",
      "Class B CDL",
      "Regular license (non-CDL)",
      "CDL permit / in training",
    ]),
    experiences: new Set([
      "Less than 1 year",
      "1\u20132 years",
      "1-2 years",
      "2\u20135 years",
      "2-5 years",
      "5+ years",
    ]),
    yesNo: new Set(["yes", "no"]),
    ownAuthority: new Set(["no", "yes-active", "yes-pending"]),
  },
  contact: {
    interests: new Set([
      "start-company",
      "dispatch",
      "lease-on",
      "playbook",
      "strategyCall",
      "authorityLaunch",
      "mentorship",
      "community",
      "brand",
      "other",
    ]),
    sources: new Set([
      "TikTok",
      "Instagram",
      "Facebook",
      "Google",
      "Friend / referral",
      "Other",
    ]),
  },
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function cleanStr(val: unknown, maxLen = 500): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

function cleanOptionalInt(
  val: unknown,
  min: number,
  max: number,
  fieldLabel: string,
  errors: Record<string, string>
): number | null {
  if (val === undefined || val === null || val === "") return null;
  const n = typeof val === "number" ? val : Number(String(val).trim());
  if (!Number.isInteger(n) || n < min || n > max) {
    errors[fieldLabel] = `Must be a whole number between ${min} and ${max}.`;
    return null;
  }
  return n;
}

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return true;
  }
  const configured = (Deno.env.get("ALLOWED_ORIGINS") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (configured.length === 0) {
    // When ALLOWED_ORIGINS is not set yet, allow standard HTTPS origins during initial setup.
    return origin.startsWith("https://");
  }
  return configured.includes(origin);
}

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info",
    Vary: "Origin",
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  origin: string | null
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders(origin),
    },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");

  if (!isAllowedOrigin(origin)) {
    return jsonResponse({ ok: false, error: "Origin not allowed." }, 403, origin);
  }

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed." }, 405, origin);
  }

  let payload: Record<string, unknown>;
  try {
    const raw = await req.json();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return jsonResponse({ ok: false, error: "Invalid request payload." }, 400, origin);
    }
    payload = raw as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: "Malformed JSON body." }, 400, origin);
  }

  // Honeypot spam trap
  const honeypot = cleanStr(payload.website_url || payload._gotcha, 200);
  if (honeypot) {
    return jsonResponse({ ok: false, error: "Unable to process submission." }, 400, origin);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ ok: false, error: "Server configuration error." }, 500, origin);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Server-side rate limiting by hashed IP (max 10 submissions per 15 minutes)
  const rawIp =
    req.headers.get("cf-connecting-ip") ||
    (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  const rateSalt = Deno.env.get("RATE_LIMIT_SALT") || serviceRoleKey.slice(0, 24);
  const ipHash = await sha256Hex(`${rateSalt}:${rawIp}`);

  const windowStart = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { count: recentCount, error: rateErr } = await adminClient
    .from("submission_rate_limits")
    .select("id", { count: "exact", head: true })
    .eq("ip_hash", ipHash)
    .gte("created_at", windowStart);

  if (!rateErr && typeof recentCount === "number" && recentCount >= 10) {
    return jsonResponse(
      { ok: false, error: "Too many submissions from your connection. Please wait a few minutes and try again." },
      429,
      origin
    );
  }

  const submissionType = cleanStr(payload.submission_type, 40);
  const sourcePage = cleanStr(payload.source_page || "home", 64);
  const submissionToken = cleanStr(payload.submission_token, 64);

  if (!FORM_RULES[submissionType]) {
    return jsonResponse({ ok: false, error: "Unsupported form type." }, 400, origin);
  }
  if (!UUID_RE.test(submissionToken)) {
    return jsonResponse({ ok: false, error: "Invalid submission token." }, 400, origin);
  }

  // Record rate-limit hit for valid-shape attempts
  await adminClient.from("submission_rate_limits").insert({
    ip_hash: ipHash,
    submission_type: submissionType,
  });

  // Idempotency check: prevent duplicate rows on retries or double-clicks
  const { data: existingRow } = await adminClient
    .from("submissions")
    .select("id, submitted_at")
    .eq("submission_token", submissionToken)
    .maybeSingle();

  if (existingRow) {
    return jsonResponse(
      {
        ok: true,
        duplicate: true,
        submission_id: existingRow.id,
        submitted_at: existingRow.submitted_at,
      },
      200,
      origin
    );
  }

  const errors: Record<string, string> = {};
  const answersIn =
    payload.answers && typeof payload.answers === "object" && !Array.isArray(payload.answers)
      ? (payload.answers as Record<string, unknown>)
      : {};

  const fullName = cleanStr(payload.full_name, 160);
  const email = cleanStr(payload.email, 254);
  const phone = cleanStr(payload.phone, 40);
  const companyNameRaw = cleanStr(payload.company_name, 160);
  const consentGiven = payload.consent_given === true;
  const consentText = cleanStr(payload.consent_text, 1000);
  const consentVersion = cleanStr(payload.consent_version, 40);

  if (!fullName || fullName.length < 2) errors.name = "Please enter your full name.";
  if (!email || !EMAIL_RE.test(email)) errors.email = "Please enter a valid email address.";
  const phoneDigits = phone.replace(/\D/g, "");
  if (!phone || phoneDigits.length < 7 || phoneDigits.length > 15) {
    errors.phone = "Please enter a valid phone number.";
  }
  if (!consentGiven) errors.consent = "Please confirm consent before submitting.";
  if (!consentText || consentText.length < 10) errors.consent_text = "Consent wording is required.";
  if (!consentVersion) errors.consent_version = "Consent version is required.";

  let programId: string | null = cleanStr(payload.program_id, 40) || null;
  if (programId && !PROGRAM_IDS.has(programId)) {
    errors.program_id = "Invalid program selection.";
  }

  const sanitizedAnswers: Record<string, unknown> = {};
  let companyName: string | null = companyNameRaw || null;

  if (submissionType === "quick-contact") {
    const rules = FORM_RULES["quick-contact"];
    const interest = cleanStr(answersIn.interest, 60);
    const message = cleanStr(answersIn.message, 4000);
    if (!interest || !rules.interests!.has(interest)) {
      errors.interest = "Please select what you need help with.";
    } else {
      sanitizedAnswers.interest = interest;
      if (!programId && PROGRAM_IDS.has(interest)) programId = interest;
    }
    if (message) sanitizedAnswers.message = message;
  } else if (submissionType === "start-company") {
    const rules = FORM_RULES["start-company"];
    const state = cleanStr(answersIn.state, 80);
    const stage = cleanStr(answersIn.stage, 60);
    const cdl = cleanStr(answersIn.cdl, 40);
    const usdotMc = cleanStr(answersIn.usdot_mc, 80);
    const equipment = cleanStr(answersIn.equipment, 300);
    const message = cleanStr(answersIn.message, 4000);

    if (!state) errors.state = "Please enter your home state.";
    else sanitizedAnswers.state = state;

    if (!stage || !rules.stages!.has(stage)) errors.stage = "Please select your current business stage.";
    else sanitizedAnswers.stage = stage;

    if (!cdl || !rules.cdl!.has(cdl)) errors.cdl = "Please select your CDL status.";
    else sanitizedAnswers.cdl = cdl;

    if ((stage === "authority-pending" || stage === "authority-active") && usdotMc) {
      sanitizedAnswers.usdot_mc = usdotMc;
    }
    if (equipment) sanitizedAnswers.equipment = equipment;
    if (message) sanitizedAnswers.message = message;
  } else if (submissionType === "dispatch") {
    const rules = FORM_RULES.dispatch;
    const company = cleanStr(answersIn.company || companyNameRaw, 160);
    const mc = cleanStr(answersIn.mc, 60);
    const usdot = cleanStr(answersIn.usdot, 60);
    const authorityAge = cleanStr(answersIn.authority_age, 60);
    const cdl = cleanStr(answersIn.cdl, 40);
    const trailerType = cleanStr(answersIn.trailer_type, 80);
    const trailerLength = cleanOptionalInt(answersIn.trailer_length, 10, 53, "trailer_length", errors);
    const truck = cleanStr(answersIn.truck, 160);
    const maxPayload = cleanOptionalInt(answersIn.max_payload, 0, 200000, "max_payload", errors);
    const homeBase = cleanStr(answersIn.home_base, 120);
    const truckCount = cleanOptionalInt(answersIn.truck_count, 1, 500, "truck_count", errors);
    const lanes = cleanStr(answersIn.lanes, 2000);
    const factoring = cleanStr(answersIn.factoring, 40);

    if (!company) errors.company = "Please enter your company name.";
    else {
      companyName = company;
      sanitizedAnswers.company = company;
    }

    if (!usdot) errors.usdot = "Please enter your USDOT number.";
    else sanitizedAnswers.usdot = usdot;

    if (mc) sanitizedAnswers.mc = mc;

    if (!authorityAge || !rules.authorityAge!.has(authorityAge)) {
      errors.authority_age = "Please select your authority age.";
    } else {
      sanitizedAnswers.authority_age = authorityAge;
    }

    if (!cdl || !rules.cdl!.has(cdl)) errors.cdl = "Please select your CDL status.";
    else sanitizedAnswers.cdl = cdl;

    if (!trailerType || !rules.trailerTypes!.has(trailerType)) {
      errors.trailer_type = "Please select your trailer type.";
    } else {
      sanitizedAnswers.trailer_type = trailerType;
    }

    if (trailerLength !== null) sanitizedAnswers.trailer_length = trailerLength;
    if (truck) sanitizedAnswers.truck = truck;
    if (maxPayload !== null) sanitizedAnswers.max_payload = maxPayload;

    if (!homeBase) errors.home_base = "Please enter your home base.";
    else sanitizedAnswers.home_base = homeBase;

    if (truckCount !== null) sanitizedAnswers.truck_count = truckCount;
    if (lanes) sanitizedAnswers.lanes = lanes;
    if (factoring) {
      if (!rules.factoring!.has(factoring)) errors.factoring = "Invalid factoring selection.";
      else sanitizedAnswers.factoring = factoring;
    }
  } else if (submissionType === "lease-on") {
    const rules = FORM_RULES["lease-on"];
    const applyingAs = cleanStr(answersIn.applying_as, 40);
    const location = cleanStr(answersIn.location, 120);
    const license = cleanStr(answersIn.license, 80);
    const experience = cleanStr(answersIn.experience, 60);
    const medicalCard = cleanStr(answersIn.medical_card, 20);
    const message = cleanStr(answersIn.message, 4000);

    if (!applyingAs || !rules.applyingAs!.has(applyingAs)) {
      errors.applying_as = "Please select applicant type.";
    } else {
      sanitizedAnswers.applying_as = applyingAs;
    }

    if (!location) errors.location = "Please enter your city and state.";
    else sanitizedAnswers.location = location;

    if (!license || !rules.licenses!.has(license)) {
      errors.license = "Please select your license type.";
    } else {
      sanitizedAnswers.license = license;
    }

    if (!experience || !rules.experiences!.has(experience)) {
      errors.experience = "Please select your driving experience.";
    } else {
      sanitizedAnswers.experience = experience;
    }

    if (!medicalCard || !rules.yesNo!.has(medicalCard)) {
      errors.medical_card = "Please indicate whether your DOT medical card is current.";
    } else {
      sanitizedAnswers.medical_card = medicalCard;
    }

    // Only store owner-operator equipment & authority answers when applying as owner-operator
    if (applyingAs === "owner-operator") {
      const truck = cleanStr(answersIn.truck, 160);
      const trailer = cleanStr(answersIn.trailer, 160);
      const ownAuthority = cleanStr(answersIn.own_authority, 40);
      if (truck) sanitizedAnswers.truck = truck;
      if (trailer) sanitizedAnswers.trailer = trailer;
      if (ownAuthority) {
        if (!rules.ownAuthority!.has(ownAuthority)) {
          errors.own_authority = "Invalid authority status selection.";
        } else {
          sanitizedAnswers.own_authority = ownAuthority;
        }
      }
    }

    if (message) sanitizedAnswers.message = message;
  } else if (submissionType === "contact") {
    const rules = FORM_RULES.contact;
    const interest = cleanStr(answersIn.interest, 60);
    const usdotMc = cleanStr(answersIn.usdot_mc, 80);
    const message = cleanStr(answersIn.message, 4000);
    const source = cleanStr(answersIn.source, 60);

    if (!interest || !rules.interests!.has(interest)) {
      errors.interest = "Please select what you are interested in.";
    } else {
      sanitizedAnswers.interest = interest;
      if (!programId && PROGRAM_IDS.has(interest)) programId = interest;
    }

    if (usdotMc) sanitizedAnswers.usdot_mc = usdotMc;
    if (message) sanitizedAnswers.message = message;
    if (source) {
      if (!rules.sources!.has(source)) errors.source = "Invalid referral source.";
      else sanitizedAnswers.source = source;
    }
  }

  if (Object.keys(errors).length > 0) {
    return jsonResponse(
      {
        ok: false,
        error: "Please review the highlighted fields and try again.",
        fields: errors,
      },
      400,
      origin
    );
  }

  const { data: inserted, error: insertErr } = await adminClient
    .from("submissions")
    .insert({
      submission_token: submissionToken,
      submission_type: submissionType,
      source_page: sourcePage,
      program_id: programId,
      full_name: fullName,
      email,
      phone,
      company_name: companyName,
      answers: sanitizedAnswers,
      consent_given: true,
      consent_text: consentText,
      consent_version: consentVersion,
      status: "New",
      internal_notes: "",
    })
    .select("id, submitted_at")
    .single();

  if (insertErr || !inserted) {
    return jsonResponse(
      { ok: false, error: "Unable to save your submission right now. Please try again." },
      500,
      origin
    );
  }

  return jsonResponse(
    {
      ok: true,
      submission_id: inserted.id,
      submitted_at: inserted.submitted_at,
      program_id: programId,
    },
    201,
    origin
  );
});
