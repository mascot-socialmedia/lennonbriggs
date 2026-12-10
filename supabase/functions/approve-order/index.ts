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
    return jsonRes({ ok: false, error: "Unauthorized." }, 401, origin);
  }
  const jwt = authHeader.slice(7).trim();

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerRes, error: authErr } = await adminClient.auth.getUser(jwt);
  if (authErr || !callerRes?.user) {
    return jsonRes({ ok: false, error: "Invalid session." }, 401, origin);
  }

  // Verify caller is an approved admin
  const { data: adminRow } = await adminClient
    .from("admin_users")
    .select("user_id")
    .eq("user_id", callerRes.user.id)
    .maybeSingle();

  if (!adminRow) {
    return jsonRes({ ok: false, error: "Forbidden: administrator access required." }, 403, origin);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonRes({ ok: false, error: "Invalid JSON body." }, 400, origin);
  }

  const orderId = typeof body.order_id === "string" ? body.order_id.trim() : "";
  const action = typeof body.action === "string" ? body.action.trim() : "";
  const adminNotes = typeof body.admin_notes === "string" ? body.admin_notes.trim().slice(0, 2000) : "";

  if (!orderId || (action !== "approve" && action !== "reject")) {
    return jsonRes({ ok: false, error: "Valid order_id and action (approve|reject) are required." }, 400, origin);
  }

  const { data: orderRow, error: fetchErr } = await adminClient
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (fetchErr || !orderRow) {
    return jsonRes({ ok: false, error: "Order not found." }, 404, origin);
  }

  const newStatus = action === "approve" ? "approved" : "rejected";
  const nowIso = new Date().toISOString();

  const { data: updatedOrder, error: updErr } = await adminClient
    .from("orders")
    .update({
      payment_status: newStatus,
      admin_notes: adminNotes || orderRow.admin_notes,
      verified_by: callerRes.user.id,
      verified_at: nowIso,
    })
    .eq("id", orderId)
    .select("*")
    .single();

  if (updErr || !updatedOrder) {
    return jsonRes({ ok: false, error: "Failed to update order status." }, 500, origin);
  }

  if (action === "approve") {
    // Link auth.users.id if the customer already has an account
    let linkedUserId = orderRow.customer_user_id;
    if (!linkedUserId) {
      const { data: usersList } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const match = usersList?.users?.find(
        (u) => (u.email || "").toLowerCase() === orderRow.customer_email.toLowerCase()
      );
      if (match) linkedUserId = match.id;
    }

    const { data: existingAccess } = await adminClient
      .from("customer_guide_access")
      .select("id")
      .ilike("customer_email", orderRow.customer_email)
      .eq("guide_id", orderRow.guide_id)
      .maybeSingle();

    if (existingAccess) {
      await adminClient
        .from("customer_guide_access")
        .update({
          user_id: linkedUserId,
          order_id: orderRow.id,
          granted_by: callerRes.user.id,
          granted_at: nowIso,
          revoked_at: null,
        })
        .eq("id", existingAccess.id);
    } else {
      await adminClient.from("customer_guide_access").insert({
        user_id: linkedUserId,
        customer_email: orderRow.customer_email.toLowerCase(),
        guide_id: orderRow.guide_id,
        order_id: orderRow.id,
        granted_by: callerRes.user.id,
        granted_at: nowIso,
      });
    }
  } else if (action === "reject") {
    await adminClient
      .from("customer_guide_access")
      .update({ revoked_at: nowIso })
      .eq("order_id", orderRow.id);
  }

  return jsonRes({ ok: true, order: updatedOrder }, 200, origin);
});
