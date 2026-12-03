import { NextResponse } from "next/server";
import { getSessionContext, isCronAuthorized } from "@/lib/auth";
import { createOrganizationFromOnboarding } from "@/lib/repository";

const validPlans = new Set(["starter", "growth", "pro"]);

function parseList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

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
    const body = await request.json();
    const brandName = typeof body.brandName === "string" ? body.brandName.trim() : "";
    const website = typeof body.website === "string" ? body.website.trim() : "";
    const plan = validPlans.has(body.plan) ? body.plan : "growth";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const offer = typeof body.offer === "string" ? body.offer.trim() : "";
    const keywords = parseList(body.keywords);
    const competitors = parseList(body.competitors);
    const brandVoicePreset = typeof body.brandVoicePreset === "string" ? body.brandVoicePreset.trim() : undefined;

    if (!brandName || !website) {
      return NextResponse.json(
        { error: "Brand / Company Name and Website URL are required." },
        { status: 400 },
      );
    }

    const organization = await createOrganizationFromOnboarding({
      brandName,
      website,
      plan,
      description,
      offer,
      keywords,
      competitors,
      brandVoicePreset,
    });

    return NextResponse.json(
      {
        ok: true,
        organization,
        confirmationMessage:
          "Our team is researching and fine-tuning your custom listening filters. Your dashboard will be live within 24 hours.",
      },
      { status: 201 },
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save onboarding request" },
      { status: 500 },
    );
  }
}
