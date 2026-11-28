import "server-only";
import { parseWindows } from "@/lib/outreach";
import { slotForRun, type VenueInfo } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";
import { summarizeVenue, type PastShow } from "@/lib/venues";

export interface SetListItem {
  title: string;
  length?: string;
  optional?: boolean;
  note?: string;
}

export interface EventSettings {
  id: string;
  event_id: string;
  signups_open: boolean;
  arrival_buffer_minutes: number;
  default_show_minutes: number;
  travel_buffer_minutes: number;
  set_list: SetListItem[];
  announcement_template: string | null;
  agreement_text: string;
  agreement_version: string;
  checklists: Record<string, string[]>;
}

export async function getSettings(eventId: string): Promise<EventSettings | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("event_settings")
    .select(
      "id, event_id, signups_open, arrival_buffer_minutes, default_show_minutes, travel_buffer_minutes, set_list, announcement_template, agreement_text, agreement_version, checklists",
    )
    .eq("event_id", eventId)
    .maybeSingle();
  if (!data) return null;
  return {
    ...(data as EventSettings),
    set_list: Array.isArray(data.set_list) ? (data.set_list as SetListItem[]) : [],
    checklists: (data.checklists ?? {}) as Record<string, string[]>,
  };
}

export interface RunRow {
  id: string;
  day_id: string;
  date: string;
  day_kind: string;
  name: string;
  starts_at: string;
  ends_at: string | null;
  published: boolean;
}

export interface DayRow {
  id: string;
  date: string;
  kind: string;
  runs: RunRow[];
}

/** Days with their runs, in date/time order. */
export async function getDays(eventId: string): Promise<DayRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("days")
    .select("id, date, kind, runs(id, day_id, name, starts_at, ends_at, published)")
    .eq("event_id", eventId)
    .order("date");
  type Row = { id: string; date: string; kind: string; runs: Omit<RunRow, "date" | "day_kind">[] };
  return ((data ?? []) as Row[]).map((d) => ({
    id: d.id,
    date: d.date,
    kind: d.kind,
    runs: d.runs
      .map((r) => ({ ...r, date: d.date, day_kind: d.kind }))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
  }));
}

export const formatLongDate = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

export const formatShortDate = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export interface Dancer {
  id: string;
  first_name: string;
  last_name: string;
  name: string;
  is_minor: boolean;
  level: string | null;
  gender: string | null;
  special_pieces: string[];
  can_lead: boolean;
}

const DANCER_SELECT = "id, first_name, last_name, is_minor, level, gender, special_pieces, can_lead";
const toDancer = (d: Omit<Dancer, "name">): Dancer => ({ ...d, name: `${d.first_name} ${d.last_name}` });

export interface DriverRow {
  id: string;
  name: string;
  phone: string | null;
  seats: number;
  run_ids: string[];
  notes: string | null;
  profile_id: string | null;
}

export interface TeamRow {
  id: string;
  number: number;
  departure_time: string | null;
  kit_id: string | null;
  walking: boolean;
  carries_flooring: boolean;
  notes: string | null;
}

export interface MemberRow {
  id: string;
  team_id: string;
  participant_id: string | null;
  driver_id: string | null;
  role: "member" | "leader" | "driver";
}

export interface ShowRow {
  id: string;
  team_id: string;
  venue_id: string;
  scheduled_start: string;
  scheduled_end: string | null;
  notes: string | null;
}

export interface BuilderVenue extends VenueInfo {
  address: string | null;
  status: string | null;
  /** Rule 21: average takings at this venue for this run's slot, across past years. */
  slotAverageCents: number;
}

