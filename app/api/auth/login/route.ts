import { NextResponse } from "next/server";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "@/lib/auth";
import { isLiveMode } from "@/lib/runtime";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";
import { WORKSPACE_COOKIE } from "@/lib/workspace";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
    }

    if (!isLiveMode()) {
      const res = NextResponse.json({ ok: true, redirectTo: "/dashboard" });
      res.cookies.set(WORKSPACE_COOKIE, "mediqo-health", { path: "/", sameSite: "lax" });
      return res;
    }

    const publicClient = createPublicClient();
    const { data, error } = await publicClient.auth.signInWithPassword({ email, password });
    if (error || !data.session || !data.user) {
      return NextResponse.json({ error: error?.message || "Invalid email or password." }, { status: 401 });
    }

    const admin = createAdminClient();
    const { data: memberships } = await admin
      .from("organization_members")
      .select("organization_id, role, organizations(slug)")
      .eq("user_id", data.user.id)
      .order("created_at", { ascending: true });

    const primary = memberships?.[0] as any;
    const relOrg = primary ? (Array.isArray(primary.organizations) ? primary.organizations[0] : primary.organizations) : null;
    const slug = relOrg?.slug || "mediqo-health";

    const res = NextResponse.json({
      ok: true,
      user: {
        id: data.user.id,
        email: data.user.email,
        role: primary?.role || data.user.app_metadata?.role || "customer",
      },
      redirectTo: "/dashboard",
    });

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
    res.cookies.set(WORKSPACE_COOKIE, slug, {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30,
    });

    return res;
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Sign-in failed" },
      { status: 500 },
    );
  }
}
