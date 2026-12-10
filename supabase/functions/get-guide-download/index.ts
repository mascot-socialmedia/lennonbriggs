import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info",
    Vary: "Origin",
  };
}

function jsonRes(body: Record<string, unknown>, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(origin) },
  });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (req.method !== "POST") return jsonRes({ ok: false, error: "Method not allowed." }, 405, origin);

  const authHeader = req.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return jsonRes({ ok: false, error: "Please sign in to download this guide." }, 401, origin);
  }
  const jwt = authHeader.slice(7).trim();

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userRes, error: userErr } = await adminClient.auth.getUser(jwt);
  if (userErr || !userRes?.user) {
    return jsonRes({ ok: false, error: "Unauthorized: invalid or expired session." }, 401, origin);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonRes({ ok: false, error: "Invalid JSON body." }, 400, origin);
  }

  const guideId = typeof body.guide_id === "string" ? body.guide_id.trim() : "";
  if (!guideId) {
    return jsonRes({ ok: false, error: "Guide ID is required." }, 400, origin);
  }

  const { data: guide, error: guideErr } = await adminClient
    .from("guides")
    .select("id, title, full_pdf_path, is_free, status")
    .eq("id", guideId)
    .maybeSingle();

  if (guideErr || !guide || !guide.full_pdf_path) {
    return jsonRes({ ok: false, error: "Guide PDF not found." }, 404, origin);
  }

  const user = userRes.user;
  const userEmail = (user.email || "").toLowerCase();

  // Check 1: Approved admin
  const { data: adminRow } = await adminClient
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  let hasAccess = Boolean(adminRow);

  // Check 2: Published free guide
  if (!hasAccess && guide.is_free && guide.status === "published") {
    hasAccess = true;
  }

  // Check 3: Verified customer purchase / access grant
  if (!hasAccess) {
    const { data: accessRow } = await adminClient
      .from("customer_guide_access")
      .select("id")
      .eq("guide_id", guide.id)
      .is("revoked_at", null)
      .or(`user_id.eq.${user.id},customer_email.ilike.${userEmail}`)
      .limit(1)
      .maybeSingle();

    if (accessRow) hasAccess = true;
  }

  if (!hasAccess) {
    return jsonRes(
      { ok: false, error: "Access denied: no approved purchase found for this guide." },
      403,
      origin
    );
  }

  // Short-lived 60-second signed URL from private bucket
  const { data: signed, error: signErr } = await adminClient.storage
    .from("guide-files")
    .createSignedUrl(guide.full_pdf_path, 60, {
      download: `${guide.title.replace(/[^a-zA-Z0-9._-]+/g, "-")}.pdf`,
    });

  if (signErr || !signed?.signedUrl) {
    return jsonRes({ ok: false, error: "Unable to generate download link." }, 500, origin);
  }

  return jsonRes(
    {
      ok: true,
      signed_url: signed.signedUrl,
      expires_in: 60,
    },
    200,
    origin
  );
});
