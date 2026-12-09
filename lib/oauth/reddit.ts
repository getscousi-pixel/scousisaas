export type RedditTokenResult = {
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  scope?: string;
};

export function getRedditOAuthConfig() {
  const clientId = process.env.REDDIT_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.REDDIT_CLIENT_SECRET?.trim() || "";
  const userAgent = process.env.REDDIT_USER_AGENT?.trim() || "web:scousi:v1.0 (by /u/scousi)";
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    userAgent,
  };
}

export function getRedditRedirectUri(origin: string): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || origin).replace(/\/+$/, "");
  return `${base}/api/oauth/reddit/callback`;
}

export function buildRedditAuthUrl(origin: string, state: string): string {
  const { clientId } = getRedditOAuthConfig();
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    state,
    redirect_uri: getRedditRedirectUri(origin),
    duration: "permanent",
    scope: "identity submit read",
  });
  return `https://www.reddit.com/api/v1/authorize?${params.toString()}`;
}

function redditBasicAuthHeader(clientId: string, clientSecret: string): string {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
}

export async function exchangeRedditCode(code: string, origin: string): Promise<RedditTokenResult> {
  const { clientId, clientSecret, userAgent } = getRedditOAuthConfig();
  const res = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      Authorization: redditBasicAuthHeader(clientId, clientSecret),
      "User-Agent": userAgent,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: getRedditRedirectUri(origin),
    }),
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || "Failed to exchange Reddit OAuth code");
  }
  return {
    accessToken: String(data.access_token),
    refreshToken: typeof data.refresh_token === "string" ? data.refresh_token : undefined,
    expiresIn: Number(data.expires_in ?? 3600),
    scope: typeof data.scope === "string" ? data.scope : undefined,
  };
}

export async function refreshRedditToken(refreshToken: string): Promise<RedditTokenResult> {
  const { clientId, clientSecret, userAgent } = getRedditOAuthConfig();
  const res = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      Authorization: redditBasicAuthHeader(clientId, clientSecret),
      "User-Agent": userAgent,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || "Failed to refresh Reddit access token");
  }
  return {
    accessToken: String(data.access_token),
    refreshToken: typeof data.refresh_token === "string" ? data.refresh_token : undefined,
    expiresIn: Number(data.expires_in ?? 3600),
    scope: typeof data.scope === "string" ? data.scope : undefined,
  };
}

export async function fetchRedditProfile(accessToken: string): Promise<{
  accountId: string;
  accountName: string;
  accountHandle: string;
}> {
  const { userAgent } = getRedditOAuthConfig();
  const res = await fetch("https://oauth.reddit.com/api/v1/me", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "User-Agent": userAgent,
    },
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok || !data?.name) {
    throw new Error(data?.message || "Could not read Reddit profile");
  }
  const username = String(data.name);
  return {
    accountId: String(data.id || username),
    accountName: username,
    accountHandle: `u/${username}`,
  };
}

export function resolveRedditThingId(params: {
  originalUrl?: string | null;
  externalId?: string | null;
  rawPayload?: any;
  threadKey?: string | null;
}): string | null {
  const rawName = params.rawPayload?.name;
  if (typeof rawName === "string" && /^t[13]_[a-z0-9]+$/i.test(rawName)) {
    return rawName;
  }
  if (params.originalUrl) {
    try {
      const parsed = new URL(params.originalUrl);
      const parts = parsed.pathname.split("/").filter(Boolean);
      const cIdx = parts.findIndex((p) => p === "comments");
      // /r/<sub>/comments/<postId>/<slug>/<commentId>
      if (cIdx >= 0) {
        const postId = parts[cIdx + 1];
        const commentId = parts[cIdx + 3];
        if (commentId && /^[a-z0-9]+$/i.test(commentId)) return `t1_${commentId}`;
        if (postId && /^[a-z0-9]+$/i.test(postId)) return `t3_${postId}`;
      }
    } catch {
      // fallback below
    }
  }
  if (params.threadKey?.startsWith("reddit:")) {
    const id = params.threadKey.slice("reddit:".length).replace(/^rd_/, "");
    if (/^[a-z0-9]+$/i.test(id)) return `t3_${id}`;
  }
  if (params.externalId) {
    const cleaned = params.externalId.replace(/^rd_/, "");
    if (/^[a-z0-9]+$/i.test(cleaned)) return `t3_${cleaned}`;
  }
  return null;
}

export async function postRedditReply(params: {
  accessToken: string;
  originalUrl?: string | null;
  externalId?: string | null;
  rawPayload?: any;
  threadKey?: string | null;
  text: string;
}): Promise<{ externalCommentId: string; commentUrl: string | null }> {
  const { userAgent } = getRedditOAuthConfig();
  const thingId = resolveRedditThingId(params);
  if (!thingId) {
    throw new Error("Could not extract Reddit thread or comment ID (thing_id)");
  }

  const res = await fetch("https://oauth.reddit.com/api/comment", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "User-Agent": userAgent,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      api_type: "json",
      thing_id: thingId,
      text: params.text,
    }),
    cache: "no-store",
  });

  const data = await res.json();
  const errors = data?.json?.errors;
  if (!res.ok || (Array.isArray(errors) && errors.length > 0)) {
    const msg = Array.isArray(errors) && errors.length > 0
      ? errors.map((e: unknown) => (Array.isArray(e) ? e.join(": ") : String(e))).join("; ")
      : data?.message || `Reddit API error (${res.status})`;
    throw new Error(msg);
  }

  const thing = data?.json?.data?.things?.[0]?.data;
  const externalCommentId = String(thing?.id || thing?.name || `${thingId}_reply`);
  const permalink = typeof thing?.permalink === "string" ? `https://www.reddit.com${thing.permalink}` : params.originalUrl || null;
  return {
    externalCommentId,
    commentUrl: permalink,
  };
}
