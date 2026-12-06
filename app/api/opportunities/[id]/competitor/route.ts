import { NextResponse } from "next/server";
import { getSessionContext, isCronAuthorized } from "@/lib/auth";
import {
  flagOpportunityAsCompetitor,
  getActiveOrganization,
  TenantNotFoundError,
  unflagCompetitorOpportunity,
} from "@/lib/repository";
import { getRequestWorkspaceSlug } from "@/lib/workspace";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getSessionContext(request);
    if (!session && !isCronAuthorized(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const action = body?.action === "unflag" ? "unflag" : "flag";

    const slug = await getRequestWorkspaceSlug(request);
    const org = await getActiveOrganization(slug);

    const result =
      action === "unflag"
        ? await unflagCompetitorOpportunity(id, org.id)
        : await flagOpportunityAsCompetitor(id, org.id);

    return NextResponse.json({ ok: true, organizationId: org.id, action, ...result });
  } catch (error) {
    if (error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update competitor status" },
      { status: 500 },
    );
  }
}
