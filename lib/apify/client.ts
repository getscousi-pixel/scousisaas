export type ApifyPlatform = "reddit" | "x" | "linkedin" | "facebook" | "instagram" | "youtube";

export const APIFY_PLATFORM_ACTORS: Record<ApifyPlatform, { actorId: string; name: string }> = {
  reddit: { actorId: "oqKJdeZfASeRTHvFC", name: "red_crawler/reddit-search" },
  x: { actorId: "61RPP7dywgiy0JPD0", name: "apidojo/tweet-scraper" },
  linkedin: { actorId: "buIWk2uOUzTmcLsuB", name: "harvestapi/linkedin-post-search" },
  facebook: { actorId: "TMBawM4LZpKN15DZX", name: "scraper_one/facebook-posts-search" },
  instagram: { actorId: "reGe1ST3OBgYZSsZJ", name: "apify/instagram-hashtag-scraper" },
  youtube: { actorId: "nfyn3ecod9uCDaoVH", name: "api-ninja/youtube-search-scraper" },
};

export type ApifyInstagramItem = {
  id?: string;
  type?: string;
  shortCode?: string;
  caption?: string;
  hashtags?: string[];
  mentions?: string[];
  url?: string;
  commentsCount?: number;
  latestComments?: Array<{
    id?: string;
    text?: string;
    ownerUsername?: string;
    timestamp?: string;
    [key: string]: unknown;
  }>;
  ownerUsername?: string;
  ownerFullName?: string;
  timestamp?: string;
  inputUrl?: string;
  [key: string]: unknown;
};

export function getApifyToken(): string {
  const token = process.env.APIFY_API_TOKEN;
  if (!token) throw new Error("APIFY_API_TOKEN is not configured");
  return token;
}

