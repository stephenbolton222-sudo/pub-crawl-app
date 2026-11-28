import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface EventInfo {
  id: string;
  name: string;
  timezone: string;
  starts_on: string | null;
  status: string;
}

export interface StaffMember {
  id: string;
  name: string;
}

export interface OrgContext {
  orgId: string;
  /** The crawl being planned (earliest event that isn't closed). */
  current: EventInfo | null;
  /** The most recent finished crawl, for thank-yous. */
  lastClosed: EventInfo | null;
  events: EventInfo[];
  staff: StaffMember[];
  userId: string;
}

/** Everything a staff page needs to know about "where we are". Null if the user has no org. */
export async function getOrgContext(): Promise<OrgContext | null> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const { data: memberships } = await supabase
    .from("event_roles")
    .select("organization_id")
    .eq("profile_id", userId)
    .limit(1);
  const orgId = memberships?.[0]?.organization_id as string | undefined;
  if (!orgId) return null;

  const [{ data: events }, { data: roles }] = await Promise.all([
    supabase
      .from("events")
      .select("id, name, timezone, starts_on, status")
      .eq("organization_id", orgId)
      .order("starts_on", { ascending: true, nullsFirst: false }),
    supabase
      .from("event_roles")
      .select("profile_id, role, profiles(full_name, email)")
      .eq("organization_id", orgId)
      .in("role", ["director", "organizer"]),
  ]);

  const list = (events ?? []) as EventInfo[];
  const open = list.filter((e) => e.status !== "closed");
  const closed = list.filter((e) => e.status === "closed");

  const staff = new Map<string, string>();
  for (const r of (roles ?? []) as unknown as {
    profile_id: string;
    profiles: { full_name: string | null; email: string | null } | null;
  }[]) {
    staff.set(r.profile_id, r.profiles?.full_name || r.profiles?.email || "Organizer");
  }

  return {
    orgId,
    current: open[0] ?? null,
    lastClosed: closed.at(-1) ?? null,
    events: list,
    staff: [...staff].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
    userId,
  };
}
