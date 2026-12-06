import { NextResponse } from "next/server";
import { getSessionContext, isCronAuthorized } from "@/lib/auth";
import { TenantNotFoundError, updateOrganizationStatus } from "@/lib/repository";

export async function POST(request: Request) {
  try {
    const session = await getSessionContext(request);
    const cron = isCronAuthorized(request);
    if (!session && !cron) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session && session.role !== "admin" && !cron) {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    const contentType = request.headers.get("content-type") || "";
    let id = "";
    let status = "";

    if (contentType.includes("application/json")) {
      const body = await request.json();
      id = typeof body.id === "string" ? body.id.trim() : "";
      status = typeof body.status === "string" ? body.status.trim() : "";
    } else {
      const formData = await request.formData();
      id = String(formData.get("id") || "").trim();
      status = String(formData.get("status") || "").trim();
    }

    if (!id || (status !== "trial" && status !== "active" && status !== "inactive")) {
      return NextResponse.json(
        { error: "Valid organization id and status ('trial' | 'active' | 'inactive') are required." },
        { status: 400 },
      );
    }

    const organization = await updateOrganizationStatus(id, status);
    return contentType.includes("application/json")
      ? NextResponse.json({ ok: true, organization })
      : NextResponse.redirect(new URL("/workspaces", request.url), { status: 303 });
  } catch (error) {
    if (error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update workspace status" },
      { status: 500 },
    );
  }
}
