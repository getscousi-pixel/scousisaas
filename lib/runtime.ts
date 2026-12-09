export function isLiveMode() {
  return process.env.APP_MODE === "live" && hasSupabase();
}

export function hasSupabase() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function hasOpenAI() {
  return Boolean(process.env.OPENAI_API_KEY);
}

export function hasSyften() {
  return Boolean(process.env.SYFTEN_API_TOKEN);
}

export function hasYouTube() {
  return Boolean(process.env.YOUTUBE_API_KEY);
}

export function hasApify() {
  return Boolean(process.env.APIFY_API_TOKEN);
}

export function hasYouTubeOAuth() {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export function hasRedditOAuth() {
  return Boolean(process.env.REDDIT_CLIENT_ID?.trim() && process.env.REDDIT_CLIENT_SECRET?.trim());
}

export function hasRedditPublishing() {
  if (hasRedditOAuth()) return true;
  if (process.env.REDDIT_PUBLISHING_ENABLED !== "true") return false;
  return Boolean(process.env.REDDIT_DEVVIT_APP_SLUG || (process.env.REDDIT_CLIENT_ID && process.env.REDDIT_CLIENT_SECRET && process.env.REDDIT_REFRESH_TOKEN));
}

export function connectionStatus() {
  return {
    mode: isLiveMode() ? "live" : "demo",
    supabase: hasSupabase(),
    openai: hasOpenAI(),
    syften: hasSyften(),
    youtube: hasYouTube(),
    youtubeOAuth: hasYouTubeOAuth(),
    redditOAuth: hasRedditOAuth(),
    apify: hasApify(),
    redditPublishing: hasRedditPublishing(),
    netlify: Boolean(process.env.URL || process.env.SITE_ID || process.env.SITE_NAME || process.env.NETLIFY || process.env.DEPLOY_ID),
  };
}
