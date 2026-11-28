import "server-only";
import { createClient } from "@/lib/supabase/server";
import { summarizeVenue, type PastShow, type ShowOutcome, type VenueSummary } from "@/lib/venues";

export interface VenueRow {
  id: string;
  name: string;
  area: string | null;
  kind: string;
  needs_flooring: boolean;
  facebook: string | null;
  instagram: string | null;
  notes: string | null;
  address: string | null;
}

export interface VenueListItem extends VenueRow {
  summary: VenueSummary;
  status2027: string | null;
}

type HistoryRow = {
  venue_id: string;
  show_date: string;
  show_time: string | null;
  outcome: ShowOutcome;
  amount_cents: number | null;
};

const toPastShow = (h: HistoryRow): PastShow => ({
  showDate: h.show_date,
  showTime: h.show_time,
  outcome: h.outcome,
  amountCents: h.amount_cents,
});

/** All venues with earnings summaries. RLS limits this to organizers. */
export async function listVenues(): Promise<VenueListItem[]> {
  const supabase = await createClient();
  const [venues, history, bookings] = await Promise.all([
    supabase
      .from("venues")
      .select("id, name, area, kind, needs_flooring, facebook, instagram, notes, address")
      .order("name"),
    supabase.from("venue_show_history").select("venue_id, show_date, show_time, outcome, amount_cents"),
    supabase.from("venue_bookings").select("venue_id, status, events!inner(name, starts_on, status)"),
  ]);
  if (venues.error) throw venues.error;
  if (history.error) throw history.error;
  if (bookings.error) throw bookings.error;

  const showsByVenue = new Map<string, PastShow[]>();
  for (const h of history.data as HistoryRow[]) {
    const list = showsByVenue.get(h.venue_id) ?? [];
    list.push(toPastShow(h));
    showsByVenue.set(h.venue_id, list);
  }

  // Status for the upcoming (not closed) event.
  const upcoming = new Map<string, string>();
  for (const b of bookings.data as unknown as { venue_id: string; status: string; events: { status: string } }[]) {
    if (b.events.status !== "closed") upcoming.set(b.venue_id, b.status);
  }

  return (venues.data as VenueRow[]).map((v) => ({
    ...v,
    summary: summarizeVenue(showsByVenue.get(v.id) ?? []),
    status2027: upcoming.get(v.id) ?? null,
  }));
}

export async function getVenue(id: string) {
  const supabase = await createClient();
  const [venue, history, contacts, bookings] = await Promise.all([
    supabase
      .from("venues")
      .select("id, name, area, kind, needs_flooring, facebook, instagram, notes, address")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("venue_show_history")
      .select("venue_id, show_date, show_time, outcome, amount_cents, note")
      .eq("venue_id", id)
      .order("show_date")
      .order("show_time"),
    supabase.from("venue_contacts").select("id, name, role, phone, email, notes").eq("venue_id", id),
    supabase
      .from("venue_bookings")
      .select("id, status, notes, events!inner(name, starts_on)")
      .eq("venue_id", id),
  ]);
  if (venue.error) throw venue.error;
  if (!venue.data) return null;

  const shows = (history.data ?? []) as (HistoryRow & { note: string | null })[];
  return {
    venue: venue.data as VenueRow,
    shows,
    summary: summarizeVenue(shows.map(toPastShow)),
    contacts: contacts.data ?? [],
    bookings: (bookings.data ?? []) as unknown as {
      id: string;
      status: string;
      notes: string | null;
      events: { name: string; starts_on: string | null };
    }[],
  };
}
