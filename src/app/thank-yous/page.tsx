import Link from "next/link";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { getOrgContext } from "@/lib/app-data";
import { createClient } from "@/lib/supabase/server";
import { FollowupToggle } from "../venues/[id]/sections";

const STEPS = [
  ["photo_received", "Photo"],
  ["posted_to_socials", "Posted"],
  ["thank_you_made", "Card made"],
  ["thank_you_sent", "Sent"],
] as const;
type Step = (typeof STEPS)[number][0];

export default function ThankYousPage({ searchParams }: PageProps<"/thank-yous">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4">
      <AppHeader />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <ThankYous searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

type Row = {
  id: string;
  venue_id: string;
  venues: { name: string; facebook: string | null; instagram: string | null };
  venue_followups:
    | { photo_received: boolean; posted_to_socials: boolean; thank_you_made: boolean; thank_you_sent: boolean; not_needed: boolean; notes: string | null }
    | null
    | { photo_received: boolean; posted_to_socials: boolean; thank_you_made: boolean; thank_you_sent: boolean; not_needed: boolean; notes: string | null }[];
};

async function ThankYous({ searchParams }: Pick<PageProps<"/thank-yous">, "searchParams">) {
  const { event: eventParam, show } = await searchParams;
  const ctx = await getOrgContext();
  const closed = (ctx?.events ?? []).filter((e) => e.status === "closed").reverse();
  const event = closed.find((e) => e.id === eventParam) ?? closed[0];
  if (!event) return <p className="text-sm text-muted-foreground">No finished crawls yet.</p>;
  const todoOnly = show === "todo";

  const supabase = await createClient();
  const { data } = await supabase
    .from("venue_bookings")
    .select(
      "id, venue_id, venues!inner(name, facebook, instagram), venue_followups(photo_received, posted_to_socials, thank_you_made, thank_you_sent, not_needed, notes)",
    )
    .eq("event_id", event.id)
    .eq("status", "confirmed");

  const rows = ((data ?? []) as unknown as Row[])
    .map((r) => ({ ...r, f: Array.isArray(r.venue_followups) ? (r.venue_followups[0] ?? null) : r.venue_followups }))
    .sort((a, b) => a.venues.name.localeCompare(b.venues.name));
  const needed = rows.filter((r) => !r.f?.not_needed);
  const count = (step: Step) => needed.filter((r) => r.f?.[step]).length;
  const visible = todoOnly ? needed.filter((r) => !r.f?.thank_you_sent) : rows;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Thank-yous · {event.name}</h1>
          <p className="text-sm text-muted-foreground">
            Sign photo received → posted to socials → thank-you card made in Canva → sent. Click a step to tick it off.
          </p>
        </div>
        {closed.length > 1 && (
          <div className="flex gap-2 text-sm">
            {closed.map((e) => (
              <Link
                key={e.id}
                href={`/thank-yous?event=${e.id}`}
                className={`rounded-lg border px-3 py-1.5 ${e.id === event.id ? "bg-muted font-medium" : "hover:bg-muted"}`}
              >
                {e.name.replace(/^.*(\d{4})$/, "$1")}
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {STEPS.map(([step, label]) => (
          <div key={step} className="rounded-xl border p-3">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-lg font-semibold tabular-nums">
              {count(step)} <span className="text-sm font-normal text-muted-foreground">/ {needed.length}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-2 text-sm">
        <Link href={`/thank-yous?event=${event.id}`} className={`rounded-lg border px-3 py-1.5 ${!todoOnly ? "bg-muted font-medium" : "hover:bg-muted"}`}>
          All venues ({rows.length})
        </Link>
        <Link
          href={`/thank-yous?event=${event.id}&show=todo`}
          className={`rounded-lg border px-3 py-1.5 ${todoOnly ? "bg-muted font-medium" : "hover:bg-muted"}`}
        >
          Not sent yet ({needed.length - count("thank_you_sent")})
        </Link>
      </div>

      <ul className="flex flex-col divide-y rounded-xl border">
        {visible.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <Link href={`/venues/${r.venue_id}`} className="font-medium underline-offset-4 hover:underline">
                {r.venues.name}
              </Link>
              <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                {r.venues.facebook && (
                  <a href={`https://facebook.com/${r.venues.facebook}`} target="_blank" rel="noreferrer" className="hover:underline">
                    FB: {r.venues.facebook}
                  </a>
                )}
                {r.venues.instagram && (
                  <a href={`https://instagram.com/${r.venues.instagram}`} target="_blank" rel="noreferrer" className="hover:underline">
                    IG: @{r.venues.instagram}
                  </a>
                )}
                {r.f?.notes && <span>{r.f.notes}</span>}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {r.f?.not_needed ? (
                <FollowupToggle bookingId={r.id} field="not_needed" label="Not needed" on compact />
              ) : (
                STEPS.map(([step, label]) => (
                  <FollowupToggle key={step} bookingId={r.id} field={step} label={label} on={Boolean(r.f?.[step])} compact />
                ))
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
