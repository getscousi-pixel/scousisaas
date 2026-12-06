import { NextResponse } from "next/server";
import { getSessionContext, isCronAuthorized } from "@/lib/auth";
import { classifyConversation } from "@/lib/ai/classify";
import { generateDraft } from "@/lib/ai/draft";
import { upsertGlobalSetting } from "@/lib/ingest/tenant-matcher";
import { routeProducts } from "@/lib/routing/product-router";
import { isLiveMode } from "@/lib/runtime";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Product } from "@/lib/types";
import { getRequestWorkspaceSlug } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handlePipeline(request);
}

export async function POST(request: Request) {
  return handlePipeline(request);
}

async function handlePipeline(request: Request) {
  if (!isLiveMode()) {
    return NextResponse.json({ error: "APP_MODE must be live and Supabase configured" }, { status: 400 });
  }

  try {
    const session = await getSessionContext(request);
    const cron = isCronAuthorized(request);
    if (!session && !cron) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const body = request.method === "POST" ? await request.json().catch(() => ({})) : {};
    const requestedLimit = Number(body?.limit ?? url.searchParams.get("limit") ?? 25);
    const limit = Math.min(50, Math.max(1, Number.isFinite(requestedLimit) ? requestedLimit : 25));
    const requestedAll = body?.scope === "all" || url.searchParams.get("scope") === "all";
    const scopeAll = requestedAll && (cron || session?.role === "admin");

    const supabase = createAdminClient();

    let scopedOrgId: string | null = null;
    if (!scopeAll) {
      const canTargetBodySlug = cron || session?.role === "admin";
      const slug =
        (canTargetBodySlug && typeof body?.organizationSlug === "string" && body.organizationSlug.trim()) ||
        (await getRequestWorkspaceSlug(request));
      const { data: org } = await supabase
        .from("organizations")
        .select("id")
        .eq("slug", slug)
        .maybeSingle();
      if (org?.id) scopedOrgId = org.id;
    }

    let oppQuery = supabase
      .from("opportunities")
      .select("id, organization_id, platform, community, author, title, content, status, matched_filter")
      .in("status", ["new", "qualified"])
      .order("detected_at", { ascending: false })
      .limit(limit);

    if (scopedOrgId) {
      oppQuery = oppQuery.eq("organization_id", scopedOrgId);
    }

    const { data: opportunities, error: oppErr } = await oppQuery;
    if (oppErr) throw oppErr;

    const orgIds = Array.from(new Set((opportunities ?? []).map((o: any) => o.organization_id).filter(Boolean)));
    const orgCache = new Map<
      string,
      {
        name: string;
        description: string;
        offer: string;
        keywords: string[];
        competitors: string[];
        products: Product[];
        brandVoice: string | null;
        brandVoicePreset: string | null;
        flaggedCompetitorAuthors: Set<string>;
      }
    >();

    if (orgIds.length > 0) {
      const [{ data: orgs }, { data: prods }, { data: settings }] = await Promise.all([
        supabase.from("organizations").select("id,name,description,offer,keywords,competitors").in("id", orgIds),
        supabase.from("products").select("*").in("organization_id", orgIds).eq("active", true).order("priority"),
        supabase.from("settings").select("organization_id,key,value").in("organization_id", orgIds).in("key", ["brand_voice", "flagged_competitor_authors"]),
      ]);

      const voiceByOrg = new Map<string, { text: string | null; presetKey: string | null }>();
      const flaggedByOrg = new Map<string, Set<string>>();
      for (const s of settings ?? []) {
        if (s.key === "brand_voice") {
          const val = s.value as { text?: string; presetKey?: string } | null;
          voiceByOrg.set(s.organization_id, {
            text: typeof val?.text === "string" ? val.text : null,
            presetKey: typeof val?.presetKey === "string" ? val.presetKey : null,
          });
        } else if (s.key === "flagged_competitor_authors" && Array.isArray(s.value)) {
          const set = new Set(
            s.value.map((a: unknown) => String(a || "").trim().replace(/^[@u/]+/i, "").toLowerCase()).filter(Boolean),
          );
          flaggedByOrg.set(s.organization_id, set);
        }
      }

      for (const org of orgs ?? []) {
        const orgProducts = ((prods ?? []) as any[]).filter((p) => p.organization_id === org.id) as Product[];
        const voice = voiceByOrg.get(org.id);
        orgCache.set(org.id, {
          name: org.name,
          description: org.description || "",
          offer: org.offer || "",
          keywords: Array.isArray(org.keywords) ? org.keywords : [],
          competitors: Array.isArray(org.competitors) ? org.competitors : [],
          products: orgProducts,
          brandVoice: voice?.text ?? null,
          brandVoicePreset: voice?.presetKey ?? null,
          flaggedCompetitorAuthors: flaggedByOrg.get(org.id) ?? new Set<string>(),
        });
      }
    }

    let processed = 0;
    let qualifiedCount = 0;
    let draftedCount = 0;
    let ignoredCount = 0;
    const results: any[] = [];

    for (const opp of opportunities ?? []) {
      try {
        processed++;
        const tenant = orgCache.get(opp.organization_id);
        const normalizedAuthor = String(opp.author || "").trim().replace(/^[@u/]+/i, "").toLowerCase();
        if (normalizedAuthor && tenant?.flaggedCompetitorAuthors.has(normalizedAuthor)) {
          await supabase
            .from("opportunities")
            .update({
              status: "competitor",
              suppression_reason: "competitor_post",
              updated_at: new Date().toISOString(),
            })
            .eq("id", opp.id);
          ignoredCount++;
          results.push({
            id: opp.id,
            organizationId: opp.organization_id,
            title: opp.title,
            status: "competitor",
          });
          continue;
        }
        const products = tenant?.products ?? [];

        const classification = await classifyConversation({
          title: opp.title,
          content: opp.content,
          community: opp.community,
          products,
          tenant: tenant
            ? {
                organizationName: tenant.name,
                organizationDescription: tenant.description,
                offer: tenant.offer,
                keywords: tenant.keywords,
                competitors: tenant.competitors,
              }
            : undefined,
        });

        const { error: clsErr } = await supabase.from("classifications").upsert(
          {
            organization_id: opp.organization_id,
            opportunity_id: opp.id,
            relevance_score: classification.relevance_score,
            intent: classification.intent,
            dialect: classification.dialect || "unknown",
            commercial_intent: classification.commercial_intent,
            recommended_product_key: classification.recommended_product_key,
            recommended_product_keys: classification.recommended_product_keys,
            response_mode: classification.response_mode,
            answer_confidence: classification.answer_confidence,
            should_reply: classification.should_reply,
            confidence: classification.confidence,
            reason: classification.reason,
            model: process.env.OPENAI_CLASSIFIER_MODEL || "gpt-4o-mini",
            updated_at: new Date().toISOString(),
          },
          { onConflict: "opportunity_id" },
        );
        if (clsErr) throw clsErr;

        const isQualified =
          classification.relevance_score >= 3 &&
          classification.should_reply &&
          classification.response_mode !== "do_not_reply";

        if (isQualified) {
          qualifiedCount++;
          const routed = routeProducts(classification, products);

          const draftText = await generateDraft({
            content: opp.content,
            title: opp.title,
            community: opp.community,
            classification,
            product: routed[0] ?? null,
            products: routed,
            brandVoice: tenant?.brandVoice,
            brandVoicePreset: tenant?.brandVoicePreset,
            organizationName: tenant?.name,
            organizationOffer: tenant?.offer,
          });

          if (draftText && draftText.trim()) {
            draftedCount++;
            const { error: draftErr } = await supabase.from("drafts").upsert(
              {
                organization_id: opp.organization_id,
                opportunity_id: opp.id,
                version: 1,
                body: draftText.trim(),
                model: process.env.OPENAI_DRAFT_MODEL || "gpt-4o-mini",
                status: "generated",
                created_at: new Date().toISOString(),
              },
              { onConflict: "opportunity_id,version" },
            );
            if (draftErr) throw draftErr;

            await supabase
              .from("opportunities")
              .update({ status: "awaiting_review", updated_at: new Date().toISOString() })
              .eq("id", opp.id)
              .eq("organization_id", opp.organization_id);
          } else {
            await supabase
              .from("opportunities")
              .update({ status: "qualified", updated_at: new Date().toISOString() })
              .eq("id", opp.id)
              .eq("organization_id", opp.organization_id);
          }
        } else {
          ignoredCount++;
          await supabase
            .from("opportunities")
            .update({
              status: "ignored",
              suppression_reason: "low_relevance",
              updated_at: new Date().toISOString(),
            })
            .eq("id", opp.id)
            .eq("organization_id", opp.organization_id);
        }

        results.push({
          id: opp.id,
          organizationId: opp.organization_id,
          title: opp.title,
          score: classification.relevance_score,
          intent: classification.intent,
          recommended: classification.recommended_product_key,
          status: isQualified ? "awaiting_review" : "ignored",
        });
      } catch (err: any) {
        console.error(`Error processing opportunity ${opp.id}:`, err);
        results.push({ id: opp.id, error: err.message });
      }
    }

    await upsertGlobalSetting(supabase, "pipeline_last_run", {
      at: new Date().toISOString(),
      processed,
      qualified: qualifiedCount,
      drafted: draftedCount,
      ignored: ignoredCount,
    });

    if (request.headers.get("accept")?.includes("text/html")) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    return NextResponse.json({
      ok: true,
      processed,
      qualified: qualifiedCount,
      drafted: draftedCount,
      ignored: ignoredCount,
      results,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Pipeline failed" },
      { status: 500 },
    );
  }
}
