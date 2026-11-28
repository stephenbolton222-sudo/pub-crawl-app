"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import type { StaffMember } from "@/lib/app-data";
import { formatDollars } from "@/lib/money";
import { STATUS_LABELS, followUpState, groupByStatus, type BookingStatus } from "@/lib/outreach";
import type { BoardItem } from "@/lib/outreach-data";

const selectClass =
  "h-9 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

const COLUMN_HINTS: Record<BookingStatus, string> = {
  prospect: "Not contacted yet",
  contacted: "Waiting to hear back",
  interested: "Wants us; needs a slot",
  confirmed: "On the schedule",
  declined: "Not this year",
  ask_around: "Walk in on the day",
};

const shortDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: iso.length === 10 ? "UTC" : "America/New_York",
  });

export function Board({
  items,
  staff,
  userId,
  today,
}: {
  items: BoardItem[];
  staff: StaffMember[];
  userId: string;
  today: string;
}) {
  const [owner, setOwner] = useState("all");
  const [area, setArea] = useState("");
  const [query, setQuery] = useState("");
  const [hideDeclined, setHideDeclined] = useState(true);

  const areas = useMemo(() => [...new Set(items.map((i) => i.area).filter(Boolean))].sort() as string[], [items]);
  const staffName = (id: string | null) => staff.find((s) => s.id === id)?.name ?? null;

  const filtered = items
    .filter((i) =>
      owner === "all" ? true : owner === "mine" ? i.owner_profile_id === userId : owner === "none" ? !i.owner_profile_id : i.owner_profile_id === owner,
    )
    .filter((i) => !area || i.area === area)
    .filter((i) => !query.trim() || i.venue_name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.last_year_cents - a.last_year_cents || a.venue_name.localeCompare(b.venue_name));

  const groups = groupByStatus(filtered).filter((g) => !(hideDeclined && g.status === "declined"));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder="Find a venue"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-9 min-w-0 flex-1 basis-40"
          aria-label="Find a venue"
        />
        <select className={selectClass} value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Organizer">
          <option value="all">Everyone&apos;s venues</option>
          <option value="mine">My venues</option>
          <option value="none">Unassigned</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select className={selectClass} value={area} onChange={(e) => setArea(e.target.value)} aria-label="Area">
          <option value="">Any area</option>
          {areas.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={hideDeclined} onChange={(e) => setHideDeclined(e.target.checked)} className="size-4 accent-primary" />
          Hide declined
        </label>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((g) => (
          <section key={g.status} className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-3">
            <header className="flex items-baseline justify-between">
              <h2 className="font-semibold">
                {STATUS_LABELS[g.status]} <span className="font-normal text-muted-foreground">({g.items.length})</span>
              </h2>
              <span className="text-xs text-muted-foreground">{COLUMN_HINTS[g.status]}</span>
            </header>
            {g.items.length === 0 ? (
              <p className="text-xs text-muted-foreground">None</p>
            ) : (
              <ul className="flex max-h-[28rem] flex-col gap-2 overflow-y-auto">
                {g.items.map((i) => {
                  const fu = followUpState(i.next_follow_up, false, today);
                  return (
                    <li key={i.booking_id}>
                      <Link href={`/venues/${i.venue_id}`} className="block rounded-lg border bg-background p-2 text-sm hover:bg-muted">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-medium">{i.venue_name}</span>
                          {i.last_year_cents > 0 && (
                            <span className="text-xs tabular-nums text-muted-foreground">{formatDollars(i.last_year_cents)} last yr</span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                          {i.area && <span>{i.area}</span>}
                          <span>{staffName(i.owner_profile_id) ?? "unassigned"}</span>
                          {i.last_contact && <span>last contact {shortDate(i.last_contact)}</span>}
                          {i.next_follow_up && (
                            <span className={fu === "overdue" ? "font-medium text-destructive" : fu === "today" ? "font-medium text-foreground" : ""}>
                              follow up {shortDate(i.next_follow_up)}
                            </span>
                          )}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
