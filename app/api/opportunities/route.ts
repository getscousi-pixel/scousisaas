import { NextResponse } from "next/server";
import { getSessionContext, isCronAuthorized } from "@/lib/auth";
import { getActiveOrganization, listOpportunities } from "@/lib/repository";
import { getRequestWorkspaceSlug } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await getSessionContext(request);
    if (!session && !isCronAuthorized(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const slug = await getRequestWorkspaceSlug(request);
    const org = await getActiveOrganization(slug);
    const opportunities = await listOpportunities({ organizationId: org.id });

    return NextResponse.json({
      ok: true,
      organization: { id: org.id, slug: org.slug, name: org.name },
      count: opportunities.length,
      opportunities,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to list opportunities" },
      { status: 500 },
    );
  }
}
