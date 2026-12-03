import { NextResponse } from "next/server";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";
import { WORKSPACE_COOKIE } from "@/lib/workspace";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash") || "";
  const nextPath = url.searchParams.get("next") || "/dashboard";

  if (!tokenHash) {
    return NextResponse.redirect(new URL("/login?error=missing_token", request.url));
  }

  try {
    const publicClient = createPublicClient();
    const { data, error } = await publicClient.auth.verifyOtp({
      token_hash: tokenHash,
      type: "magiclink",
    });

    if (error || !data.session || !data.user) {
      return NextResponse.redirect(new URL("/login?error=invalid_link", request.url));
    }

    const admin = createAdminClient();
    const { data: membership } = await admin
      .from("organization_members")
      .select("organizations(slug)")
      .eq("user_id", data.user.id)
      .limit(1)
      .maybeSingle();

    const relOrg = membership
      ? Array.isArray((membership as any).organizations)
        ? (membership as any).organizations[0]
        : (membership as any).organizations
      : null;

    const safeNext = nextPath.startsWith("/") ? nextPath : "/dashboard";
    const res = NextResponse.redirect(new URL(safeNext, request.url));

    res.cookies.set(ACCESS_TOKEN_COOKIE, data.session.access_token, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
    });
    res.cookies.set(REFRESH_TOKEN_COOKIE, data.session.refresh_token, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30,
    });
    if (relOrg?.slug) {
      res.cookies.set(WORKSPACE_COOKIE, relOrg.slug, {
        path: "/",
        httpOnly: false,
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 30,
      });
    }

    return res;
  } catch {
    return NextResponse.redirect(new URL("/login?error=callback_failed", request.url));
  }
}
