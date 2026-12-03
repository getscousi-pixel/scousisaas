import { NextResponse } from "next/server";
import { getSessionContext, isCronAuthorized } from "@/lib/auth";
import {
  getActiveOrganization,
  TenantNotFoundError,
  toggleWorkspaceProduct,
  upsertWorkspaceProduct,
} from "@/lib/repository";
import { getRequestWorkspaceSlug } from "@/lib/workspace";

function parseList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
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
    if (!session && !isCronAuthorized(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (!name) {
      return NextResponse.json({ error: "Product / Service / Company name is required." }, { status: 400 });
    }

    const slug = await getRequestWorkspaceSlug(request);
    const org = await getActiveOrganization(slug);

    const kind = body.kind === "service" || body.kind === "company" ? body.kind : "product";
    const product = await upsertWorkspaceProduct(org.id, {
      id: typeof body.id === "string" ? body.id : undefined,
      key: typeof body.key === "string" ? body.key : undefined,
      name,
      kind,
      description,
      url: typeof body.url === "string" ? body.url : null,
      actionUrl: typeof body.actionUrl === "string" ? body.actionUrl : null,
      offer: typeof body.offer === "string" ? body.offer : undefined,
      intentKeys: parseList(body.intentKeys ?? body.keywords),
      active: typeof body.active === "boolean" ? body.active : true,
    });

    return NextResponse.json({ ok: true, product }, { status: body.id ? 200 : 201 });
  } catch (error) {
    if (error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save product" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSessionContext(request);
    if (!session && !isCronAuthorized(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id || typeof body.active !== "boolean") {
      return NextResponse.json({ error: "Valid product id and active boolean are required." }, { status: 400 });
    }

    const slug = await getRequestWorkspaceSlug(request);
    const org = await getActiveOrganization(slug);
    const product = await toggleWorkspaceProduct(org.id, id, body.active);
    return NextResponse.json({ ok: true, product });
  } catch (error) {
    if (error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update product" },
      { status: 500 },
    );
  }
}
