import Link from "next/link";
import { Button } from "@/components/ui/button";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/venues", label: "Venues" },
  { href: "/outreach", label: "Outreach" },
  { href: "/partners", label: "Partners" },
  { href: "/thank-yous", label: "Thank-yous" },
];

export function AppHeader() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href="/" className="text-lg font-semibold">
          DP Pub Crawl
        </Link>
        <nav className="flex flex-wrap gap-1 text-sm">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-md px-2 py-1 hover:bg-muted">
              {n.label}
            </Link>
          ))}
        </nav>
      </div>
      <form action="/auth/signout" method="post">
        <Button type="submit" variant="outline" size="sm">
          Sign out
        </Button>
      </form>
    </header>
  );
}
