"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const customerNav = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/opportunities", label: "Opportunities" },
  { href: "/posted", label: "Posted" },
  { href: "/competitors", label: "Competitors" },
  { href: "/brand", label: "Products and Voice" },
  { href: "/channels", label: "Connected Channels" },
];

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="nav">
      {customerNav.map((item) => {
        const isActive =
          item.href === "/dashboard"
            ? pathname === "/dashboard" || pathname === "/"
            : pathname.startsWith(item.href);

        return (
          <Link key={item.href} href={item.href} className={isActive ? "active" : ""}>
            <span>{item.label}</span>
          </Link>
        );
      })}
      <a href="https://scousi.com/my-account/" target="_blank" rel="noreferrer">
        <span>Subscription and Billing ↗</span>
      </a>
    </nav>
  );
}
