import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { getVenue } from "@/lib/venues-data";
import { VenueForm } from "../../venue-form";

export default function EditVenuePage({ params }: PageProps<"/venues/[id]/edit">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">
      <AppHeader />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <Edit params={params} />
      </Suspense>
    </main>
  );
}

async function Edit({ params }: Pick<PageProps<"/venues/[id]/edit">, "params">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getVenue(id);
  if (!data) notFound();
  return (
    <>
      <Link href={`/venues/${id}`} className="text-sm text-muted-foreground hover:underline">
        ← {data.venue.name}
      </Link>
      <h1 className="text-2xl font-semibold">Edit {data.venue.name}</h1>
      <VenueForm venue={data.venue} />
    </>
  );
}
