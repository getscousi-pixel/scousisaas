import { cookies } from "next/headers";
import { getSessionContext, isCronAuthorized } from "./auth";

export const WORKSPACE_COOKIE = "scousi_org";
export const DEFAULT_WORKSPACE_SLUG = "mediqo-health";

export async function getActiveWorkspaceSlug(): Promise<string> {
  const session = await getSessionContext();
  if (session?.role === "customer" && session.organizationSlug) {
    return session.organizationSlug;
  }
  try {
    const store = await cookies();
    return store.get(WORKSPACE_COOKIE)?.value?.trim() || session?.organizationSlug || DEFAULT_WORKSPACE_SLUG;
  } catch {
    return session?.organizationSlug || DEFAULT_WORKSPACE_SLUG;
  }
}

export async function getRequestWorkspaceSlug(request?: Request): Promise<string> {
  const session = await getSessionContext(request);
  if (session?.role === "customer" && session.organizationSlug) {
    return session.organizationSlug;
  }

  const canSelectOrg = session?.role === "admin" || (request ? isCronAuthorized(request) : false);
  const headerSlug = canSelectOrg ? request?.headers.get("x-scousi-org")?.trim() : undefined;
  if (headerSlug) return headerSlug;

  return getActiveWorkspaceSlug();
}
