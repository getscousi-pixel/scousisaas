import { NextResponse } from "next/server";
import {
  APIFY_PLATFORM_ACTORS,
  fetchApifyDatasetItems,
  runApifyTask,
  runPlatformApifyScrape,
  type ApifyPlatform,
} from "@/lib/apify/client";
import { getSessionContext, isCronAuthorized } from "@/lib/auth";
import {
  collectMasterKeywords,
  collectMasterKeywordsByPlatform,
  loadActiveTenantProfiles,
  matchOrganizationsForItem,
  upsertGlobalSetting,
} from "@/lib/ingest/tenant-matcher";
import { isLiveMode } from "@/lib/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

type PlatformSourceKey = ApifyPlatform;

function safeIsoTimestamp(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const ms = raw < 1e12 ? raw * 1000 : raw;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const num = Number(trimmed);
      const ms = num < 1e12 ? num * 1000 : num;
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d.toISOString();
    }
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

function normalizeRedditPermalink(permalink: unknown, fallbackUrl: string): string | null {
  if (typeof permalink === "string" && permalink.trim()) {
    const p = permalink.trim();
    if (p.startsWith("http://") || p.startsWith("https://")) return p;
    return `https://www.reddit.com${p.startsWith("/") ? p : `/${p}`}`;
  }
  return fallbackUrl || null;
}

type NormalizedApifyCandidate = {
  kind: "post" | "comment";
  sourceId: string;
  externalId: string;
  platform: PlatformSourceKey;
  community: string | null;
  author: string | null;
  title: string;
  content: string;
  originalUrl: string | null;
  publishedAt: string | null;
  matchedFilter: string;
  sourceAnalysis: Record<string, unknown>;
  rawPayload: unknown;
  threadKey: string | null;
  isThreadRoot: boolean;
  matchHaystack: Array<string | null | undefined>;
};

async function ensureApifySources(supabase: ReturnType<typeof createAdminClient>) {
  const specs: Array<{ key: PlatformSourceKey; name: string }> = [
    { key: "reddit", name: "Reddit Social Listening" },
    { key: "x", name: "X Social Listening" },
    { key: "linkedin", name: "LinkedIn Social Listening" },
    { key: "facebook", name: "Facebook Social Listening" },
    { key: "instagram", name: "Instagram Social Listening" },
    { key: "youtube", name: "YouTube Social Listening" },
  ];

  const entries = await Promise.all(
    specs.map(async (spec) => {
      const { data, error } = await supabase
        .from("sources")
        .upsert(
          {
            key: spec.key,
            name: spec.name,
            source_type: "monitoring",
            enabled: true,
            config: { platform: spec.key, provider: "apify" },
          },
          { onConflict: "key" },
        )
        .select("id,key")
        .single();
      if (error) throw error;
      return [spec.key, data.id as string] as const;
    }),
  );

  return Object.fromEntries(entries) as Record<PlatformSourceKey, string>;
}

