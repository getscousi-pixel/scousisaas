import { NextResponse } from "next/server";
import { recordWebhookEvent } from "@/lib/admin-kpis";
import { isWebhookAuthorized } from "@/lib/auth";
import { BRAND_VOICE_PRESETS } from "@/lib/brand-voices";
import { createOrganizationFromOnboarding } from "@/lib/repository";
import { isLiveMode } from "@/lib/runtime";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PlatformKeywordsMap } from "@/lib/types";

const validPlans = new Set(["starter", "growth", "pro"]);
const validVoices = new Set<string>(BRAND_VOICE_PRESETS.map((p) => p.key));

function parseList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === "string") {
    return value
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizePlatformKeywords(raw: unknown): PlatformKeywordsMap {
  if (!raw || typeof raw !== "object") return {};
  const result: PlatformKeywordsMap = {};
  for (const platform of ["reddit", "x", "linkedin", "facebook", "instagram", "youtube"]) {
    const list = parseList((raw as Record<string, unknown>)[platform]);
    if (list.length) result[platform] = list;
  }
  return result;
}

export async function POST(request: Request) {
  if (!isWebhookAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized webhook" }, { status: 401 });
  }
  if (!isLiveMode()) {
    return NextResponse.json({ error: "APP_MODE must be live and Supabase configured" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const brandName = typeof body.brandName === "string" ? body.brandName.trim() : "";
    const website = typeof body.website === "string" ? body.website.trim() : "";
    const plan = validPlans.has(body.plan) ? body.plan : "growth";
    const status = body.status === "trial" ? "trial" : "active";
    const brandVoicePreset =
      typeof body.brandVoicePreset === "string" && validVoices.has(body.brandVoicePreset)
        ? body.brandVoicePreset
        : "friendly_conversational";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const offer = typeof body.offer === "string" ? body.offer.trim() : "";
    const platformKeywords = normalizePlatformKeywords(body.platformKeywords);
    const flatKeywords = Array.from(
      new Set([
        ...parseList(body.keywords),
        ...Object.values(platformKeywords).flatMap((v) => v ?? []),
      ]),
    );
    const competitors = parseList(body.competitors);
    const enabledChannels = parseList(body.enabledChannels).filter((c) => c.toLowerCase() !== "x");
    const products = Array.isArray(body.products) ? body.products : [];

    if (!email || !password || password.length < 6 || !brandName || !website) {
      return NextResponse.json(
        { error: "email, password (min 6 chars), brandName, and website are required." },
        { status: 400 },
      );
    }

    const organization = await createOrganizationFromOnboarding({
      brandName,
      website,
      plan,
      status,
      description,
      offer,
      keywords: flatKeywords,
      platformKeywords,
      competitors,
      brandVoicePreset,
      enabledChannels: enabledChannels.length ? enabledChannels : undefined,
      products,
      billingEmail: email,
      woocommerceOrderId: typeof body.woocommerceOrderId === "string" ? body.woocommerceOrderId : undefined,
      woocommerceSubscriptionId:
        typeof body.woocommerceSubscriptionId === "string" ? body.woocommerceSubscriptionId : undefined,
    });

    const supabase = createAdminClient();
    const { data: userList } = await supabase.auth.admin.listUsers();
    const existingUser = (userList?.users ?? []).find((u) => u.email?.toLowerCase() === email);

    let userId: string;
    if (existingUser) {
      const { data: updatedUser, error: updateErr } = await supabase.auth.admin.updateUserById(existingUser.id, {
        password,
        email_confirm: true,
        app_metadata: { role: "customer", organization_id: organization.id },
      });
      if (updateErr || !updatedUser?.user) throw updateErr || new Error("Failed to update auth user");
      userId = updatedUser.user.id;
    } else {
      const { data: createdUser, error: createErr } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { role: "customer", organization_id: organization.id },
      });
      if (createErr || !createdUser?.user) throw createErr || new Error("Failed to create auth user");
      userId = createdUser.user.id;
    }

    const { error: memberErr } = await supabase.from("organization_members").upsert(
      {
        organization_id: organization.id,
        user_id: userId,
        email,
        role: "customer",
      },
      { onConflict: "organization_id,user_id" },
    );
    if (memberErr) throw memberErr;

    const { data: linkData, error: linkErr } = await supabase.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    if (linkErr) throw linkErr;

    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
    const hashedToken = linkData?.properties?.hashed_token;
    const redirectUrl = hashedToken
      ? `${siteUrl}/api/auth/callback?token_hash=${encodeURIComponent(hashedToken)}&next=${encodeURIComponent("/dashboard")}`
      : `${siteUrl}/login`;

    await recordWebhookEvent({
      source: "wordpress_onboard",
      ok: true,
      email,
      organizationSlug: organization.slug,
      plan,
      status,
    });

    return NextResponse.json(
      {
        ok: true,
        organization,
        userId,
        redirectUrl,
        confirmationMessage:
          "Your Scousi account is ready. Redirecting you to your dashboard.",
      },
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "WordPress onboarding webhook failed";
    await recordWebhookEvent({
      source: "wordpress_onboard",
      ok: false,
      error: message,
    });
    return NextResponse.json(
      { error: message },
      { status: 500 },
    );
  }
}
