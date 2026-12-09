export type YouTubeTokenResult = {
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  scope?: string;
};

export function getGoogleOAuthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
  };
}

export function getYouTubeRedirectUri(origin: string): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || origin).replace(/\/+$/, "");
  return `${base}/api/oauth/youtube/callback`;
}

export function buildYouTubeAuthUrl(origin: string, state: string): string {
  const { clientId } = getGoogleOAuthConfig();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getYouTubeRedirectUri(origin),
    response_type: "code",
    scope: "https://www.googleapis.com/auth/youtube.force-ssl https://www.googleapis.com/auth/youtube.readonly",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeYouTubeCode(code: string, origin: string): Promise<YouTubeTokenResult> {
  const { clientId, clientSecret } = getGoogleOAuthConfig();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: getYouTubeRedirectUri(origin),
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || "Failed to exchange Google OAuth code");
  }
  return {
    accessToken: String(data.access_token),
    refreshToken: typeof data.refresh_token === "string" ? data.refresh_token : undefined,
    expiresIn: Number(data.expires_in ?? 3600),
    scope: typeof data.scope === "string" ? data.scope : undefined,
  };
}

export async function refreshYouTubeToken(refreshToken: string): Promise<YouTubeTokenResult> {
  const { clientId, clientSecret } = getGoogleOAuthConfig();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || "Failed to refresh Google access token");
  }
  return {
    accessToken: String(data.access_token),
    expiresIn: Number(data.expires_in ?? 3600),
    scope: typeof data.scope === "string" ? data.scope : undefined,
  };
}

export async function fetchYouTubeProfile(accessToken: string): Promise<{
  accountId: string;
  accountName: string;
  accountHandle: string;
}> {
  const res = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || "Could not read YouTube channel profile");
  }
  const channel = Array.isArray(data?.items) ? data.items[0] : null;
  if (!channel) {
    throw new Error("No YouTube channel found for this Google account");
  }
  const title = String(channel.snippet?.title || "YouTube channel");
  const customUrl = typeof channel.snippet?.customUrl === "string" ? channel.snippet.customUrl : title;
  return {
    accountId: String(channel.id),
    accountName: title,
    accountHandle: customUrl.startsWith("@") ? customUrl : `@${customUrl.replace(/\s+/g, "")}`,
  };
}

export function extractYouTubeVideoId(originalUrl: string | null | undefined, threadKey?: string | null): string | null {
  if (threadKey?.startsWith("youtube:")) {
    return threadKey.slice("youtube:".length) || null;
  }
  if (!originalUrl) return null;
  try {
    const parsed = new URL(originalUrl);
    if (parsed.hostname.includes("youtu.be")) {
      return parsed.pathname.replace(/^\//, "").split("/")[0] || null;
    }
    const v = parsed.searchParams.get("v");
    if (v) return v;
    const parts = parsed.pathname.split("/").filter(Boolean);
    const idx = parts.findIndex((p) => p === "shorts" || p === "embed" || p === "live");
    if (idx >= 0 && parts[idx + 1]) return parts[idx + 1];
  } catch {
    return null;
  }
  return null;
}

export async function postYouTubeReply(params: {
  accessToken: string;
  originalUrl: string | null | undefined;
  threadKey?: string | null;
  parentCommentId?: string | null;
  text: string;
}): Promise<{ externalCommentId: string; commentUrl: string | null }> {
  const { accessToken, originalUrl, threadKey, parentCommentId, text } = params;
  const videoId = extractYouTubeVideoId(originalUrl, threadKey);

  if (parentCommentId) {
    const res = await fetch("https://www.googleapis.com/youtube/v3/comments?part=snippet", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        snippet: {
          parentId: parentCommentId,
          textOriginal: text,
        },
      }),
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok || !data?.id) {
      throw new Error(data?.error?.message || "YouTube comment reply failed");
    }
    return {
      externalCommentId: String(data.id),
      commentUrl: videoId ? `https://www.youtube.com/watch?v=${videoId}&lc=${data.id}` : originalUrl || null,
    };
  }

  if (!videoId) {
    throw new Error("Could not determine YouTube video ID from this opportunity URL");
  }

  const res = await fetch("https://www.googleapis.com/youtube/v3/commentThreads?part=snippet", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      snippet: {
        videoId,
        topLevelComment: {
          snippet: {
            textOriginal: text,
          },
        },
      },
    }),
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok || !data?.id) {
    throw new Error(data?.error?.message || "YouTube comment creation failed");
  }
  const commentId = String(data.snippet?.topLevelComment?.id || data.id);
  return {
    externalCommentId: commentId,
    commentUrl: `https://www.youtube.com/watch?v=${videoId}&lc=${commentId}`,
  };
}