function normalizeApifyItem(
  item: any,
  sources: Record<PlatformSourceKey, string>,
): NormalizedApifyCandidate[] {
  const urlStr = typeof item.url === "string" ? item.url : "";

  // 1. Reddit (Apify Reddit scraper)
  const isReddit = Boolean(
    item.subreddit ||
      item.parsedCommunityName ||
      urlStr.includes("reddit.com") ||
      (typeof item.permalink === "string" && item.permalink.includes("/r/")),
  );

  if (isReddit) {
    const postUrl = normalizeRedditPermalink(item.permalink, urlStr);
    const externalId = item.id ? `rd_${item.id}` : `rd_${Date.now()}`;
    const community = item.parsedCommunityName
      ? `r/${String(item.parsedCommunityName).replace(/^r\//, "")}`
      : item.subreddit
        ? `r/${String(item.subreddit).replace(/^r\//, "")}`
        : "Reddit";
    const content = item.body || item.text || item.selftext || "";
    const title = item.title || (content ? content.slice(0, 100) : "Reddit post");
    const author = item.username || item.author || "reddit_user";
    const isComment = item.dataType === "comment" || item.result_kind === "comment" || Boolean(item.parentId);
    const threadMatch = postUrl?.match(/\/comments\/([^/]+)/);
    const threadKey = threadMatch ? `reddit:${threadMatch[1]}` : `reddit:${externalId}`;

    return [
      {
        kind: isComment ? "comment" : "post",
        sourceId: sources.reddit,
        externalId,
        platform: "reddit",
        community,
        author,
        title,
        content: content || title,
        originalUrl: postUrl,
        publishedAt: safeIsoTimestamp(item.createdAt ?? item.created_utc ?? item.created),
        matchedFilter: item.searchTerm || item.search_query || "reddit_apify",
        sourceAnalysis: {
          upVotes: item.upVotes || item.score || item.ups || 0,
          numberOfComments: item.numberOfComments || item.num_comments || 0,
        },
        rawPayload: item,
        threadKey,
        isThreadRoot: !isComment,
        matchHaystack: [title, content, community, item.searchTerm, item.search_query],
      },
    ];
  }

  // 2. YouTube (Apify YouTube scraper)
  const isYouTube = Boolean(
    urlStr.includes("youtube.com") ||
      urlStr.includes("youtu.be") ||
      item.videoId ||
      item.channelName ||
      item.channelTitle ||
      item.commentText,
  );

  if (isYouTube) {
    const postUrl = urlStr || (item.videoId ? `https://www.youtube.com/watch?v=${item.videoId}` : null);
    const externalId = item.cid ? `yt_${item.cid}` : item.id ? `yt_${item.id}` : item.videoId ? `yt_${item.videoId}` : `yt_${Date.now()}`;
    const content = item.commentText || item.comment || item.text || item.description || "";
    const title = item.title || (content ? content.slice(0, 100) : "YouTube video");
    const author = item.author || item.channelTitle || item.channelName || "YouTube user";

    return [
      {
        kind: item.commentText || item.comment ? "comment" : "post",
        sourceId: sources.youtube,
        externalId,
        platform: "youtube",
        community: item.channelTitle || item.channelName || item.channelHandle || "YouTube",
        author,
        title,
        content: content || title,
        originalUrl: postUrl,
        publishedAt: safeIsoTimestamp(item.publishedAt || item.publishDate || item.date),
        matchedFilter: item.searchQuery || item.searchTerm || "youtube_apify",
        sourceAnalysis: {
          likes: item.likes || 0,
          viewCount: item.viewCount || 0,
          videoId: item.videoId || null,
        },
        rawPayload: item,
        threadKey: item.videoId ? `youtube:${item.videoId}` : null,
        isThreadRoot: !(item.commentText || item.comment),
        matchHaystack: [title, content, item.channelTitle, item.channelName, item.searchQuery, item.searchTerm],
      },
    ];
  }

  // 3. LinkedIn
  const isLinkedIn = Boolean(
    item.linkedinUrl ||
      item.shareLinkedinUrl ||
      urlStr.includes("linkedin.com") ||
      item.entityId,
  );

  if (isLinkedIn) {
    const postUrl = item.shareLinkedinUrl || item.linkedinUrl || urlStr || null;
    const externalId = item.id ? `li_${item.id}` : `li_${item.entityId || Date.now()}`;
    const threadKey = item.entityId ? `linkedin:${item.entityId}` : `linkedin:${externalId}`;
    const author = item.author?.name || item.authorName || "LinkedIn user";
    const content = item.content || item.text || "";
    const querySearch = item.query?.search ? String(item.query.search) : "";
    return [
      {
        kind: "post",
        sourceId: sources.linkedin,
        externalId,
        platform: "linkedin",
        community: querySearch ? `LinkedIn: "${querySearch}"` : "LinkedIn Discussion",
        author,
        title: content ? content.slice(0, 100) : "LinkedIn discussion",
        content,
        originalUrl: postUrl,
        publishedAt: safeIsoTimestamp(item.postedAt?.date || item.postedAt?.timestamp || item.timestamp),
        matchedFilter: querySearch || "linkedin_search",
        sourceAnalysis: {
          authorInfo: item.author?.info || null,
          authorAvatar: item.author?.avatar?.url || null,
          engagement: item.engagement || {},
        },
        rawPayload: item,
        threadKey,
        isThreadRoot: true,
        matchHaystack: [content, querySearch, item.author?.info],
      },
    ];
  }

  // 4. X (Twitter)
  const isTwitter = Boolean(
    item.twitterUrl ||
      urlStr.includes("x.com") ||
      urlStr.includes("twitter.com") ||
      item.retweetCount !== undefined ||
      item.likeCount !== undefined ||
      item.replyCount !== undefined ||
      item.viewCount !== undefined ||
      item.tweetLanguage ||
      (item.author && item.author.userName),
  );

  if (isTwitter) {
    const postUrl = urlStr || item.twitterUrl || (item.id ? `https://x.com/i/web/status/${item.id}` : null);
    const externalId = item.id ? `x_${item.id}` : `x_${Date.now()}`;
    const threadKey = item.conversationId ? `x:${item.conversationId}` : `x:${item.id || externalId}`;
    const author = item.author?.userName ? `@${item.author.userName}` : item.author?.name || "X user";
    const content = item.text || item.fullText || "";
    const searchTerm = item.searchTerm ? String(item.searchTerm) : "";
    return [
      {
        kind: "post",
        sourceId: sources.x,
        externalId,
        platform: "x",
        community: author,
        author,
        title: content ? content.slice(0, 100) : "X post",
        content,
        originalUrl: postUrl,
        publishedAt: safeIsoTimestamp(item.createdAt),
        matchedFilter: searchTerm || "x_search",
        sourceAnalysis: {
          authorName: item.author?.name || null,
          authorUsername: item.author?.userName || null,
          authorAvatar: item.author?.profilePicture || null,
          followers: item.author?.followers || 0,
          isVerified: item.author?.isVerified || item.author?.isBlueVerified || false,
          retweetCount: item.retweetCount || 0,
          likeCount: item.likeCount || 0,
          replyCount: item.replyCount || 0,
          viewCount: item.viewCount || 0,
        },
        rawPayload: item,
        threadKey,
        isThreadRoot: true,
        matchHaystack: [content, searchTerm, author],
      },
    ];
  }

  // 5. Facebook
  const isFacebook = Boolean(
    item.facebookUrl ||
      urlStr.includes("facebook.com") ||
      urlStr.includes("fb.com") ||
      item.postId ||
      item.postUrl ||
      item.pageName ||
      item.groupName ||
      item.feedbackId,
  );

  if (isFacebook) {
    const postUrl = item.postUrl || urlStr || item.facebookUrl || null;
    const externalId = item.postId ? `fb_${item.postId}` : item.id ? `fb_${item.id}` : `fb_${Date.now()}`;
    const threadKey = item.postId ? `facebook:${item.postId}` : `facebook:${externalId}`;
    const author = item.author?.name || item.user?.name || item.authorName || item.pageName || "Facebook user";
    const content = item.postText || item.text || item.message || item.content || "";
    return [
      {
        kind: "post",
        sourceId: sources.facebook,
        externalId,
        platform: "facebook",
        community: item.groupName ? `Group: ${item.groupName}` : item.pageName ? `Page: ${item.pageName}` : "Facebook Post",
        author,
        title: content ? content.slice(0, 100) : "Facebook post",
        content,
        originalUrl: postUrl,
        publishedAt: safeIsoTimestamp(item.timestamp ?? item.time ?? item.date),
        matchedFilter: item.searchTerm || "facebook_search",
        sourceAnalysis: {
          authorName: author,
          authorAvatar: item.author?.profilePicture || item.user?.profilePic || item.authorAvatar || null,
          likes: item.reactionsCount || item.likes || item.likesCount || 0,
          commentsCount: item.commentsCount || item.comments || 0,
          sharesCount: item.sharesCount || item.shares || 0,
        },
        rawPayload: item,
        threadKey,
        isThreadRoot: true,
        matchHaystack: [content, item.groupName, item.pageName, item.searchTerm],
      },
    ];
  }

  // 6. Instagram
  const candidates: NormalizedApifyCandidate[] = [];
  const shortCode = item.shortCode || (urlStr ? urlStr.split("/p/")[1]?.split("/")[0] : null);
  const postUrl = urlStr || (shortCode ? `https://www.instagram.com/p/${shortCode}/` : null);
  const threadKey = shortCode ? `instagram:${shortCode}` : null;
  const externalPostId = item.id ? String(item.id) : shortCode ? `ig_${shortCode}` : null;
  const hashtags = Array.isArray(item.hashtags) ? item.hashtags.map((h: any) => `#${h}`).join(" ") : "";

  if (externalPostId) {
    candidates.push({
      kind: "post",
      sourceId: sources.instagram,
      externalId: externalPostId,
      platform: "instagram",
      community: item.hashtags?.[0] ? `#${item.hashtags[0]}` : null,
      author: item.ownerUsername || item.ownerFullName || null,
      title: item.caption ? item.caption.slice(0, 100) : "Instagram post",
      content: item.caption || "",
      originalUrl: postUrl,
      publishedAt: safeIsoTimestamp(item.timestamp),
      matchedFilter: item.inputUrl || (item.hashtags?.length ? `#${item.hashtags.join(", #")}` : "instagram_hashtag"),
      sourceAnalysis: {
        hashtags: item.hashtags || [],
        commentsCount: item.commentsCount || 0,
        likesCount: item.likesCount || 0,
      },
      rawPayload: item,
      threadKey,
      isThreadRoot: true,
      matchHaystack: [item.caption, hashtags, item.inputUrl],
    });
  }

  if (Array.isArray(item.latestComments)) {
    item.latestComments.forEach((comment: any, idx: number) => {
      if (!comment || typeof comment.text !== "string" || !comment.text.trim()) return;
      const commentExternalId = comment.id ? String(comment.id) : `${externalPostId}_comment_${idx}`;
      candidates.push({
        kind: "comment",
        sourceId: sources.instagram,
        externalId: commentExternalId,
        platform: "instagram",
        community: item.hashtags?.[0] ? `#${item.hashtags[0]}` : null,
        author: comment.ownerUsername || null,
        title: `Comment by @${comment.ownerUsername || "user"} on @${item.ownerUsername || "post"}`,
        content: comment.text,
        originalUrl: postUrl,
        publishedAt: safeIsoTimestamp(comment.timestamp),
        matchedFilter: "instagram_comment",
        sourceAnalysis: {
          parentPostShortCode: shortCode,
          parentAuthor: item.ownerUsername || null,
        },
        rawPayload: comment,
        threadKey,
        isThreadRoot: false,
        matchHaystack: [comment.text, item.caption, hashtags],
      });
    });
  }

  return candidates;
}

