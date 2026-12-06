import { NextResponse } from "next/server";
import { getSessionContext, isCronAuthorized } from "@/lib/auth";
import { getActiveOrganization, removeFlaggedCompetitorAuthor } from "@/lib/repository";
import { getRequestWorkspaceSlug } from "@/lib/workspace";

export async function POST(request: Request) {
  try {
    const session = await getSessionContext(request);
    if (!session && !isCronAuthorized(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const contentType = request.headers.get("content-type") || "";
    const author = contentType.includes("application/json")
      ? String((await request.json().catch(() => ({})))?.author || "").trim()
      : String((await request.formData()).get("author") || "").trim();

    if (!author) {
      return NextResponse.json({ error: "Author name is required" }, { status: 400 });
    }

    const slug = await getRequestWorkspaceSlug(request);
    const org = await getActiveOrganization(slug);
    await removeFlaggedCompetitorAuthor(author, org.id);

    return contentType.includes("application/json")
      ? NextResponse.json({ ok: true, organizationId: org.id, removed: author })
      : NextResponse.redirect(new URL("/competitors", request.url), { status: 303 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to remove flagged competitor" },
      { status: 500 },
    );
  }
}
