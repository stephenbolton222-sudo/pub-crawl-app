import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { NAV, NavLinks, StaticNavLinks } from "./nav-links";

export const APP_NAME = "Doherty Petri Lancaster Pub Crawl";

/** Full-width header shared by every organizer page. */
export function AppHeader() {
  return (
    <header className="sticky top-0 z-20 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
      {/* Thin brand stripe in the logo's colors. */}
      <div className="flex h-1" aria-hidden="true">
        <div className="flex-1 bg-brand-magenta" />
        <div className="flex-1 bg-brand-orange" />
      </div>
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5">
        <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label={`${APP_NAME} home`}>
          <Image src="/dp-logo.png" alt="" width={36} height={36} className="size-9" priority />
          <span className="leading-tight">
            <span className="block text-sm font-semibold text-brand-navy">Doherty Petri</span>
            <span className="block text-xs text-muted-foreground">Lancaster Pub Crawl</span>
          </span>
        </Link>
        <div className="order-last w-full sm:order-none sm:w-auto sm:flex-1">
          {/* The active-page highlight needs the URL, so it streams in; plain links show first. */}
          <Suspense fallback={<StaticNavLinks />}>
            <NavLinks />
          </Suspense>
        </div>
        <form action="/auth/signout" method="post" className="ml-auto sm:ml-0">
          <Button type="submit" variant="ghost" size="sm">
            Sign out
          </Button>
        </form>
      </div>
    </header>
  );
}

export { NAV };
