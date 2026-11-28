"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export const NAV = [
  { href: "/", label: "Home" },
  { href: "/outreach", label: "Outreach" },
  { href: "/venues", label: "Venues" },
  { href: "/signups", label: "Sign-ups" },
  { href: "/schedule", label: "Schedule" },
  { href: "/thank-yous", label: "Thank-yous" },
  { href: "/partners", label: "Partners" },
  { href: "/settings", label: "Settings" },
];

const linkClass =
  "whitespace-nowrap rounded-md px-2.5 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground";

function Links({ active }: { active?: (href: string) => boolean }) {
  return (
    <nav aria-label="Main" className="-mx-1 flex gap-1 overflow-x-auto text-sm">
      {NAV.map((n) => {
        const on = active?.(n.href) ?? false;
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={on ? "page" : undefined}
            className={cn(linkClass, on && "bg-accent font-medium text-accent-foreground")}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function NavLinks() {
  const pathname = usePathname();
  return <Links active={(href) => (href === "/" ? pathname === "/" : pathname.startsWith(href))} />;
}

/** Same links without the active highlight, for the prerendered shell. */
export function StaticNavLinks() {
  return <Links />;
}
