import { NextResponse } from "next/server";
import { getSessionContext, isCronAuthorized } from "@/lib/auth";
import { getActiveOrganization, getOpportunity, TenantNotFoundError, updateOpportunity } from "@/lib/repository";
import type { OpportunityStatus } from "@/lib/types";
import { getRequestWorkspaceSlug } from "@/lib/workspace";

const allowed = new Set<OpportunityStatus>(["new","classified","qualified","ignored","drafted","awaiting_review","approved","rejected","posted","failed","competitor"]);

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSessionContext(request);
    if (!session && !isCronAuthorized(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    const slug = await getRequestWorkspaceSlug(request);
    const org = await getActiveOrganization(slug);
    const opportunity = await getOpportunity(id, org.id);
    if (!opportunity) {
      return NextResponse.json({ error: "Opportunity not found in active workspace" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, organizationId: org.id, opportunity });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to load opportunity" }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSessionContext(request);
    if (!session && !isCronAuthorized(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    const body = await request.json();
    if (!allowed.has(body.status)) return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    const slug = await getRequestWorkspaceSlug(request);
    const org = await getActiveOrganization(slug);
    const result = await updateOpportunity(
      id,
      { status: body.status, draft_body: typeof body.draft_body === "string" ? body.draft_body : undefined },
      org.id,
    );
    return NextResponse.json({ ok: true, organizationId: org.id, ...result });
  } catch (error) {
    if (error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : "Update failed" }, { status: 500 });
  }
}
