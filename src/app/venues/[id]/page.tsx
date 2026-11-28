import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDollars } from "@/lib/money";
import { getVenue } from "@/lib/venues-data";
import { runSlot } from "@/lib/venues";

const OUTCOME_LABELS: Record<string, string> = {
  performed: "$0",
  no_audience: "Skipped (no audience)",
  free_show: "Free show",
  cancelled: "Skipped (didn't go)",
  media: "Free (TV)",
};

const STATUS_LABELS: Record<string, string> = {
  prospect: "Prospect",
  contacted: "Contacted",
  interested: "Interested",
  confirmed: "Confirmed",
  declined: "Declined",
  ask_around: "Ask around",
};

export default function VenuePage({ params }: PageProps<"/venues/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">
      <AppHeader />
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
  const data = await getVenue(id);
  if (!data) notFound();
  const { venue, shows, summary, byYear, contacts, bookings } = data;
  const years = Object.keys(byYear).sort().reverse();
  const showsByYear = years.map((year) => ({ year, list: shows.filter((s) => s.show_date.startsWith(year)) }));

  return (
    <>
      <div>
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
          <CardContent className="text-sm">{venue.notes}</CardContent>
        </Card>
      )}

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
              · {byYear[year].shows} show{byYear[year].shows === 1 ? "" : "s"}
              {byYear[year].skipped ? `, ${byYear[year].skipped} skipped` : ""} ·{" "}
              {formatDollars(byYear[year].totalCents)}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {(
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
          )}
        </CardContent>
      </Card>
      ))}

      <Card>
        <CardHeader>
          <CardTitle>Contacts &amp; socials</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          {contacts.length === 0 && !venue.facebook && !venue.instagram && (
            <p className="text-muted-foreground">No contacts yet.</p>
          )}
          {contacts.map((c) => (
            <div key={c.id}>
              <div className="font-medium">
                {c.name}
                {c.role && <span className="font-normal text-muted-foreground"> · {c.role}</span>}
              </div>
              {c.email && <div>{c.email}</div>}
              {c.phone && <div>{c.phone}</div>}
              {c.notes && <div className="text-xs text-muted-foreground">{c.notes.replace(/^\[import\]\s*/, "")}</div>}
            </div>
          ))}
          {venue.facebook && (
            <a className="underline-offset-4 hover:underline" href={`https://facebook.com/${venue.facebook}`} target="_blank" rel="noreferrer">
              Facebook: {venue.facebook}
            </a>
          )}
          {venue.instagram && (
            <a className="underline-offset-4 hover:underline" href={`https://instagram.com/${venue.instagram}`} target="_blank" rel="noreferrer">
              Instagram: @{venue.instagram}
            </a>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Booking status</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-1 text-sm">
            {bookings
              .sort((a, b) => (b.events.starts_on ?? "9999").localeCompare(a.events.starts_on ?? "9999"))
              .map((b) => (
                <li key={b.id} className="flex justify-between gap-2">
                  <span>{b.events.name}</span>
                  <span className="text-muted-foreground">{STATUS_LABELS[b.status] ?? b.status}</span>
                </li>
              ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}
