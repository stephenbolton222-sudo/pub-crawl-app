import type { Metadata } from "next";
export const metadata: Metadata = { title: "Add a venue" };
import Link from "next/link";
import { VenueForm } from "../venue-form";

export default function NewVenuePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">
      <Link href="/venues" className="text-sm text-muted-foreground hover:underline">
        ← All venues
      </Link>
      <h1 className="text-2xl font-semibold">Add a venue</h1>
      <p className="text-sm text-muted-foreground">It&apos;s added as a prospect for the next crawl.</p>
      <VenueForm />
    </main>
  );
}
