import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getOrgContext } from "@/lib/app-data";
import { formatDollars } from "@/lib/money";
import { STATUS_LABELS, todayIn } from "@/lib/outreach";
import { getVenueBookings } from "@/lib/outreach-data";
import { getVenue } from "@/lib/venues-data";
import { runSlot } from "@/lib/venues";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteVenue } from "../actions";
import { ContactsCard, OutreachCard } from "./sections";

const OUTCOME_LABELS: Record<string, string> = {
  performed: "$0",
  free_show: "Free show",
  media: "Free (TV)",
};

export default function VenuePage({ params }: PageProps<"/venues/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">
      <Link href="/venues" className="text-sm text-muted-foreground hover:underline">
        ← All venues
      </Link>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <VenueDetail params={params} />
      </Suspense>
    </main>
  );
}

function formatDate(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatTime(time: string | null) {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${suffix}`;
}

async function VenueDetail({ params }: Pick<PageProps<"/venues/[id]">, "params">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [data, ctx, bookings] = await Promise.all([getVenue(id), getOrgContext(), getVenueBookings(id)]);
  if (!data) notFound();
  const { venue, shows, summary, byYear, contacts } = data;
  const years = Object.keys(byYear).sort().reverse();
  const showsByYear = years.map((year) => ({ year, list: shows.filter((s) => s.show_date.startsWith(year)) }));
  const today = todayIn(ctx?.current?.timezone);
  const currentBooking = bookings.find((b) => b.event_id === ctx?.current?.id);
  const pastBookings = bookings.filter((b) => b.event_status === "closed");

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{venue.name}</h1>
          <p className="text-sm text-muted-foreground">
            {[venue.kind[0].toUpperCase() + venue.kind.slice(1), venue.area, venue.needs_flooring && "needs flooring"]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-1 text-sm">
            {venue.address ? (
              <a
                className="underline-offset-4 hover:underline"
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${venue.name}, ${venue.address}`)}`}
                target="_blank"
                rel="noreferrer"
              >
                {venue.address}
              </a>
            ) : (
              <span className="text-muted-foreground">No address yet</span>
            )}
          </p>
          {!venue.active && <p className="mt-1 text-sm font-medium text-destructive">Closed / inactive</p>}
        </div>
        <Link href={`/venues/${venue.id}/edit`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          Edit details
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="2025 takings" value={byYear["2025"] ? formatDollars(byYear["2025"].totalCents) : "—"} />
        <Stat label="2026 takings" value={byYear["2026"] ? formatDollars(byYear["2026"].totalCents) : "—"} />
        <Stat label="Average per show" value={summary.averageCents ? formatDollars(summary.averageCents) : "—"} />
        <Stat label="Best run" value={summary.bestSlot?.slot ?? "—"} />
      </div>

      {venue.notes && (
        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent className="whitespace-pre-wrap text-sm">{venue.notes}</CardContent>
        </Card>
      )}

      {venue.active && (
        <OutreachCard
          booking={currentBooking}
          venueId={venue.id}
          event={ctx?.current ?? null}
          staff={ctx?.staff ?? []}
          today={today}
        />
      )}

      <ContactsCard venueId={venue.id} contacts={contacts} facebook={venue.facebook} instagram={venue.instagram} />

      {summary.bySlot.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>By run</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-1 text-sm">
              {summary.bySlot.map((s) => (
                <li key={s.slot} className="flex justify-between gap-2">
                  <span>{s.slot}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {s.shows} show{s.shows === 1 ? "" : "s"} · {formatDollars(s.totalCents)} · avg{" "}
                    {formatDollars(s.averageCents)}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {showsByYear.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Shows</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">We haven&apos;t performed here yet.</p>
          </CardContent>
        </Card>
      )}
      {showsByYear.map(({ year, list }) => (
        <Card key={year}>
          <CardHeader>
            <CardTitle>
              {year}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                · {byYear[year].shows} show{byYear[year].shows === 1 ? "" : "s"} ·{" "}
                {formatDollars(byYear[year].totalCents)}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y text-sm">
              {list.map((s, i) => (
                <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                  <span>
                    {formatDate(s.show_date)} {formatTime(s.show_time)}
                    <span className="ml-2 text-xs text-muted-foreground">{runSlot(s.show_time)}</span>
                  </span>
                  <span className="tabular-nums">
                    {s.amount_cents ? formatDollars(s.amount_cents) : OUTCOME_LABELS[s.outcome]}
                  </span>
                  {s.note && <span className="w-full text-xs text-muted-foreground">{s.note}</span>}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}

      {pastBookings.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Past crawls</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-1 text-sm">
              {pastBookings.map((b) => (
                <li key={b.id} className="flex justify-between gap-2">
                  <span>{b.event_name}</span>
                  <span className="text-muted-foreground">
                    {STATUS_LABELS[b.status as keyof typeof STATUS_LABELS] ?? b.status}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="flex justify-end">
        <ConfirmButton
          action={deleteVenue}
          fields={{ id: venue.id }}
          label="Delete venue"
          question="Delete this venue and all its history? This can't be undone. (Unticking Active in Edit details hides it instead.)"
          confirmLabel="Delete forever"
          size="sm"
        />
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}
