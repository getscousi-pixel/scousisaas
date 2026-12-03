import { NextResponse } from "next/server";
import { getSessionContext, isCronAuthorized, type SessionRole } from "@/lib/auth";
import { isLiveMode } from "@/lib/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

/** Provision or update a Scousi login for an existing organization without checkout. */
export async function POST(request: Request) {
  const session = await getSessionContext(request);
  const cron = isCronAuthorized(request);
  if (!cron && session?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: session ? 403 : 401 });
  }
  if (!isLiveMode()) {
    return NextResponse.json({ error: "APP_MODE must be live and Supabase configured" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const organizationSlug =
      typeof body.organizationSlug === "string" && body.organizationSlug.trim()
        ? body.organizationSlug.trim()
        : "mediqo-health";
    const role: SessionRole = body.role === "admin" ? "admin" : "customer";

    if (!email || password.length < 6) {
      return NextResponse.json({ error: "email and password (min 6 chars) are required." }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data: org, error: orgErr } = await supabase
      .from("organizations")
      .select("id, slug, name")
      .eq("slug", organizationSlug)
      .maybeSingle();

    if (orgErr) {
      return NextResponse.json(
        { error: orgErr.message || "Supabase query error", code: orgErr.code, details: orgErr.details, hint: orgErr.hint },
        { status: 500 },
      );
    }
    if (!org) {
      return NextResponse.json({ error: `Organization not found: ${organizationSlug}` }, { status: 404 });
    }

    const { data: userList, error: listErr } = await supabase.auth.admin.listUsers({ perPage: 1000 });
    if (listErr) throw listErr;
    const existing = (userList?.users ?? []).find((u) => u.email?.toLowerCase() === email);

    let userId: string;
    if (existing) {
      const { data: updated, error: updateErr } = await supabase.auth.admin.updateUserById(existing.id, {
        password,
        email_confirm: true,
        app_metadata: { role, organization_id: org.id },
      });
      if (updateErr || !updated?.user) throw updateErr || new Error("Failed to update user");
      userId = updated.user.id;
    } else {
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { role, organization_id: org.id },
      });
      if (createErr || !created?.user) throw createErr || new Error("Failed to create user");
      userId = created.user.id;
    }

    const { error: memberErr } = await supabase.from("organization_members").upsert(
      {
        organization_id: org.id,
        user_id: userId,
        email,
        role,
      },
      { onConflict: "organization_id,user_id" },
    );
    if (memberErr) throw memberErr;

    return NextResponse.json({
      ok: true,
      userId,
      email,
      role,
      organizationSlug: org.slug,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to provision user" },
      { status: 500 },
    );
  }
}
