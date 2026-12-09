import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { getValidOAuthAccessToken } from "@/lib/oauth/accounts";
import { postRedditReply } from "@/lib/oauth/reddit";
import { postYouTubeReply } from "@/lib/oauth/youtube";
import { getActiveOrganization, updateOpportunity } from "@/lib/repository";
import { isLiveMode } from "@/lib/runtime";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OAuthPlatform } from "@/lib/types";
import { getRequestWorkspaceSlug } from "@/lib/workspace";

export async function POST(request: Request) {
  try {
    const session = await getSessionContext(request);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isLiveMode()) {
      return NextResponse.json(
        { error: "Connect live Supabase and platform OAuth credentials to publish live replies." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const opportunityId = typeof body?.opportunityId === "string" ? body.opportunityId.trim() : "";
    const overrideText = typeof body?.draftBody === "string" ? body.draftBody.trim() : "";

    if (!opportunityId) {
      return NextResponse.json({ error: "opportunityId is required" }, { status: 400 });
    }

    const slug = await getRequestWorkspaceSlug(request);
    const org = await getActiveOrganization(slug);

    const supabase = createAdminClient();
    const { data: opp, error: readErr } = await supabase
      .from("opportunities")
      .select("*, drafts(*)")
      .eq("id", opportunityId)
      .eq("organization_id", org.id)
      .maybeSingle();

    if (readErr) throw readErr;
    if (!opp) {
      return NextResponse.json({ error: "Opportunity not found in active workspace" }, { status: 404 });
    }
    if (opp.status === "competitor") {
      return NextResponse.json({ error: "Commenting is disabled for competitor posts." }, { status: 409 });
    }

    const platform = String(opp.platform || "").toLowerCase();
    if (platform !== "youtube" && platform !== "reddit") {
      return NextResponse.json(
        { error: "Direct OAuth publishing is only supported for YouTube and Reddit." },
        { status: 400 },
      );
    }
    const oauthPlatform = platform as OAuthPlatform;

    const drafts = Array.isArray(opp.drafts) ? [...opp.drafts] : [];
    const latestDraft = drafts.sort((a: any, b: any) => (b.version ?? 0) - (a.version ?? 0))[0];
    const replyText = overrideText || (typeof latestDraft?.body === "string" ? latestDraft.body.trim() : "");
    if (!replyText) {
      return NextResponse.json({ error: "Reply text cannot be empty." }, { status: 400 });
    }

    const { accessToken, accountHandle } = await getValidOAuthAccessToken(org.id, oauthPlatform);

    const publishResult =
      oauthPlatform === "youtube"
        ? await postYouTubeReply({
            accessToken,
            originalUrl: opp.original_url,
            threadKey: opp.thread_key,
            parentCommentId: opp.raw_payload?.cid || opp.source_analysis?.cid || null,
            text: replyText,
          })
        : await postRedditReply({
            accessToken,
            originalUrl: opp.original_url,
            externalId: opp.external_id,
            rawPayload: opp.raw_payload,
            threadKey: opp.thread_key,
            text: replyText,
          });

    await updateOpportunity(opportunityId, { status: "posted", draft_body: replyText }, org.id);

    await supabase.from("actions").insert({
      organization_id: org.id,
      opportunity_id: opportunityId,
      action_type: "posted_oauth",
      metadata: {
        source: "dashboard",
        method: "oauth_api",
        platform: oauthPlatform,
        accountHandle,
        externalCommentId: publishResult.externalCommentId,
        commentUrl: publishResult.commentUrl,
      },
    });

    return NextResponse.json({
      ok: true,
      platform: oauthPlatform,
      accountHandle,
      externalCommentId: publishResult.externalCommentId,
      commentUrl: publishResult.commentUrl,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not publish reply" },
      { status: 500 },
    );
  }
}