export async function GET(request: Request) {
  const session = await getSessionContext(request);
  if (!isCronAuthorized(request) && session?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: session ? 403 : 401 });
  }
  if (!isLiveMode()) {
    return NextResponse.json({ error: "APP_MODE must be live and Supabase configured" }, { status: 400 });
  }

  const supabase = createAdminClient();
  const profiles = await loadActiveTenantProfiles(supabase);
  const masterKeywords = collectMasterKeywords(profiles);
  const masterKeywordsByPlatform = collectMasterKeywordsByPlatform(profiles);

  return NextResponse.json({
    ok: true,
    provider: "apify_master",
    actors: APIFY_PLATFORM_ACTORS,
    activeAccounts: profiles.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      keywordsCount: p.searchTerms.length,
      platformKeywords: p.platformKeywords,
    })),
    masterKeywords,
    masterKeywordsByPlatform,
  });
}

export async function POST(request: Request) {
  const session = await getSessionContext(request);
  if (!isCronAuthorized(request) && session?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: session ? 403 : 401 });
  }

  if (!isLiveMode()) {
    return NextResponse.json({ error: "APP_MODE must be live and Supabase configured for real ingestion" }, { status: 400 });
  }

  try {
    const supabase = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const includeTrial = Boolean(body?.includeTrial);
    const targetSlug = typeof body?.organizationSlug === "string" ? body.organizationSlug.trim() : undefined;

    const profiles = await loadActiveTenantProfiles(supabase, {
      includeTrial,
      onlySlug: targetSlug,
    });
    const masterKeywords = collectMasterKeywords(profiles);
    const masterKeywordsByPlatform = collectMasterKeywordsByPlatform(profiles);
    const explicitOrg = targetSlug ? profiles.find((p) => p.slug === targetSlug) ?? null : null;

    if (body?.taskId) {
      const platformFilter = typeof body.platform === "string" ? body.platform.toLowerCase() : "";
      const scopedKeywords =
        platformFilter && masterKeywordsByPlatform[platformFilter]?.length
          ? masterKeywordsByPlatform[platformFilter]
          : masterKeywords;

      const taskInput = {
        searchTerms: scopedKeywords,
        queries: scopedKeywords,
        ...(body.input && typeof body.input === "object" ? body.input : {}),
      };
      const run = await runApifyTask(body.taskId, taskInput);
      return NextResponse.json({
        ok: true,
        message: "Triggered centralized Apify task run with active account keywords",
        runId: run.runId,
        datasetId: run.datasetId,
        accountsIncluded: profiles.map((p) => p.slug),
        keywordsFed: scopedKeywords,
      });
    }

    const sources = await ensureApifySources(supabase);
    let items: any[] = [];
    let datasetId: string | null = null;
    let syncRunIds: string[] = [];

    const webhookDatasetId =
      body?.resource?.defaultDatasetId ||
      body?.eventData?.defaultDatasetId ||
      body?.defaultDatasetId ||
      body?.datasetId;

    if (body?.action === "sync") {
      const rawPlatform = typeof body?.platform === "string" ? body.platform.toLowerCase() : "";
      if (rawPlatform === "x") {
        return NextResponse.json(
          { error: "X scraping is currently disabled." },
          { status: 400 },
        );
      }
      if (!(rawPlatform in APIFY_PLATFORM_ACTORS)) {
        return NextResponse.json(
          { error: `Invalid or missing platform for sync. Expected one of: ${Object.keys(APIFY_PLATFORM_ACTORS).join(", ")}` },
          { status: 400 },
        );
      }
      const platform = rawPlatform as PlatformSourceKey;
      const scopedKeywords = masterKeywordsByPlatform[platform]?.length
        ? masterKeywordsByPlatform[platform]
        : masterKeywords;
      const limit = Math.min(25, Math.max(1, Number(body?.limit ?? 10)));
      const queryIndex = Math.max(0, Number(body?.queryIndex ?? 0));
      const syncResult = await runPlatformApifyScrape(platform, scopedKeywords, limit, queryIndex);
      syncRunIds = syncResult.runIds;
      datasetId = syncResult.datasetIds[0] ?? null;
      items = syncResult.items;
    } else if (webhookDatasetId) {
      datasetId = webhookDatasetId;
      items = await fetchApifyDatasetItems(webhookDatasetId, 200);
    } else if (Array.isArray(body?.items)) {
      items = body.items;
    }

    const defaultSearchTerm = typeof body?.defaultSearchTerm === "string" ? body.defaultSearchTerm.trim() : "";
    if (defaultSearchTerm) {
      items = items.map((item) => ({ ...item, searchTerm: item?.searchTerm || defaultSearchTerm }));
    }

    if (!items.length) {
      return NextResponse.json({
        ok: true,
        message: "No items to ingest",
        datasetId,
      });
    }

    let insertedPosts = 0;
    let insertedComments = 0;
    let skippedUnmatched = 0;
    const matchedByOrg: Record<string, number> = {};

    for (const item of items) {
      const candidates = normalizeApifyItem(item, sources);
      for (const candidate of candidates) {
        const itemTargetSlug = typeof item?.organizationSlug === "string" ? item.organizationSlug.trim() : undefined;
        const itemExplicitOrg = itemTargetSlug ? profiles.find((p) => p.slug === itemTargetSlug) ?? null : explicitOrg;
        const orgMatches = matchOrganizationsForItem(
          candidate.matchHaystack,
          profiles,
          itemExplicitOrg,
          candidate.platform,
        );

        if (!orgMatches.length) {
          skippedUnmatched++;
          continue;
        }

        for (const { profile, matchedTerms } of orgMatches) {
          const row = {
            organization_id: profile.id,
            source_id: candidate.sourceId,
            external_id: candidate.externalId,
            platform: candidate.platform,
            community: candidate.community,
            author: candidate.author,
            title: candidate.title,
            content: candidate.content,
            original_url: candidate.originalUrl,
            published_at: candidate.publishedAt,
            detected_at: new Date().toISOString(),
            matched_filter: matchedTerms[0] === "direct_workspace_target" ? candidate.matchedFilter : matchedTerms.join(", "),
            status: "new",
            source_analysis: candidate.sourceAnalysis,
            raw_payload: candidate.rawPayload,
            thread_key: candidate.threadKey,
            is_thread_root: candidate.isThreadRoot,
          };

          const { error } = await supabase
            .from("opportunities")
            .upsert(row, { onConflict: "organization_id,source_id,external_id", ignoreDuplicates: true });

          if (!error) {
            if (candidate.kind === "post") insertedPosts++;
            else insertedComments++;
            matchedByOrg[profile.slug] = (matchedByOrg[profile.slug] ?? 0) + 1;
          }
        }
      }
    }

    await upsertGlobalSetting(supabase, "apify_last_run", {
      at: new Date().toISOString(),
      datasetId,
      postsIngested: insertedPosts,
      commentsIngested: insertedComments,
      skippedUnmatched,
      matchedByOrg,
      totalItemsProcessed: items.length,
    });

    return NextResponse.json({
      ok: true,
      datasetId,
      runIds: syncRunIds,
      postsIngested: insertedPosts,
      commentsIngested: insertedComments,
      skippedUnmatched,
      matchedByOrg,
      totalItemsReceived: items.length,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Apify ingestion failed" },
      { status: 500 },
    );
  }
}
