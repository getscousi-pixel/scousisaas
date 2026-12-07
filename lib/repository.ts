import { demoOpportunities, demoProducts } from "./demo-data";
import { hasOpenAI, hasSyften, hasApify, isLiveMode } from "./runtime";
import type { ActivityItem, AutomationStatus, OpportunityStatus, OpportunityView, Organization, PlatformKeywordsMap, Product, ThreadItem } from "./types";
import { cleanSourceText, relativeTime } from "./utils";
import { createAdminClient } from "./supabase/admin";
import { routeProducts } from "./routing/product-router";
import { getActiveWorkspaceSlug } from "./workspace";

export class TenantNotFoundError extends Error {
  status = 404;
  constructor(message = "Resource not found in active workspace") {
    super(message);
    this.name = "TenantNotFoundError";
  }
}

export type TenantSettings = {
  brandVoice: string | null;
  brandVoicePreset: string | null;
  responsePolicy: Record<string, unknown> | null;
  keywords: string[];
  platformKeywords: PlatformKeywordsMap;
  competitors: string[];
  enabledChannels: string[];
};

function avatarFromRow(row: any): string | null {
  const item = row?.raw_payload?.item ?? {};
  const values = [
    item.author_avatar,
    item.authorAvatar,
    item.avatar,
    item.profile_image,
    item.profileImage,
    item.author_image,
    item.authorImage,
    row?.source_analysis?.avatar,
  ];
  return values.find((value) => typeof value === "string" && /^https?:\/\//i.test(value)) ?? null;
}

function pickFiniteNumber(...candidates: unknown[]): number | null {
  for (const val of candidates) {
    if (typeof val === "number" && Number.isFinite(val)) return Math.max(0, Math.round(val));
    if (typeof val === "string" && /^\d+(\.\d+)?$/.test(val.trim())) {
      return Math.max(0, Math.round(Number(val.trim())));
    }
  }
  return null;
}

function extractEngagement(row: any): { likes: number | null; comments: number | null } {
  const sa = row?.source_analysis ?? {};
  const raw = row?.raw_payload ?? {};
  const item = raw?.item ?? raw;
  const likes = pickFiniteNumber(
    sa.likesCount,
    sa.likeCount,
    sa.likes,
    sa.upVotes,
    sa.engagement?.likes,
    item?.likesCount,
    item?.likeCount,
    item?.likes,
    item?.reactionsCount,
    item?.upVotes,
    item?.ups,
    item?.score,
    item?.engagement?.likes,
  );
  const comments = pickFiniteNumber(
    sa.commentsCount,
    sa.numberOfComments,
    sa.replyCount,
    sa.engagement?.comments,
    item?.commentsCount,
    item?.numberOfComments,
    item?.num_comments,
    item?.replyCount,
    item?.commentCount,
    item?.comments,
    item?.engagement?.comments,
  );
  return { likes, comments };
}

function detectRowPlatform(row: any): string {
  const url = typeof row.original_url === "string" ? row.original_url.toLowerCase() : "";
  if (url.includes("x.com") || url.includes("twitter.com")) return "x";
  if (url.includes("facebook.com") || url.includes("fb.com") || url.includes("fb.watch")) return "facebook";
  if (url.includes("linkedin.com")) return "linkedin";
  if (url.includes("instagram.com")) return "instagram";
  if (url.includes("reddit.com")) return "reddit";
  if (url.includes("youtube.com") || url.includes("youtu.be")) return "youtube";
  return row.platform || "unknown";
}

function mapOpportunity(row: any, productRows: Product[]): OpportunityView {
  const rawClassification = Array.isArray(row.classifications) ? row.classifications[0] : row.classifications;
  const classification = rawClassification
    ? {
        ...rawClassification,
        recommended_product_keys: Array.isArray(rawClassification.recommended_product_keys)
          ? rawClassification.recommended_product_keys
          : rawClassification.recommended_product_key
            ? [rawClassification.recommended_product_key]
            : [],
        response_mode: rawClassification.response_mode || "recommend_only",
        answer_confidence: Number(rawClassification.answer_confidence ?? 0),
      }
    : null;
  const drafts = Array.isArray(row.drafts) ? [...row.drafts] : [];
  const latestDraft = drafts.sort((a: any, b: any) => (b.version ?? 0) - (a.version ?? 0))[0] ?? null;
  const routed =
    classification && classification.should_reply && classification.response_mode !== "do_not_reply"
      ? routeProducts(classification, productRows)
      : [];

  return {
    id: row.id,
    organization_id: row.organization_id,
    platform: detectRowPlatform(row),
    community: row.community,
    author: row.author,
    author_avatar_url: avatarFromRow(row),
    title: cleanSourceText(row.title),
    content: cleanSourceText(row.content),
    original_url: row.original_url,
    published_at: row.published_at,
    detected_at: row.detected_at,
    relativeTime: relativeTime(row.detected_at),
    status: row.status,
    matched_filter: row.matched_filter,
    thread_key: row.thread_key ?? null,
    is_thread_root: row.is_thread_root ?? true,
    suppression_reason: row.suppression_reason ?? null,
    engagement: extractEngagement(row),
    classification,
    product: routed[0] ?? null,
    products: routed,
    draft: latestDraft,
  } satisfies OpportunityView;
}

const fallbackOrganization: Organization = {
  id: "demo-org-mediqo",
  name: "MediQo Health",
  slug: "mediqo-health",
  website: "https://mediqo.health",
  plan: "pro",
  status: "active",
  description: "Australian healthcare AI suite for GP, dental, and allied health clinics.",
  offer: "Start with a free 14-day clinic trial or complimentary clinic phone audit.",
  keywords: [
    "AI scribe Australia",
    "ambient scribe",
    "clinical documentation",
    "practice manager software",
    "RACGP accreditation",
    "MBS billing",
    "Heidi vs Lyrebird",
  ],
  competitors: ["Heidi Health", "Lyrebird Health"],
  created_at: new Date().toISOString(),
};

export async function listOrganizations(): Promise<Organization[]> {
  if (!isLiveMode()) return [fallbackOrganization];
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("organizations")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Organization[];
}

export async function getActiveOrganization(slug?: string): Promise<Organization> {
  if (!isLiveMode()) return fallbackOrganization;
  const targetSlug = slug || (await getActiveWorkspaceSlug());
  const orgs = await listOrganizations();
  return orgs.find((org) => org.slug === targetSlug) ?? orgs[0] ?? fallbackOrganization;
}

async function resolveOrganizationId(organizationId?: string): Promise<string> {
  if (organizationId) return organizationId;
  const org = await getActiveOrganization();
  return org.id;
}

const DEFAULT_CHANNELS = ["reddit", "linkedin", "facebook", "instagram", "youtube"];

export async function getTenantSettings(organizationId?: string): Promise<TenantSettings> {
  if (!isLiveMode()) {
    return {
      brandVoice: "Warm, credible Australian healthcare peer tone.",
      brandVoicePreset: "friendly_conversational",
      responsePolicy: { default: "answer_and_recommend", no_forced_promotion: true },
      keywords: fallbackOrganization.keywords ?? [],
      platformKeywords: {},
      competitors: fallbackOrganization.competitors ?? [],
      enabledChannels: DEFAULT_CHANNELS,
    };
  }
  const orgId = await resolveOrganizationId(organizationId);
  const supabase = createAdminClient();
  const [{ data, error }, { data: orgRow }] = await Promise.all([
    supabase.from("settings").select("key,value").eq("organization_id", orgId),
    supabase.from("organizations").select("platform_keywords").eq("id", orgId).maybeSingle(),
  ]);
  if (error) throw error;

  const map = new Map((data ?? []).map((r: any) => [r.key, r.value]));
  const voice = map.get("brand_voice") as { text?: string; presetKey?: string } | undefined;
  const policy = map.get("response_policy") as Record<string, unknown> | undefined;
  const keywords = map.get("keywords");
  const platformKwSetting = map.get("platform_keywords");
  const competitors = map.get("competitors");
  const enabledChannels = map.get("enabled_channels");

  return {
    brandVoice: typeof voice?.text === "string" ? voice.text : null,
    brandVoicePreset: typeof voice?.presetKey === "string" ? voice.presetKey : "friendly_conversational",
    responsePolicy: policy ?? null,
    keywords: Array.isArray(keywords) ? keywords : [],
    platformKeywords:
      (orgRow?.platform_keywords as PlatformKeywordsMap) ||
      (platformKwSetting && typeof platformKwSetting === "object" ? (platformKwSetting as PlatformKeywordsMap) : {}),
    competitors: Array.isArray(competitors) ? competitors : [],
    enabledChannels: (Array.isArray(enabledChannels) ? enabledChannels.map(String) : DEFAULT_CHANNELS).filter((ch) => ch !== "x"),
  };
}

export async function listOpportunities(
  options: { includeSuppressed?: boolean; organizationId?: string } = {},
): Promise<OpportunityView[]> {
  if (!isLiveMode()) {
    if (options.organizationId && options.organizationId !== fallbackOrganization.id) return [];
    return demoOpportunities.map((row) => ({ ...row, organization_id: fallbackOrganization.id, author_avatar_url: null }));
  }
  const orgId = await resolveOrganizationId(options.organizationId);
  const supabase = createAdminClient();
  const [{ data, error }, { data: products, error: prodError }] = await Promise.all([
    supabase
      .from("opportunities")
      .select(`*, classifications(*), drafts(*)`)
      .eq("organization_id", orgId)
      .order("detected_at", { ascending: false })
      .limit(200),
    supabase.from("products").select("*").eq("organization_id", orgId).eq("active", true),
  ]);
  if (error) throw error;
  if (prodError) throw prodError;

  const productRows = (products ?? []) as Product[];
  const rows = (data ?? []).map((row: any) => mapOpportunity(row, productRows));
  return options.includeSuppressed
    ? rows
    : rows.filter((row) => !["thread_context_only", "manual_dismissed", "youtube_video_source"].includes(row.suppression_reason ?? ""));
}

export async function getOpportunity(id: string, organizationId?: string): Promise<OpportunityView | null> {
  if (!isLiveMode()) {
    if (organizationId && organizationId !== fallbackOrganization.id) return null;
    const demo = demoOpportunities.find((x) => x.id === id);
    return demo ? { ...demo, organization_id: fallbackOrganization.id, author_avatar_url: null } : null;
  }
  const orgId = await resolveOrganizationId(organizationId);
  const supabase = createAdminClient();

  const [{ data: row, error }, { data: products }] = await Promise.all([
    supabase
      .from("opportunities")
      .select(`*, classifications(*), drafts(*)`)
      .eq("id", id)
      .eq("organization_id", orgId)
      .single(),
    supabase.from("products").select("*").eq("organization_id", orgId).eq("active", true),
  ]);
  if (error || !row) return null;

  const opportunity = mapOpportunity(row, (products ?? []) as Product[]);
  const rawClassification = Array.isArray(row.classifications) ? row.classifications[0] : row.classifications;
  const drafts = Array.isArray(row.drafts) ? row.drafts : [];

  const [{ data: actions }, { data: events }] = await Promise.all([
    supabase
      .from("actions")
      .select("*")
      .eq("opportunity_id", id)
      .eq("organization_id", orgId)
      .order("created_at", { ascending: true }),
    supabase.from("events").select("*").eq("opportunity_id", id).order("created_at", { ascending: true }),
  ]);

  if (opportunity.thread_key) {
    const { data: threadRows } = await supabase
      .from("opportunities")
      .select("id,author,content,original_url,detected_at,is_thread_root,status,suppression_reason,raw_payload,source_analysis")
      .eq("organization_id", orgId)
      .eq("thread_key", opportunity.thread_key)
      .order("is_thread_root", { ascending: false })
      .order("detected_at", { ascending: true });

    opportunity.thread_items = (threadRows ?? []).map((item: any) => ({
      id: item.id,
      author: item.author,
      author_avatar_url: avatarFromRow(item),
      content: cleanSourceText(item.content),
      original_url: item.original_url,
      detected_at: item.detected_at,
      relativeTime: relativeTime(item.detected_at),
      is_thread_root: Boolean(item.is_thread_root),
      status: item.status,
      suppression_reason: item.suppression_reason ?? null,
    } satisfies ThreadItem));
  }

  const activity: ActivityItem[] = [
    {
      id: `detected-${id}`,
      type: "detected",
      label: "Detected by listening engine",
      detail: opportunity.thread_key ? `Grouped as ${opportunity.thread_key}` : opportunity.matched_filter || null,
      created_at: opportunity.detected_at,
    },
  ];

  if (rawClassification?.updated_at || rawClassification?.created_at) {
    activity.push({
      id: `classification-${id}`,
      type: "classified",
      label: rawClassification.should_reply ? "AI classified opportunity" : "AI did not queue a reply",
      detail: rawClassification.reason || null,
      created_at: rawClassification.updated_at || rawClassification.created_at,
    });
  }

  for (const draft of drafts) {
    if (!draft?.created_at) continue;
    activity.push({
      id: `draft-${draft.id || draft.version}`,
      type: "draft",
      label: draft.status === "edited" ? "Draft edited" : draft.status === "approved" ? "Draft approved" : "AI draft generated",
      detail: draft.model ? `Version ${draft.version ?? 1} • ${draft.model}` : `Version ${draft.version ?? 1}`,
      created_at: draft.created_at,
    });
  }

  for (const action of actions ?? []) {
    activity.push({
      id: `action-${action.id}`,
      type: action.action_type,
      label: action.action_type.replaceAll("_", " "),
      detail: action.external_url || null,
      created_at: action.created_at,
    });
  }

  for (const event of events ?? []) {
    activity.push({
      id: `event-${event.id}`,
      type: event.event_type,
      label: event.event_type.replaceAll("_", " "),
      detail: event.message,
      created_at: event.created_at,
    });
  }

  opportunity.activity = activity.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  return opportunity;
}

export async function getAutomationStatus(organizationId?: string): Promise<AutomationStatus> {
  if (!isLiveMode()) {
    return {
      syftenConnected: false,
      openAIConnected: false,
      youtubeConnected: false,
      apifyConnected: true,
      lastSyftenCheck: null,
      lastYouTubeCheck: null,
      lastApifyCheck: null,
      lastPipelineRun: null,
      lastSyftenCursor: null,
      newToday: 0,
    };
  }

  const orgId = await resolveOrganizationId(organizationId);
  const supabase = createAdminClient();
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const [{ data: settings }, { count }] = await Promise.all([
    supabase
      .from("settings")
      .select("key,value")
      .is("organization_id", null)
      .in("key", ["syften_cursor", "syften_last_run", "youtube_last_run", "pipeline_last_run", "apify_last_run"]),
    supabase
      .from("opportunities")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .gte("detected_at", today.toISOString()),
  ]);

  const values = new Map((settings ?? []).map((row: any) => [row.key, row.value]));
  const syftenRun: any = values.get("syften_last_run");
  const youtubeRun: any = values.get("youtube_last_run");
  const pipelineRun: any = values.get("pipeline_last_run");
  const apifyRun: any = values.get("apify_last_run");
  const cursor: any = values.get("syften_cursor");

  return {
    syftenConnected: Boolean(syftenRun?.at || cursor?.matched_on || hasSyften()),
    openAIConnected: Boolean(pipelineRun?.at || hasOpenAI()),
    youtubeConnected: Boolean(youtubeRun?.at && youtubeRun?.ok !== false && (!Array.isArray(youtubeRun?.errors) || youtubeRun.errors.length === 0)),
    apifyConnected: Boolean(apifyRun?.at || hasApify()),
    lastSyftenCheck: syftenRun?.at ?? null,
    lastYouTubeCheck: youtubeRun?.at ?? null,
    lastApifyCheck: apifyRun?.at ?? null,
    lastPipelineRun: pipelineRun?.at ?? null,
    lastSyftenCursor: cursor?.matched_on ?? null,
    newToday: count ?? 0,
  };
}

export async function listProducts(organizationId?: string): Promise<Product[]> {
  if (!isLiveMode()) {
    if (organizationId && organizationId !== fallbackOrganization.id) return [];
    return demoProducts;
  }
  const orgId = await resolveOrganizationId(organizationId);
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("organization_id", orgId)
    .order("priority");
  if (error) throw error;
  return data ?? [];
}

export async function getNextOpportunityId(currentId: string, organizationId?: string): Promise<string | null> {
  const activeStatuses = new Set<OpportunityStatus>(["new", "classified", "qualified", "ignored", "drafted", "awaiting_review"]);
  const priority: Record<string, number> = {
    awaiting_review: 0,
    drafted: 0,
    qualified: 1,
    new: 1,
    classified: 1,
    ignored: 2,
  };

  const opportunities = (await listOpportunities({ organizationId }))
    .filter((row) => activeStatuses.has(row.status))
    .sort((a, b) => {
      const rank = (priority[a.status] ?? 9) - (priority[b.status] ?? 9);
      if (rank !== 0) return rank;
      return new Date(b.detected_at).getTime() - new Date(a.detected_at).getTime();
    });

  const currentIndex = opportunities.findIndex((row) => row.id === currentId);
  if (currentIndex >= 0) return opportunities[currentIndex + 1]?.id ?? null;
  return opportunities[0]?.id ?? null;
}

export async function dismissOpportunity(id: string, organizationId?: string) {
  if (!isLiveMode()) return { mode: "demo" as const };
  const orgId = await resolveOrganizationId(organizationId);
  const supabase = createAdminClient();

  const { data: current, error: readError } = await supabase
    .from("opportunities")
    .select("id,organization_id,status,suppression_reason,thread_key")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (readError) throw readError;
  if (!current) throw new TenantNotFoundError("Opportunity not found in active workspace");

  const { error } = await supabase
    .from("opportunities")
    .update({
      status: "ignored",
      suppression_reason: "manual_dismissed",
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("organization_id", orgId);
  if (error) throw error;

  const { error: actionError } = await supabase.from("actions").insert({
    organization_id: current.organization_id,
    opportunity_id: id,
    action_type: "dismissed",
    metadata: {
      source: "dashboard",
      previous_status: current.status,
      previous_suppression_reason: current.suppression_reason,
      thread_key: current.thread_key,
    },
  });
  if (actionError) throw actionError;

  return { mode: "live" as const };
}

export async function promoteOpportunity(id: string, organizationId?: string) {
  if (!isLiveMode()) return { mode: "demo" as const };
  const orgId = await resolveOrganizationId(organizationId);
  const supabase = createAdminClient();

  const { data: current, error: readError } = await supabase
    .from("opportunities")
    .select("id,organization_id,status,suppression_reason,thread_key")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (readError) throw readError;
  if (!current) throw new TenantNotFoundError("Opportunity not found in active workspace");

  const { error } = await supabase
    .from("opportunities")
    .update({
      status: "awaiting_review",
      suppression_reason: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("organization_id", orgId);
  if (error) throw error;

  const { error: actionError } = await supabase.from("actions").insert({
    organization_id: current.organization_id,
    opportunity_id: id,
    action_type: "manual_reply_override",
    metadata: {
      source: "dashboard",
      previous_status: current.status,
      previous_suppression_reason: current.suppression_reason,
      thread_key: current.thread_key,
      feedback_for_rules: true,
    },
  });
  if (actionError) throw actionError;

  return { mode: "live" as const };
}

const FLAGGED_COMPETITORS_KEY = "flagged_competitor_authors";

function normalizeAuthorKey(name: string | null | undefined): string {
  return (name || "").trim().replace(/^[@u/]+/i, "").toLowerCase();
}

export async function getFlaggedCompetitorAuthors(organizationId?: string): Promise<string[]> {
  if (!isLiveMode()) return [];
  const orgId = await resolveOrganizationId(organizationId);
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("settings")
    .select("value")
    .eq("organization_id", orgId)
    .eq("key", FLAGGED_COMPETITORS_KEY)
    .maybeSingle();
  return Array.isArray(data?.value) ? data.value.map(String).filter(Boolean) : [];
}

export async function flagOpportunityAsCompetitor(id: string, organizationId?: string) {
  if (!isLiveMode()) return { mode: "demo" as const, author: null as string | null, flaggedOthers: 0 };
  const orgId = await resolveOrganizationId(organizationId);
  const supabase = createAdminClient();

  const { data: current, error: readError } = await supabase
    .from("opportunities")
    .select("id,organization_id,author,status,suppression_reason")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (readError) throw readError;
  if (!current) throw new TenantNotFoundError("Opportunity not found in active workspace");

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("opportunities")
    .update({ status: "competitor", suppression_reason: "competitor_post", updated_at: now })
    .eq("id", id)
    .eq("organization_id", orgId);
  if (error) throw error;

  let flaggedOthers = 0;
  const authorName = typeof current.author === "string" ? current.author.trim() : "";
  const authorKey = normalizeAuthorKey(authorName);
  if (authorKey && authorKey !== "unknown user") {
    const existingList = await getFlaggedCompetitorAuthors(orgId);
    const hasAuthor = existingList.some((a) => normalizeAuthorKey(a) === authorKey);
    if (!hasAuthor) {
      await upsertTenantSetting(orgId, FLAGGED_COMPETITORS_KEY, [...existingList, authorName]);
    }

    const { data: sameAuthorRows } = await supabase
      .from("opportunities")
      .select("id,author,status")
      .eq("organization_id", orgId)
      .in("status", ["new", "classified", "qualified", "drafted", "awaiting_review", "ignored"]);

    const otherIds = (sameAuthorRows ?? [])
      .filter((r: any) => r.id !== id && normalizeAuthorKey(r.author) === authorKey)
      .map((r: any) => r.id);

    if (otherIds.length > 0) {
      await supabase
        .from("opportunities")
        .update({ status: "competitor", suppression_reason: "competitor_post", updated_at: now })
        .in("id", otherIds)
        .eq("organization_id", orgId);
      flaggedOthers = otherIds.length;
    }
  }

  await supabase.from("actions").insert({
    organization_id: orgId,
    opportunity_id: id,
    action_type: "flagged_competitor",
    metadata: { source: "dashboard", author: authorName || null, flagged_others: flaggedOthers },
  });

  return { mode: "live" as const, author: authorName || null, flaggedOthers };
}

export async function unflagCompetitorOpportunity(id: string, organizationId?: string) {
  if (!isLiveMode()) return { mode: "demo" as const };
  const orgId = await resolveOrganizationId(organizationId);
  const supabase = createAdminClient();

  const { data: current, error: readError } = await supabase
    .from("opportunities")
    .select("id,organization_id,author")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (readError) throw readError;
  if (!current) throw new TenantNotFoundError("Opportunity not found in active workspace");

  const { error } = await supabase
    .from("opportunities")
    .update({ status: "awaiting_review", suppression_reason: null, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", orgId);
  if (error) throw error;

  const authorKey = normalizeAuthorKey(current.author);
  if (authorKey) {
    const existingList = await getFlaggedCompetitorAuthors(orgId);
    const nextList = existingList.filter((a) => normalizeAuthorKey(a) !== authorKey);
    if (nextList.length !== existingList.length) {
      await upsertTenantSetting(orgId, FLAGGED_COMPETITORS_KEY, nextList);
    }
  }

  await supabase.from("actions").insert({
    organization_id: orgId,
    opportunity_id: id,
    action_type: "unflagged_competitor",
    metadata: { source: "dashboard", author: current.author || null },
  });

  return { mode: "live" as const };
}

export async function removeFlaggedCompetitorAuthor(authorName: string, organizationId?: string) {
  if (!isLiveMode()) return;
  const orgId = await resolveOrganizationId(organizationId);
  const targetKey = normalizeAuthorKey(authorName);
  const existingList = await getFlaggedCompetitorAuthors(orgId);
  const nextList = existingList.filter((a) => normalizeAuthorKey(a) !== targetKey);
  await upsertTenantSetting(orgId, FLAGGED_COMPETITORS_KEY, nextList);
}

export async function updateOpportunity(
  id: string,
  payload: { status: OpportunityStatus; draft_body?: string },
  organizationId?: string,
) {
  if (!isLiveMode()) return { mode: "demo" as const };
  const orgId = await resolveOrganizationId(organizationId);
  const supabase = createAdminClient();

  const { data: existing, error: readError } = await supabase
    .from("opportunities")
    .select("id,organization_id")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (readError) throw readError;
  if (!existing) throw new TenantNotFoundError("Opportunity not found in active workspace");

  const { error } = await supabase
    .from("opportunities")
    .update({ status: payload.status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", orgId);
  if (error) throw error;

  if (typeof payload.draft_body === "string") {
    const { data: current } = await supabase
      .from("drafts")
      .select("id,version,body,status")
      .eq("opportunity_id", id)
      .eq("organization_id", orgId)
      .order("version", { ascending: false })
      .limit(1);
    const latest = current?.[0];
    if (latest?.body === payload.draft_body) {
      if (payload.status === "approved" && latest.status !== "approved") {
        const { error: updateDraftError } = await supabase
          .from("drafts")
          .update({ status: "approved" })
          .eq("id", latest.id)
          .eq("organization_id", orgId);
        if (updateDraftError) throw updateDraftError;
      }
    } else {
      const version = (latest?.version ?? 0) + 1;
      const { error: draftError } = await supabase.from("drafts").insert({
        organization_id: existing.organization_id,
        opportunity_id: id,
        version,
        body: payload.draft_body,
        status: payload.status === "approved" ? "approved" : "edited",
        model: "human_edit",
      });
      if (draftError) throw draftError;
    }
  }

  const { error: actionError } = await supabase.from("actions").insert({
    organization_id: existing.organization_id,
    opportunity_id: id,
    action_type: payload.status,
    metadata: { source: "dashboard", manual_posting: payload.status === "posted" },
  });
  if (actionError) throw actionError;

  return { mode: "live" as const };
}


export type OnboardingPayload = {
  brandName: string;
  website: string;
  plan: "starter" | "growth" | "pro";
  status?: "trial" | "active";
  description: string;
  offer: string;
  keywords: string[];
  platformKeywords?: PlatformKeywordsMap;
  competitors: string[];
  brandVoicePreset?: string;
  enabledChannels?: string[];
  billingEmail?: string;
  woocommerceOrderId?: string;
  woocommerceSubscriptionId?: string;
  products?: Array<{
    name?: string;
    kind?: "product" | "service" | "company";
    description?: string;
    url?: string;
    actionUrl?: string;
    offer?: string;
    keywords?: string[];
  }>;
};

function slugifyBrand(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || `workspace-${Date.now()}`;
}

function normalizeWebsite(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export async function createOrganizationFromOnboarding(input: OnboardingPayload): Promise<Organization> {
  const brandName = input.brandName.trim();
  const website = normalizeWebsite(input.website);
  const keywords = input.keywords.map((k) => k.trim()).filter(Boolean);
  const competitors = input.competitors.map((c) => c.trim()).filter(Boolean);
  const baseSlug = slugifyBrand(brandName);

  if (!isLiveMode()) {
    return {
      id: `demo-org-${baseSlug}`,
      name: brandName,
      slug: baseSlug,
      website,
      plan: input.plan,
      status: "trial",
      description: input.description.trim(),
      offer: input.offer.trim(),
      keywords,
      competitors,
      created_at: new Date().toISOString(),
    };
  }

  const supabase = createAdminClient();
  const { data: existingSlugs } = await supabase
    .from("organizations")
    .select("slug")
    .ilike("slug", `${baseSlug}%`);

  const used = new Set((existingSlugs ?? []).map((r: any) => String(r.slug)));
  let slug = baseSlug;
  let counter = 2;
  while (used.has(slug)) {
    slug = `${baseSlug}-${counter++}`;
  }

  const status = input.status === "active" ? "active" : "trial";
  const autoPostingEnabled = input.plan !== "starter";
  const platformKeywords = input.platformKeywords ?? {};

  const { data: org, error: orgError } = await supabase
    .from("organizations")
    .insert({
      name: brandName,
      slug,
      website,
      plan: input.plan,
      status,
      auto_posting_enabled: autoPostingEnabled,
      description: input.description.trim(),
      offer: input.offer.trim(),
      keywords,
      platform_keywords: platformKeywords,
      competitors,
      billing_email: input.billingEmail ?? null,
      woocommerce_order_id: input.woocommerceOrderId ?? null,
      woocommerce_subscription_id: input.woocommerceSubscriptionId ?? null,
    })
    .select("*")
    .single();
  if (orgError || !org) throw orgError || new Error("Failed to create organization");

  if (Array.isArray(input.products) && input.products.length > 0) {
    for (const item of input.products) {
      if (!item?.name?.trim()) continue;
      await upsertWorkspaceProduct(org.id, {
        name: item.name.trim(),
        kind: item.kind === "service" || item.kind === "company" ? item.kind : "product",
        description: item.description?.trim() || `${item.name.trim()} by ${brandName}`,
        url: item.url || website || null,
        actionUrl: item.actionUrl || null,
        offer: item.offer || input.offer,
        intentKeys: Array.isArray(item.keywords) && item.keywords.length ? item.keywords : keywords,
        active: true,
      });
    }
  } else {
    const intentKeys = keywords.map((k) => k.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")).filter(Boolean);
    const { error: productError } = await supabase.from("products").insert({
      organization_id: org.id,
      key: "primary_offer",
      name: brandName,
      description: input.description.trim() || `${brandName} primary solution`,
      url: website || null,
      intent_keys: intentKeys.length ? intentKeys : ["general_inquiry"],
      priority: 10,
      active: true,
      metadata: {
        kind: "company",
        offer: input.offer.trim(),
        claims: input.description.trim() ? [input.description.trim()] : [],
      },
    });
    if (productError) throw productError;
  }

  const brandVoiceText = `Helpful, human, non-salesy peer tone for ${brandName}. Answer the person's question genuinely first, and mention ${brandName}${input.offer.trim() ? ` (${input.offer.trim()})` : ""} naturally only when relevant.`;
  const presetKey = input.brandVoicePreset || "friendly_conversational";
  const settingsRows: Array<{ organization_id: string; key: string; value: unknown }> = [
    { organization_id: org.id, key: "brand_voice", value: { presetKey, text: brandVoiceText } },
    { organization_id: org.id, key: "keywords", value: keywords },
    { organization_id: org.id, key: "platform_keywords", value: platformKeywords },
    { organization_id: org.id, key: "competitors", value: competitors },
    {
      organization_id: org.id,
      key: "response_policy",
      value: {
        default: "answer_and_recommend",
        low_answer_confidence: "recommend_only",
        sensitive: "do_not_reply",
        no_forced_promotion: true,
      },
    },
  ];
  if (Array.isArray(input.enabledChannels) && input.enabledChannels.length) {
    settingsRows.push({ organization_id: org.id, key: "enabled_channels", value: input.enabledChannels });
  }
  const { error: settingsError } = await supabase.from("settings").insert(settingsRows);
  if (settingsError) throw settingsError;

  return org as Organization;
}

export async function updateOrganizationStatus(
  id: string,
  status: "trial" | "active" | "inactive",
): Promise<Organization> {
  if (!isLiveMode()) {
    return { ...fallbackOrganization, id, status };
  }
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("organizations")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error || !data) throw new TenantNotFoundError("Organization not found");
  return data as Organization;
}


export async function upsertTenantSetting(
  organizationId: string,
  key: string,
  value: unknown,
): Promise<void> {
  const supabase = createAdminClient();
  const { data: existing, error: findError } = await supabase
    .from("settings")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("key", key)
    .maybeSingle();
  if (findError) throw findError;

  const now = new Date().toISOString();
  if (existing?.id) {
    const { error } = await supabase.from("settings").update({ value, updated_at: now }).eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("settings").insert({ organization_id: organizationId, key, value, updated_at: now });
    if (error) throw error;
  }
}

export async function updateWorkspaceConfig(
  organizationId: string,
  input: {
    description?: string;
    offer?: string;
    keywords?: string[];
    platformKeywords?: PlatformKeywordsMap;
    competitors?: string[];
    brandVoicePreset?: string;
    brandVoiceText?: string;
    enabledChannels?: string[];
  },
): Promise<Organization> {
  if (!isLiveMode()) {
    return {
      ...fallbackOrganization,
      id: organizationId,
      description: input.description ?? fallbackOrganization.description,
      offer: input.offer ?? fallbackOrganization.offer,
      keywords: input.keywords ?? fallbackOrganization.keywords,
      platform_keywords: input.platformKeywords ?? fallbackOrganization.platform_keywords,
      competitors: input.competitors ?? fallbackOrganization.competitors,
    };
  }

  const supabase = createAdminClient();
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof input.description === "string") patch.description = input.description.trim();
  if (typeof input.offer === "string") patch.offer = input.offer.trim();
  if (Array.isArray(input.keywords)) patch.keywords = input.keywords.map((k) => k.trim()).filter(Boolean);
  if (input.platformKeywords && typeof input.platformKeywords === "object") {
    patch.platform_keywords = input.platformKeywords;
  }
  if (Array.isArray(input.competitors)) patch.competitors = input.competitors.map((c) => c.trim()).filter(Boolean);

  const { data: org, error } = await supabase
    .from("organizations")
    .update(patch)
    .eq("id", organizationId)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!org) throw new TenantNotFoundError("Workspace not found");

  if (Array.isArray(input.keywords)) {
    await upsertTenantSetting(organizationId, "keywords", patch.keywords);
  }
  if (input.platformKeywords && typeof input.platformKeywords === "object") {
    await upsertTenantSetting(organizationId, "platform_keywords", input.platformKeywords);
  }
  if (Array.isArray(input.competitors)) {
    await upsertTenantSetting(organizationId, "competitors", patch.competitors);
  }
  if (typeof input.brandVoicePreset === "string" || typeof input.brandVoiceText === "string") {
    const current = await getTenantSettings(organizationId);
    await upsertTenantSetting(organizationId, "brand_voice", {
      presetKey: input.brandVoicePreset || current.brandVoicePreset || "friendly_conversational",
      text: typeof input.brandVoiceText === "string" ? input.brandVoiceText.trim() : current.brandVoice || "",
    });
  }
  if (Array.isArray(input.enabledChannels)) {
    await upsertTenantSetting(
      organizationId,
      "enabled_channels",
      input.enabledChannels.map((c) => c.trim().toLowerCase()).filter(Boolean),
    );
  }

  return org as Organization;
}

export async function upsertWorkspaceProduct(
  organizationId: string,
  input: {
    id?: string;
    key?: string;
    name: string;
    kind?: "product" | "service" | "company";
    description: string;
    url?: string | null;
    actionUrl?: string | null;
    offer?: string;
    intentKeys: string[];
    active?: boolean;
  },
): Promise<Product> {
  const cleanUrl = input.url?.trim()
    ? /^https?:\/\//i.test(input.url.trim())
      ? input.url.trim()
      : `https://${input.url.trim()}`
    : null;
  const cleanActionUrl = input.actionUrl?.trim()
    ? /^https?:\/\//i.test(input.actionUrl.trim())
      ? input.actionUrl.trim()
      : `https://${input.actionUrl.trim()}`
    : "";
  const intentKeys = input.intentKeys.map((k) => k.trim()).filter(Boolean);
  const generatedKey =
    (input.key?.trim() || input.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 48) || `offer_${Date.now()}`;

  if (!isLiveMode()) {
    return {
      id: input.id || `demo-prod-${Date.now()}`,
      key: generatedKey,
      name: input.name.trim(),
      description: input.description.trim(),
      url: cleanUrl,
      intent_keys: intentKeys,
      active: input.active ?? true,
      priority: 25,
      metadata: {
        kind: input.kind || "product",
        offer: input.offer?.trim() || "",
        action_url: cleanActionUrl,
      },
    };
  }

  const supabase = createAdminClient();
  const metadata = {
    kind: input.kind || "product",
    offer: input.offer?.trim() || "",
    action_url: cleanActionUrl,
  };

  if (input.id) {
    const { data, error } = await supabase
      .from("products")
      .update({
        name: input.name.trim(),
        description: input.description.trim(),
        url: cleanUrl,
        intent_keys: intentKeys,
        active: input.active ?? true,
        metadata,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.id)
      .eq("organization_id", organizationId)
      .select("*")
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new TenantNotFoundError("Product not found in active workspace");
    return data as Product;
  }

  const { data, error } = await supabase
    .from("products")
    .upsert(
      {
        organization_id: organizationId,
        key: generatedKey,
        name: input.name.trim(),
        description: input.description.trim(),
        url: cleanUrl,
        intent_keys: intentKeys,
        priority: 50,
        active: input.active ?? true,
        metadata,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "organization_id,key" },
    )
    .select("*")
    .single();
  if (error) throw error;
  return data as Product;
}

export async function toggleWorkspaceProduct(
  organizationId: string,
  productId: string,
  active: boolean,
): Promise<Product> {
  if (!isLiveMode()) {
    return { ...demoProducts[0], id: productId, active };
  }
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("products")
    .update({ active, updated_at: new Date().toISOString() })
    .eq("id", productId)
    .eq("organization_id", organizationId)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new TenantNotFoundError("Product not found in active workspace");
  return data as Product;
}
