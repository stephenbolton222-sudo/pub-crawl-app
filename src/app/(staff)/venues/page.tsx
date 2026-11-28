import type { Metadata } from "next";
export const metadata: Metadata = { title: "Venues" };
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { listVenues } from "@/lib/venues-data";
import { VenueList } from "./venue-list";

export default function VenuesPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Venues</h1>
          <p className="text-sm text-muted-foreground">
            Every place we&apos;ve performed or want to try, with 2025 and 2026 takings from the accounting records.
          </p>
        </div>
        <Link href="/venues/new" className={buttonVariants({ size: "sm" })}>
          + Add venue
        </Link>
      </div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <Venues />
      </Suspense>
    </main>
  );
}

async function Venues() {
  const venues = await listVenues();
  if (venues.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No venues to show. Only the director and organizers can see venues.
      </p>
    );
  }
  return <VenueList venues={venues} />;
}
