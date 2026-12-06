import { NextResponse } from "next/server";
import { recordWebhookEvent } from "@/lib/admin-kpis";
import { isWebhookAuthorized } from "@/lib/auth";
import { isLiveMode } from "@/lib/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

const validPlans = new Set(["starter", "growth", "pro"]);

export async function POST(request: Request) {
  if (!isWebhookAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized webhook" }, { status: 401 });
  }
  if (!isLiveMode()) {
    return NextResponse.json({ error: "APP_MODE must be live and Supabase configured" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const organizationId = typeof body.organizationId === "string" ? body.organizationId.trim() : "";
    const subscriptionId = typeof body.woocommerceSubscriptionId === "string" ? body.woocommerceSubscriptionId.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    const supabase = createAdminClient();
    let query = supabase.from("organizations").select("id,plan,status");
    if (organizationId) query = query.eq("id", organizationId);
    else if (subscriptionId) query = query.eq("woocommerce_subscription_id", subscriptionId);
    else if (email) query = query.eq("billing_email", email);
    else {
      return NextResponse.json(
        { error: "Provide organizationId, woocommerceSubscriptionId, or email." },
        { status: 400 },
      );
    }

    const { data: org, error: findErr } = await query.limit(1).maybeSingle();
    if (findErr) throw findErr;
    if (!org) return NextResponse.json({ error: "Account not found" }, { status: 404 });

    const nextPlan = validPlans.has(body.plan) ? body.plan : org.plan;
    const rawStatus = String(body.status || "").toLowerCase();
    const nextStatus =
      rawStatus === "cancelled" || rawStatus === "expired" || rawStatus === "on-hold" || rawStatus === "inactive"
        ? "inactive"
        : rawStatus === "trial"
          ? "trial"
          : "active";
    const autoPostingEnabled =
      typeof body.autoPostingEnabled === "boolean"
        ? body.autoPostingEnabled
        : nextStatus === "active" && nextPlan !== "starter";

    const { data: updated, error: updateErr } = await supabase
      .from("organizations")
      .update({
        plan: nextPlan,
        status: nextStatus,
        auto_posting_enabled: autoPostingEnabled,
        updated_at: new Date().toISOString(),
      })
      .eq("id", org.id)
      .select("*")
      .single();
    if (updateErr) throw updateErr;

    await recordWebhookEvent({
      source: "woocommerce",
      ok: true,
      email: updated.billing_email || email || undefined,
      organizationSlug: updated.slug,
      plan: updated.plan,
      status: updated.status,
    });

    return NextResponse.json({ ok: true, organization: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : "WooCommerce webhook failed";
    await recordWebhookEvent({
      source: "woocommerce",
      ok: false,
      error: message,
    });
    return NextResponse.json(
      { error: message },
      { status: 500 },
    );
  }
}
