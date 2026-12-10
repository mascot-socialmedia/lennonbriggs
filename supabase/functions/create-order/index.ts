import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function cleanStr(val: unknown, maxLen = 300): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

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

function generateOrderCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  let code = "LB-";
  for (let i = 0; i < arr.length; i++) {
    code += chars[arr[i] % chars.length];
  }
  return code;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (req.method !== "POST") return jsonRes({ ok: false, error: "Method not allowed." }, 405, origin);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonRes({ ok: false, error: "Invalid JSON body." }, 400, origin);
  }

  const guideId = cleanStr(body.guide_id, 64);
  const customerName = cleanStr(body.customer_name, 160);
  const customerEmail = cleanStr(body.customer_email, 254).toLowerCase();
  const customerPhone = cleanStr(body.customer_phone, 40);
  const instagramHandle = cleanStr(body.instagram_handle, 80);

  if (!guideId) return jsonRes({ ok: false, error: "Guide ID is required." }, 400, origin);
  if (!customerName || customerName.length < 2) return jsonRes({ ok: false, error: "Please enter your full name." }, 400, origin);
  if (!customerEmail || !EMAIL_RE.test(customerEmail)) return jsonRes({ ok: false, error: "Please enter a valid email address." }, 400, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Optionally attach authenticated user if Bearer token is a real user JWT
  let customerUserId: string | null = null;
  const authHeader = req.headers.get("authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token && !token.startsWith("sb_publishable_")) {
      const { data: userRes } = await adminClient.auth.getUser(token);
      if (userRes?.user?.id) customerUserId = userRes.user.id;
    }
  }

  const { data: guide, error: guideErr } = await adminClient
    .from("guides")
    .select("id, title, slug, original_price_cents, discounted_price_cents, is_free, status")
    .eq("id", guideId)
    .eq("status", "published")
    .maybeSingle();

  if (guideErr || !guide) {
    return jsonRes({ ok: false, error: "This guide is not available for purchase." }, 404, origin);
  }

  const effectiveCents = guide.is_free
    ? 0
    : guide.discounted_price_cents !== null && guide.discounted_price_cents < guide.original_price_cents
    ? guide.discounted_price_cents
    : guide.original_price_cents;

  const priceDisplay = effectiveCents === 0 ? "Free" : `$${(effectiveCents / 100).toFixed(2)}`;
  const orderCode = generateOrderCode();
  const isFreeClaim = effectiveCents === 0;

  const purchaseMessage = isFreeClaim
    ? `Hi Lennon! I claimed the free guide "${guide.title}" (Order ID: ${orderCode}) under ${customerEmail}.`
    : `Hi Lennon! I'd like to purchase "${guide.title}" (${priceDisplay}).\nOrder ID: ${orderCode}\nName: ${customerName}\nEmail: ${customerEmail}${instagramHandle ? `\nInstagram: ${instagramHandle}` : ""}\nPlease let me know how to complete payment so my access can be approved.`;

  const { data: orderRow, error: orderErr } = await adminClient
    .from("orders")
    .insert({
      order_code: orderCode,
      guide_id: guide.id,
      customer_user_id: customerUserId,
      customer_name: customerName,
      customer_email: customerEmail,
      customer_phone: customerPhone,
      instagram_handle: instagramHandle,
      amount_cents: effectiveCents,
      payment_method: isFreeClaim ? "free_claim" : "instagram_dm",
      payment_status: isFreeClaim ? "approved" : "pending_verification",
      purchase_message: purchaseMessage,
      verified_at: isFreeClaim ? new Date().toISOString() : null,
    })
    .select("id, order_code, amount_cents, payment_status, purchase_message, created_at")
    .single();

  if (orderErr || !orderRow) {
    return jsonRes({ ok: false, error: "Could not create purchase request. Please try again." }, 500, origin);
  }

  if (isFreeClaim) {
    await adminClient.from("customer_guide_access").upsert(
      {
        user_id: customerUserId,
        customer_email: customerEmail,
        guide_id: guide.id,
        order_id: orderRow.id,
        revoked_at: null,
      },
      { onConflict: "customer_email,guide_id", ignoreDuplicates: false }
    );
  }

  return jsonRes(
    {
      ok: true,
      order: orderRow,
      guide_title: guide.title,
      price_display: priceDisplay,
    },
    201,
    origin
  );
});