/** Everything the team builder needs for one run. */
export async function getRunBuilder(runId: string, eventId: string) {
  const supabase = await createClient();
  const { data: run } = await supabase
    .from("runs")
    .select("id, name, starts_at, ends_at, published, notes, event_id, days!inner(date, kind)")
    .eq("id", runId)
    .maybeSingle();
  if (!run || run.event_id !== eventId) return null;
  const day = run.days as unknown as { date: string; kind: string };
  const slot = slotForRun(run.name, run.starts_at);

  const [teams, members, shows, signups, availability, drivers, kits, venues, bookings, history, allShows] = await Promise.all([
    supabase.from("teams").select("id, number, departure_time, kit_id, walking, carries_flooring, notes").eq("run_id", runId).order("number"),
    supabase.from("team_members").select("id, team_id, participant_id, driver_id, role").eq("run_id", runId),
    supabase.from("shows").select("id, team_id, venue_id, scheduled_start, scheduled_end, notes").eq("run_id", runId),
    supabase.from("event_participants").select(`participant_id, participants!inner(${DANCER_SELECT})`).eq("event_id", eventId),
    supabase.from("availability").select("participant_id").eq("run_id", runId),
    supabase.from("drivers").select("id, name, phone, seats, run_ids, notes, profile_id").eq("event_id", eventId).order("name"),
    supabase.from("kits").select("id, name").order("name"),
    supabase.from("venues").select("id, name, address, needs_flooring").eq("active", true).order("name"),
    supabase.from("venue_bookings").select("venue_id, status, preferred_windows, max_visits").eq("event_id", eventId),
    supabase.from("venue_show_history").select("venue_id, show_date, show_time, outcome, amount_cents"),
    supabase.from("shows").select("venue_id").eq("event_id", eventId),
  ]);

  const booking = new Map(
    (bookings.data ?? []).map((b) => [b.venue_id as string, b as { status: string; preferred_windows: unknown; max_visits: number | null }]),
  );
  const histByVenue = new Map<string, PastShow[]>();
  for (const h of history.data ?? []) {
    const list = histByVenue.get(h.venue_id) ?? [];
    list.push({ showDate: h.show_date, showTime: h.show_time, outcome: h.outcome, amountCents: h.amount_cents });
    histByVenue.set(h.venue_id, list);
  }

  const builderVenues: BuilderVenue[] = (venues.data ?? [])
    .map((v) => {
      const b = booking.get(v.id);
      const s = summarizeVenue(histByVenue.get(v.id) ?? []);
      return {
        id: v.id,
        name: v.name,
        address: v.address,
        needs_flooring: v.needs_flooring,
        windows: parseWindows(b?.preferred_windows),
        max_visits: b?.max_visits ?? null,
        status: b?.status ?? null,
        slotAverageCents: s.bySlot.find((x) => x.slot === slot)?.averageCents ?? 0,
      };
    })
    .filter((v) => v.status !== "declined");

  const eventVisits = new Map<string, number>();
  for (const s of allShows.data ?? []) eventVisits.set(s.venue_id, (eventVisits.get(s.venue_id) ?? 0) + 1);

  const signedUp = ((signups.data ?? []) as unknown as { participants: Omit<Dancer, "name"> }[]).map((r) => toDancer(r.participants));

  return {
    run: { id: run.id, name: run.name, starts_at: run.starts_at, ends_at: run.ends_at, published: run.published, notes: run.notes, date: day.date, kind: day.kind },
    slot,
    teams: (teams.data ?? []) as TeamRow[],
    members: (members.data ?? []) as MemberRow[],
    shows: ((shows.data ?? []) as ShowRow[]).sort((a, b) => a.scheduled_start.localeCompare(b.scheduled_start)),
    dancers: signedUp.sort((a, b) => a.name.localeCompare(b.name)),
    available: new Set((availability.data ?? []).map((a) => a.participant_id as string)),
    drivers: (drivers.data ?? []) as DriverRow[],
    kits: (kits.data ?? []) as { id: string; name: string }[],
    venues: builderVenues,
    eventVisits,
  };
}

export interface SignupRow extends Dancer {
  household: string | null;
  agreement_accepted_at: string | null;
  agreement_version: string | null;
  shirt_signed_out: boolean;
  run_ids: Set<string>;
  private_notes: string | null;
}

/** Sign-ups overview for organizers. */
export async function getSignups(eventId: string) {
  const supabase = await createClient();
  const [signups, availability, notes, drivers, volunteers] = await Promise.all([
    supabase
      .from("event_participants")
      .select(
        `participant_id, agreement_accepted_at, agreement_version, shirt_signed_out, participants!inner(${DANCER_SELECT}, households(profiles(full_name, email)))`,
      )
      .eq("event_id", eventId),
    supabase.from("availability").select("participant_id, run_id").eq("event_id", eventId),
    supabase.from("participant_private_notes").select("participant_id, notes"),
    supabase.from("drivers").select("id, name, phone, seats, run_ids, notes, profile_id").eq("event_id", eventId).order("name"),
    supabase.from("volunteer_signups").select("id, name, kind, detail").eq("event_id", eventId).order("kind"),
  ]);

  const runsBy = new Map<string, Set<string>>();
  for (const a of availability.data ?? []) {
    runsBy.set(a.participant_id, (runsBy.get(a.participant_id) ?? new Set()).add(a.run_id));
  }
  const noteBy = new Map((notes.data ?? []).map((n) => [n.participant_id as string, n.notes as string | null]));

  type Row = {
    participant_id: string;
    agreement_accepted_at: string | null;
    agreement_version: string | null;
    shirt_signed_out: boolean;
    participants: Omit<Dancer, "name"> & { households: { profiles: { full_name: string | null; email: string | null } | null } | null };
  };
  const rows: SignupRow[] = ((signups.data ?? []) as unknown as Row[]).map((r) => ({
    ...toDancer(r.participants),
    household: r.participants.households?.profiles?.full_name || r.participants.households?.profiles?.email || null,
    agreement_accepted_at: r.agreement_accepted_at,
    agreement_version: r.agreement_version,
    shirt_signed_out: r.shirt_signed_out,
    run_ids: runsBy.get(r.participant_id) ?? new Set(),
    private_notes: noteBy.get(r.participant_id) ?? null,
  }));

  return {
    dancers: rows.sort((a, b) => a.name.localeCompare(b.name)),
    drivers: (drivers.data ?? []) as DriverRow[],
    volunteers: (volunteers.data ?? []) as { id: string; name: string; kind: string; detail: string | null }[],
  };
}

export const VOLUNTEER_KINDS: Record<string, string> = {
  support_person: "Support person (stock food, tidy, restock)",
  food: "Food or water donation",
  first_aid: "First-aid supplies",
  setup: "Studio set-up",
};

export const LEVELS = ["Open Champion", "Preliminary Champion", "Adult Champion", "Other"];
export const SPECIAL_PIECES: Record<string, string> = { fiddle: "Plays fiddle", set_dance: "Set dance (Nationals recall / Worlds)" };
