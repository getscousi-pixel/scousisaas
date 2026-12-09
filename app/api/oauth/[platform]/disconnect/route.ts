import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { disconnectConnectedOAuthAccount } from "@/lib/oauth/accounts";
import { getActiveOrganization } from "@/lib/repository";
import type { OAuthPlatform } from "@/lib/types";
import { getRequestWorkspaceSlug } from "@/lib/workspace";

function isOAuthPlatform(value: string): value is OAuthPlatform {
  return value === "youtube" || value === "reddit";
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ platform: string }> },
) {
  try {
    const session = await getSessionContext(request);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { platform: rawPlatform } = await params;
    const platform = rawPlatform.toLowerCase();
    if (!isOAuthPlatform(platform)) {
      return NextResponse.json({ error: "Unsupported OAuth platform" }, { status: 400 });
    }

    const slug = await getRequestWorkspaceSlug(request);
    const org = await getActiveOrganization(slug);
    await disconnectConnectedOAuthAccount(org.id, platform);

    return NextResponse.json({ ok: true, platform });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not disconnect account" },
      { status: 500 },
    );
  }
}
