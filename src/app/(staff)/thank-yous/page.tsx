import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getOrgContext } from "@/lib/app-data";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { FollowupToggle } from "../venues/[id]/sections";

export const metadata: Metadata = { title: "Thank-yous" };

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
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <ThankYous searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

type FollowupRow = {
  photo_received: boolean;
  posted_to_socials: boolean;
  thank_you_made: boolean;
  thank_you_sent: boolean;
  not_needed: boolean;
  notes: string | null;
};
type Row = {
  id: string;
  venue_id: string;
  venues: { name: string; facebook: string | null; instagram: string | null };
  venue_followups: FollowupRow | FollowupRow[] | null;
};

const yearOf = (name: string) => name.match(/(\d{4})\s*$/)?.[1] ?? name;

async function ThankYous({ searchParams }: Pick<PageProps<"/thank-yous">, "searchParams">) {
  const { event: eventParam, show } = await searchParams;
  const ctx = await getOrgContext();
  if (!ctx) return <p className="text-sm text-muted-foreground">Only organizers can see thank-yous.</p>;
  const supabase = await createClient();

  // Newest first: the crawl being planned, then past crawls.
  const events = [...ctx.events].sort((a, b) => (b.starts_on ?? "9999").localeCompare(a.starts_on ?? "9999"));
  const { data: confirmedCounts } = await supabase
    .from("venue_bookings")
    .select("event_id")
    .eq("status", "confirmed")
    .in("event_id", events.map((e) => e.id));
  const hasVenues = new Set((confirmedCounts ?? []).map((r) => r.event_id));

  const fallback =
    (ctx.current && hasVenues.has(ctx.current.id) ? ctx.current : null) ?? ctx.lastClosed ?? events[0];
  const event = events.find((e) => e.id === eventParam) ?? fallback;
  if (!event) return <p className="text-sm text-muted-foreground">No crawls yet.</p>;
  const todoOnly = show === "todo";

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
  const href = (params: Record<string, string>) => `/thank-yous?${new URLSearchParams({ event: event.id, ...params })}`;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Thank-yous</h1>
          <p className="text-sm text-muted-foreground">
            After the crawl: get the sign photo, post it, make the card in Canva, send it. Click a step when it&apos;s done.
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border bg-card p-1 text-sm" role="tablist" aria-label="Crawl year">
          {events.map((e) => (
            <Link
              key={e.id}
              href={`/thank-yous?event=${e.id}`}
              role="tab"
              aria-selected={e.id === event.id}
              className={cn(
                "rounded-md px-3 py-1",
                e.id === event.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent",
              )}
            >
              {yearOf(e.name)}
            </Link>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
          No venues for {yearOf(event.name)} yet. Every venue marked <strong>Confirmed</strong> on the Outreach page shows up
          here automatically, ready for its thank-you after the crawl.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {STEPS.map(([step, label]) => (
              <div key={step} className="rounded-xl border bg-card p-3">
                <div className="text-xs text-muted-foreground">{label}</div>
                <div className="text-lg font-semibold tabular-nums">
                  {count(step)} <span className="text-sm font-normal text-muted-foreground">of {needed.length}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-brand-green" style={{ width: `${needed.length ? (count(step) / needed.length) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-2 text-sm">
            <Link href={href({})} className={cn("rounded-lg border bg-card px-3 py-1.5", !todoOnly ? "font-medium" : "text-muted-foreground hover:bg-accent")}>
              All ({rows.length})
            </Link>
            <Link
              href={href({ show: "todo" })}
              className={cn("rounded-lg border bg-card px-3 py-1.5", todoOnly ? "font-medium" : "text-muted-foreground hover:bg-accent")}
            >
              Not sent yet ({needed.length - count("thank_you_sent")})
            </Link>
          </div>

          <ul className="flex flex-col divide-y rounded-xl border bg-card">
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
                <div className="flex flex-wrap items-center gap-1.5">
                  {r.f?.not_needed ? (
                    <>
                      <span className="text-xs text-muted-foreground">Not needed</span>
                      <FollowupToggle bookingId={r.id} field="not_needed" label="Undo" on={false} setTo={false} />
                    </>
                  ) : (
                    <>
                      {STEPS.map(([step, label]) => (
                        <FollowupToggle key={step} bookingId={r.id} field={step} label={label} on={Boolean(r.f?.[step])} />
                      ))}
                      <FollowupToggle bookingId={r.id} field="not_needed" label="Skip" on={false} setTo={true} />
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
