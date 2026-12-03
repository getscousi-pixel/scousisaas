import { NextResponse } from "next/server";
import { getSessionContext, isCronAuthorized } from "@/lib/auth";
import { listOrganizations } from "@/lib/repository";
import { WORKSPACE_COOKIE } from "@/lib/workspace";

export async function POST(request: Request) {
  try {
    const session = await getSessionContext(request);
    const cron = isCronAuthorized(request);
    if (!session && !cron) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session && session.role !== "admin" && !cron) {
      return NextResponse.json({ error: "Admin access required to switch accounts" }, { status: 403 });
    }

    const contentType = request.headers.get("content-type") || "";
    let slug = "";
    if (contentType.includes("application/json")) {
      const body = await request.json();
      slug = typeof body.slug === "string" ? body.slug.trim() : "";
    } else {
      const formData = await request.formData();
      slug = String(formData.get("slug") || "").trim();
    }

    if (!slug) {
      return NextResponse.json({ error: "Organization slug is required" }, { status: 400 });
    }

    const orgs = await listOrganizations();
    const match = orgs.find((o) => o.slug === slug);
    if (!match) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }

    const res = contentType.includes("application/json")
      ? NextResponse.json({ ok: true, organization: match })
      : NextResponse.redirect(new URL("/dashboard", request.url));

    res.cookies.set(WORKSPACE_COOKIE, match.slug, {
      path: "/",
      sameSite: "lax",
      httpOnly: false,
      maxAge: 60 * 60 * 24 * 30,
    });

    return res;
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to switch workspace" },
      { status: 500 },
    );
  }
}
