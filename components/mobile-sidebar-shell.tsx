"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

export function MobileSidebarShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <aside className="sidebar">
      <div className="sidebar-mobile-bar">
        <div className="brand" style={{ padding: 0 }}>
          <Link href="/dashboard" className="brand-row">
            <img src="/assets/scousi-logo-v2-light.png" alt="Scousi" className="scousi-logo" />
          </Link>
        </div>
        <button
          type="button"
          className="mobile-menu-btn"
          aria-expanded={open}
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          onClick={() => setOpen((prev) => !prev)}
        >
          {open ? "✕ Close" : "☰ Menu"}
        </button>
      </div>

      <div
        className={`sidebar-collapsible ${open ? "is-open" : ""}`}
        onClickCapture={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest("a")) setOpen(false);
        }}
      >
        {children}
      </div>
    </aside>
  );
}
