import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { generateNonce, signOAuthState } from "@/lib/oauth/crypto";
import { buildRedditAuthUrl, getRedditOAuthConfig } from "@/lib/oauth/reddit";
import { buildYouTubeAuthUrl, getGoogleOAuthConfig } from "@/lib/oauth/youtube";
import { getActiveOrganization } from "@/lib/repository";
import { isLiveMode } from "@/lib/runtime";
import type { OAuthPlatform } from "@/lib/types";
import { getRequestWorkspaceSlug } from "@/lib/workspace";

export const OAUTH_STATE_COOKIE = "scousi_oauth_state";

function isOAuthPlatform(value: string): value is OAuthPlatform {
  return value === "youtube" || value === "reddit";
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ platform: string }> },
) {
  const { platform: rawPlatform } = await params;
  const platform = rawPlatform.toLowerCase();
  const origin = new URL(request.url).origin;
  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || origin).replace(/\/+$/, "");

  if (!isOAuthPlatform(platform)) {
    return NextResponse.redirect(`${siteBase}/channels?oauth_error=unsupported_platform`);
  }

  const session = await getSessionContext(request);
  if (!session) {
    return NextResponse.redirect(`${siteBase}/login`);
  }

  if (!isLiveMode()) {
    return NextResponse.redirect(`${siteBase}/channels?oauth_error=demo_mode&platform=${platform}`);
  }

  const configured =
    platform === "youtube" ? getGoogleOAuthConfig().configured : getRedditOAuthConfig().configured;
  if (!configured) {
    return NextResponse.redirect(`${siteBase}/channels?oauth_error=missing_config&platform=${platform}`);
  }

  const slug = await getRequestWorkspaceSlug(request);
  const org = await getActiveOrganization(slug);

  const state = signOAuthState({
    platform,
    organizationId: org.id,
    userId: session.userId,
    nonce: generateNonce(),
    exp: Date.now() + 10 * 60 * 1000,
  });

  const authUrl =
    platform === "youtube"
      ? buildYouTubeAuthUrl(origin, state)
      : buildRedditAuthUrl(origin, state);

  const res = NextResponse.redirect(authUrl);
  res.cookies.set(OAUTH_STATE_COOKIE, state, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 600,
  });
  return res;
}
