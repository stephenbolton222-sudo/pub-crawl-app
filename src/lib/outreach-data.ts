import "server-only";
import { parseWindows, type Window } from "@/lib/outreach";
import { createClient } from "@/lib/supabase/server";

export interface Comm {
  id: string;
  channel: string;
  direction: string;
  summary: string;
  happened_at: string;
  next_follow_up_at: string | null;
  follow_up_done: boolean;
  by: string | null;
}

export interface Followup {
  photo_received: boolean;
  posted_to_socials: boolean;
  thank_you_made: boolean;
  thank_you_sent: boolean;
  not_needed: boolean;
  feedback: string | null;
  notes: string | null;
}

export interface Booking {
  id: string;
  event_id: string;
  event_name: string;
  event_status: string;
  status: string;
  owner_profile_id: string | null;
  windows: Window[];
  max_visits: number | null;
  private_show: boolean;
  agreed_payment_cents: number | null;
  notes: string | null;
  comms: Comm[];
  followup: Followup | null;
}

type CommRow = Omit<Comm, "by"> & { profiles: { full_name: string | null; email: string | null } | null };

const toComm = (c: CommRow): Comm => ({
  id: c.id,
  channel: c.channel,
  direction: c.direction,
  summary: c.summary,
  happened_at: c.happened_at,
  next_follow_up_at: c.next_follow_up_at,
  follow_up_done: c.follow_up_done,
  by: c.profiles?.full_name || c.profiles?.email || null,
});

const COMM_SELECT =
  "id, channel, direction, summary, happened_at, next_follow_up_at, follow_up_done, profiles:by_profile_id(full_name, email)";

/** All bookings for one venue (one per crawl), with comms and thank-you status. */
export async function getVenueBookings(venueId: string): Promise<Booking[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("venue_bookings")
    .select(
      `id, event_id, status, owner_profile_id, preferred_windows, max_visits, private_show, agreed_payment_cents, notes,
       events!inner(name, status, starts_on),
       venue_comms(${COMM_SELECT}),
       venue_followups(photo_received, posted_to_socials, thank_you_made, thank_you_sent, not_needed, feedback, notes)`,
    )
    .eq("venue_id", venueId);
  if (error) throw error;

  type Row = {
    id: string;
    event_id: string;
    status: string;
    owner_profile_id: string | null;
    preferred_windows: unknown;
    max_visits: number | null;
    private_show: boolean;
    agreed_payment_cents: number | null;
    notes: string | null;
    events: { name: string; status: string; starts_on: string | null };
    venue_comms: CommRow[];
    venue_followups: Followup | Followup[] | null;
  };

  return ((data ?? []) as unknown as Row[])
    .map((b) => ({
      id: b.id,
      event_id: b.event_id,
      event_name: b.events.name,
      event_status: b.events.status,
      starts_on: b.events.starts_on,
      status: b.status,
      owner_profile_id: b.owner_profile_id,
      windows: parseWindows(b.preferred_windows),
      max_visits: b.max_visits,
      private_show: b.private_show,
      agreed_payment_cents: b.agreed_payment_cents,
      notes: b.notes,
      comms: (b.venue_comms ?? []).map(toComm).sort((x, y) => y.happened_at.localeCompare(x.happened_at)),
      followup: Array.isArray(b.venue_followups) ? (b.venue_followups[0] ?? null) : b.venue_followups,
    }))
    .sort((a, b) => (b.starts_on ?? "9999").localeCompare(a.starts_on ?? "9999"));
}

export interface BoardItem {
  booking_id: string;
  venue_id: string;
  venue_name: string;
  area: string | null;
  kind: string;
  status: string;
  owner_profile_id: string | null;
  windows: Window[];
  last_contact: string | null;
  last_note: string | null;
  next_follow_up: string | null;
  open_follow_up_id: string | null;
  last_year_cents: number;
}

/** Every booking for a crawl, with last contact and next open follow-up. */
export async function getBoard(eventId: string, lastYearEventId: string | null): Promise<BoardItem[]> {
  const supabase = await createClient();
  const [bookings, lastYear] = await Promise.all([
    supabase
      .from("venue_bookings")
      .select(
        "id, venue_id, status, owner_profile_id, preferred_windows, venues!inner(name, area, kind, active), venue_comms(id, happened_at, summary, next_follow_up_at, follow_up_done)",
      )
      .eq("event_id", eventId),
    lastYearEventId
      ? supabase.from("venue_show_history").select("venue_id, amount_cents").eq("event_id", lastYearEventId)
      : Promise.resolve({ data: [] as { venue_id: string; amount_cents: number | null }[], error: null }),
  ]);
  if (bookings.error) throw bookings.error;

  const takings = new Map<string, number>();
  for (const h of lastYear.data ?? []) takings.set(h.venue_id, (takings.get(h.venue_id) ?? 0) + (h.amount_cents ?? 0));

  type Row = {
    id: string;
    venue_id: string;
    status: string;
    owner_profile_id: string | null;
    preferred_windows: unknown;
    venues: { name: string; area: string | null; kind: string; active: boolean };
    venue_comms: { id: string; happened_at: string; summary: string; next_follow_up_at: string | null; follow_up_done: boolean }[];
  };

  return ((bookings.data ?? []) as unknown as Row[])
    .filter((b) => b.venues.active)
    .map((b) => {
      const comms = b.venue_comms ?? [];
      const open = comms
        .filter((c) => c.next_follow_up_at && !c.follow_up_done)
        .sort((x, y) => x.next_follow_up_at!.localeCompare(y.next_follow_up_at!))[0];
      const lastComm = [...comms].sort((x, y) => x.happened_at.localeCompare(y.happened_at)).at(-1);
      const last = lastComm?.happened_at ?? null;
      return {
        booking_id: b.id,
        venue_id: b.venue_id,
        venue_name: b.venues.name,
        area: b.venues.area,
        kind: b.venues.kind,
        status: b.status,
        owner_profile_id: b.owner_profile_id,
        windows: parseWindows(b.preferred_windows),
        last_contact: last,
        last_note: lastComm?.summary ?? null,
        next_follow_up: open?.next_follow_up_at ?? null,
        open_follow_up_id: open?.id ?? null,
        last_year_cents: takings.get(b.venue_id) ?? 0,
      };
    });
}

export interface PartnerFollowUp {
  id: string;
  partner_id: string;
  partner_name: string;
  next_follow_up_at: string;
  summary: string;
}

export async function getPartnerFollowUps(): Promise<PartnerFollowUp[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("partner_comms")
    .select("id, partner_id, next_follow_up_at, summary, outreach_partners!inner(name)")
    .eq("follow_up_done", false)
    .not("next_follow_up_at", "is", null)
    .order("next_follow_up_at");
  return ((data ?? []) as unknown as (Omit<PartnerFollowUp, "partner_name"> & { outreach_partners: { name: string } })[]).map(
    (c) => ({ ...c, partner_name: c.outreach_partners.name }),
  );
}

export const COMM_SELECT_WITH_AUTHOR = COMM_SELECT;
export { toComm };
export type { CommRow };
