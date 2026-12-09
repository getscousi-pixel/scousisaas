import { NextResponse } from "next/server";
import { OAUTH_STATE_COOKIE } from "../connect/route";
import { upsertConnectedOAuthAccount } from "@/lib/oauth/accounts";
import { verifyOAuthState } from "@/lib/oauth/crypto";
import { exchangeRedditCode, fetchRedditProfile } from "@/lib/oauth/reddit";
import { exchangeYouTubeCode, fetchYouTubeProfile } from "@/lib/oauth/youtube";
import type { OAuthPlatform } from "@/lib/types";

function parseCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function isOAuthPlatform(value: string): value is OAuthPlatform {
  return value === "youtube" || value === "reddit";
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ platform: string }> },
) {
  const { platform: rawPlatform } = await params;
  const platform = rawPlatform.toLowerCase();
  const url = new URL(request.url);
  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || url.origin).replace(/\/+$/, "");

  if (!isOAuthPlatform(platform)) {
    return NextResponse.redirect(`${siteBase}/channels?oauth_error=unsupported_platform`);
  }

  const providerError = url.searchParams.get("error");
  if (providerError) {
    const res = NextResponse.redirect(
      `${siteBase}/channels?oauth_error=${encodeURIComponent(providerError)}&platform=${platform}`,
    );
    res.cookies.delete(OAUTH_STATE_COOKIE);
    return res;
  }

  const code = url.searchParams.get("code") || "";
  const stateParam = url.searchParams.get("state") || "";
  const cookieState = parseCookie(request.headers.get("cookie"), OAUTH_STATE_COOKIE) || "";

  const verifiedState = verifyOAuthState(stateParam);
  const verifiedCookie = verifyOAuthState(cookieState);
  if (
    !code ||
    !verifiedState ||
    !verifiedCookie ||
    verifiedState.nonce !== verifiedCookie.nonce ||
    verifiedState.platform !== platform
  ) {
    const res = NextResponse.redirect(`${siteBase}/channels?oauth_error=invalid_state&platform=${platform}`);
    res.cookies.delete(OAUTH_STATE_COOKIE);
    return res;
  }

  try {
    if (platform === "youtube") {
      const tokens = await exchangeYouTubeCode(code, url.origin);
      const profile = await fetchYouTubeProfile(tokens.accessToken);
      await upsertConnectedOAuthAccount({
        organizationId: verifiedState.organizationId,
        platform: "youtube",
        accountId: profile.accountId,
        accountName: profile.accountName,
        accountHandle: profile.accountHandle,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
        scopes: tokens.scope ? tokens.scope.split(/\s+/).filter(Boolean) : ["youtube.force-ssl"],
      });
    } else {
      const tokens = await exchangeRedditCode(code, url.origin);
      const profile = await fetchRedditProfile(tokens.accessToken);
      await upsertConnectedOAuthAccount({
        organizationId: verifiedState.organizationId,
        platform: "reddit",
        accountId: profile.accountId,
        accountName: profile.accountName,
        accountHandle: profile.accountHandle,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
        scopes: tokens.scope ? tokens.scope.split(/[\s,]+/).filter(Boolean) : ["identity", "submit", "read"],
      });
    }

    const res = NextResponse.redirect(`${siteBase}/channels?oauth_connected=${platform}`);
    res.cookies.delete(OAUTH_STATE_COOKIE);
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "OAuth callback failed";
    const res = NextResponse.redirect(
      `${siteBase}/channels?oauth_error=${encodeURIComponent(msg)}&platform=${platform}`,
    );
    res.cookies.delete(OAUTH_STATE_COOKIE);
    return res;
  }
}
