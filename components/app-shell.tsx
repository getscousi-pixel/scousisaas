import Link from "next/link";
import type { ReactNode } from "react";
import { SidebarNav } from "@/components/sidebar-nav";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { getSessionContext } from "@/lib/auth";
import { getActiveOrganization, listOrganizations } from "@/lib/repository";

export async function AppShell({ children }: { children: ReactNode }) {
  const [session, activeOrg] = await Promise.all([
    getSessionContext(),
    getActiveOrganization(),
  ]);
  const isAdmin = session?.role === "admin";
  const organizations = isAdmin ? await listOrganizations() : [activeOrg];

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <Link href="/dashboard" className="brand-row">
            <img src="/assets/scousi-logo-v2-light.png" alt="Scousi" className="scousi-logo" />
          </Link>
        </div>

        <WorkspaceSwitcher organizations={organizations} activeSlug={activeOrg.slug} />

        <SidebarNav />

        <div className="sidebar-footer">
          {isAdmin ? (
            <div className="sidebar-footer-links">
              <Link href="/workspaces">Client accounts</Link>
              <Link href="/onboarding">Onboarding</Link>
              <Link href="/settings">Diagnostics</Link>
            </div>
          ) : null}

          {session ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginTop: "4px" }}>
              <span className="small" style={{ color: "#9cb0a2", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {session.email}
              </span>
              <form action="/api/auth/logout" method="POST">
                <button
                  type="submit"
                  style={{
                    background: "transparent",
                    border: "1px solid rgba(255,255,255,0.2)",
                    color: "#ffffff",
                    borderRadius: "6px",
                    padding: "3px 9px",
                    fontSize: "11.5px",
                    fontWeight: 600,
                  }}
                >
                  Sign out
                </button>
              </form>
            </div>
          ) : null}
        </div>
      </aside>
      <main className="content"><div className="page">{children}</div></main>
    </div>
  );
}