export async function fetchApifyDatasetItems(datasetId: string, limit = 100): Promise<any[]> {
  const token = getApifyToken();
  const url = `https://api.apify.com/v2/datasets/${datasetId}/items?token=${token}&limit=${limit}`;
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to fetch Apify dataset (${response.status}): ${errorText}`);
  }
  const items = await response.json();
  return Array.isArray(items) ? items : [];
}

export async function runApifyTask(
  taskId: string,
  input?: Record<string, unknown>,
): Promise<{ runId: string; datasetId?: string }> {
  const token = getApifyToken();
  const url = `https://api.apify.com/v2/actor-tasks/${taskId}/runs?token=${token}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: input ? JSON.stringify(input) : undefined,
    cache: "no-store",
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to trigger Apify task (${response.status}): ${errorText}`);
  }
  const data = await response.json();
  return {
    runId: data.data.id,
    datasetId: data.data.defaultDatasetId,
  };
}

async function runApifyActorSync(
  actorId: string,
  input: Record<string, unknown>,
  waitSeconds = 20,
  itemLimit = 25,
): Promise<{ runId: string; status: string; datasetId?: string; items: any[] }> {
  const token = getApifyToken();
  const url = `https://api.apify.com/v2/acts/${actorId}/runs?token=${token}&waitForFinish=${waitSeconds}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    cache: "no-store",
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to run Apify actor ${actorId} (${response.status}): ${errorText}`);
  }
  const payload = await response.json();
  const run = payload.data;
  const datasetId = run?.defaultDatasetId as string | undefined;
  const items =
    run?.status === "SUCCEEDED" && datasetId
      ? await fetchApifyDatasetItems(datasetId, itemLimit)
      : [];
  return {
    runId: run?.id ?? "",
    status: run?.status ?? "UNKNOWN",
    datasetId,
    items,
  };
}

/** Scrape live social posts for a given platform using active customer keywords/hashtags. */
export async function runPlatformApifyScrape(
  platform: ApifyPlatform,
  rawKeywords: string[],
  limit = 10,
  queryIndex = 0,
): Promise<{ runIds: string[]; datasetIds: string[]; items: any[] }> {
  const keywords = Array.from(new Set(rawKeywords.map((k) => k.trim()).filter(Boolean))).slice(0, 5);
  if (!keywords.length) {
    return { runIds: [], datasetIds: [], items: [] };
  }
  const activeQuery = keywords[queryIndex % keywords.length];

  const actorId = APIFY_PLATFORM_ACTORS[platform].actorId;
  const runIds: string[] = [];
  const datasetIds: string[] = [];
  const collected: any[] = [];

  if (platform === "x") {
    const res = await runApifyActorSync(
      actorId,
      { searchTerms: keywords, maxItems: limit, sort: "Latest" },
      20,
      limit,
    );
    if (res.runId) runIds.push(res.runId);
    if (res.datasetId) datasetIds.push(res.datasetId);
    collected.push(...res.items);
    return { runIds, datasetIds, items: collected };
  }

  if (platform === "linkedin") {
    const res = await runApifyActorSync(
      actorId,
      { searchQueries: keywords, maxPosts: limit, postedLimit: "month" },
      22,
      limit,
    );
    if (res.runId) runIds.push(res.runId);
    if (res.datasetId) datasetIds.push(res.datasetId);
    collected.push(...res.items);
    return { runIds, datasetIds, items: collected };
  }

  if (platform === "instagram") {
    const hashtags = keywords.map((k) => k.replace(/^#/, "").replace(/\s+/g, "").toLowerCase()).filter(Boolean);
    const res = await runApifyActorSync(
      actorId,
      { hashtags, resultsType: "posts", resultsLimit: limit },
      22,
      limit,
    );
    if (res.runId) runIds.push(res.runId);
    if (res.datasetId) datasetIds.push(res.datasetId);
    collected.push(...res.items);
    return { runIds, datasetIds, items: collected };
  }

  // Single-query actors: reddit, facebook, youtube
  const primaryQuery = activeQuery;
  if (platform === "reddit") {
    const res = await runApifyActorSync(
      actorId,
      {
        search_type: "posts",
        search_query: primaryQuery,
        search_sort: "relevance",
        search_time_filter: "month",
        search_limit: limit,
      },
      20,
      limit,
    );
    if (res.runId) runIds.push(res.runId);
    if (res.datasetId) datasetIds.push(res.datasetId);
    collected.push(...res.items.map((item) => ({ ...item, searchTerm: item.searchTerm || primaryQuery })));
  } else if (platform === "facebook") {
    const res = await runApifyActorSync(
      actorId,
      { query: primaryQuery, resultsCount: limit, searchType: "top" },
      22,
      limit,
    );
    if (res.runId) runIds.push(res.runId);
    if (res.datasetId) datasetIds.push(res.datasetId);
    collected.push(...res.items.map((item) => ({ ...item, searchTerm: item.searchTerm || primaryQuery })));
  } else if (platform === "youtube") {
    const ytLimit = Math.max(20, limit);
    const res = await runApifyActorSync(
      actorId,
      { query: primaryQuery, maxResults: ytLimit, type: "video", sortBy: "relevance" },
      22,
      limit,
    );
    if (res.runId) runIds.push(res.runId);
    if (res.datasetId) datasetIds.push(res.datasetId);
    collected.push(...res.items.map((item) => ({ ...item, searchQuery: item.searchQuery || primaryQuery })));
  }

  return { runIds, datasetIds, items: collected };
}

export type ApifyActorRunSummary = {
  id: string;
  actId: string;
  actorName: string;
  status: string;
  startedAt: string | null;
  finishedAt: string | null;
  defaultDatasetId: string | null;
};

export type ApifyUsageOverview = {
  username: string;
  planTier: string;
  monthlyLimitUsd: number;
  monthlyUsedUsd: number;
  remainingUsd: number;
  cycleEndAt: string | null;
  recentRuns: ApifyActorRunSummary[];
  error?: string;
};

const ACTOR_NAME_BY_ID = new Map<string, string>(
  Object.entries(APIFY_PLATFORM_ACTORS).map(([platform, info]) => [info.actorId, `${platform} (${info.name})`]),
);

/** Fetch live Apify account credit limits, monthly spend, and recent actor runs. */
export async function getApifyUsageOverview(): Promise<ApifyUsageOverview | null> {
  const token = process.env.APIFY_API_TOKEN;
  if (!token) return null;

  try {
    const [meRes, limitsRes, runsRes] = await Promise.all([
      fetch(`https://api.apify.com/v2/users/me?token=${token}`, { cache: "no-store" }),
      fetch(`https://api.apify.com/v2/users/me/limits?token=${token}`, { cache: "no-store" }),
      fetch(`https://api.apify.com/v2/actor-runs?token=${token}&limit=10&desc=true`, { cache: "no-store" }),
    ]);

    const meData = meRes.ok ? (await meRes.json())?.data : null;
    const limitsData = limitsRes.ok ? (await limitsRes.json())?.data : null;
    const runsData = runsRes.ok ? (await runsRes.json())?.data?.items : [];

    const monthlyLimitUsd = Number(limitsData?.limits?.maxMonthlyUsageUsd ?? meData?.plan?.maxMonthlyUsageUsd ?? 5);
    const monthlyUsedUsd = Number(limitsData?.current?.monthlyUsageUsd ?? 0);
    const remainingUsd = Math.max(0, Number((monthlyLimitUsd - monthlyUsedUsd).toFixed(2)));

    const recentRuns: ApifyActorRunSummary[] = Array.isArray(runsData)
      ? runsData.map((r: any) => ({
          id: String(r.id ?? ""),
          actId: String(r.actId ?? ""),
          actorName: ACTOR_NAME_BY_ID.get(String(r.actId ?? "")) ?? String(r.actId ?? "Actor"),
          status: String(r.status ?? "UNKNOWN"),
          startedAt: typeof r.startedAt === "string" ? r.startedAt : null,
          finishedAt: typeof r.finishedAt === "string" ? r.finishedAt : null,
          defaultDatasetId: typeof r.defaultDatasetId === "string" ? r.defaultDatasetId : null,
        }))
      : [];

    return {
      username: String(meData?.username ?? "apify"),
      planTier: String(meData?.plan?.id ?? "FREE"),
      monthlyLimitUsd,
      monthlyUsedUsd,
      remainingUsd,
      cycleEndAt: typeof limitsData?.monthlyUsageCycle?.endAt === "string" ? limitsData.monthlyUsageCycle.endAt : null,
      recentRuns,
    };
  } catch (err) {
    return {
      username: "apify",
      planTier: "UNKNOWN",
      monthlyLimitUsd: 0,
      monthlyUsedUsd: 0,
      remainingUsd: 0,
      cycleEndAt: null,
      recentRuns: [],
      error: err instanceof Error ? err.message : "Could not reach Apify API",
    };
  }
}
