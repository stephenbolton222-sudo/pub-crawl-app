"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AutoSaveSelect } from "@/components/autosave-select";
import { Input } from "@/components/ui/input";
import type { StaffMember } from "@/lib/app-data";
import { formatDollars } from "@/lib/money";
import { BOOKING_STATUSES, STATUS_LABELS, followUpState, STATUS_TONES, type BookingStatus } from "@/lib/outreach";
import type { BoardItem } from "@/lib/outreach-data";
import { cn } from "@/lib/utils";
import { setBookingField } from "../venues/actions";

const selectClass =
  "h-9 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

const statusOptions = BOOKING_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }));

const shortDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: iso.length === 10 ? "UTC" : "America/New_York",
  });

/**
 * The outreach list as a simple table, like the old spreadsheet: one row per
 * venue, status and organizer editable in place, latest note at a glance.
 */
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
  const [status, setStatus] = useState<"" | BookingStatus>("");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    const c = Object.fromEntries(BOOKING_STATUSES.map((s) => [s, 0])) as Record<BookingStatus, number>;
    for (const i of items) c[i.status as BookingStatus] = (c[i.status as BookingStatus] ?? 0) + 1;
    return c;
  }, [items]);

  const ownerOptions = [{ value: "", label: "—" }, ...staff.map((s) => ({ value: s.id, label: s.name }))];

  const rows = items
    .filter((i) =>
      owner === "all" ? true : owner === "mine" ? i.owner_profile_id === userId : owner === "none" ? !i.owner_profile_id : i.owner_profile_id === owner,
    )
    .filter((i) => !status || i.status === status)
    .filter((i) => {
      const q = query.trim().toLowerCase();
      return !q || i.venue_name.toLowerCase().includes(q) || i.area?.toLowerCase().includes(q);
    })
    .sort((a, b) => b.last_year_cents - a.last_year_cents || a.venue_name.localeCompare(b.venue_name));

  return (
    <div className="flex flex-col gap-3">
      {/* Status counts double as quick filters. */}
      <div className="flex flex-wrap gap-1.5 text-sm">
        <button
          type="button"
          onClick={() => setStatus("")}
          className={cn("rounded-full border px-3 py-1", !status ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}
        >
          All {items.length}
        </button>
        {BOOKING_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(status === s ? "" : s)}
            className={cn(
              "rounded-full border px-3 py-1",
              status === s ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent",
            )}
          >
            {STATUS_LABELS[s]} {counts[s]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder="Find a venue or area"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-9 min-w-0 flex-1 basis-40 bg-card"
          aria-label="Find a venue or area"
        />
        <select className={selectClass} value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Organizer">
          <option value="all">Everyone</option>
          <option value="mine">Mine</option>
          <option value="none">Nobody yet</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[44rem] text-sm">
          <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-2 pl-3 font-medium">Venue</th>
              <th className="p-2 font-medium">Status</th>
              <th className="p-2 font-medium">Organizer</th>
              <th className="p-2 font-medium">Latest note</th>
              <th className="p-2 pr-3 font-medium">Follow up</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-muted-foreground">
                  No venues match.
                </td>
              </tr>
            )}
            {rows.map((i) => {
              const fu = followUpState(i.next_follow_up, false, today);
              return (
                <tr key={i.booking_id} className="border-t align-top hover:bg-muted/30">
                  <td className="p-2 pl-3">
                    <Link href={`/venues/${i.venue_id}`} className="font-medium underline-offset-4 hover:underline">
                      {i.venue_name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {[i.area, i.last_year_cents > 0 && `${formatDollars(i.last_year_cents)} last year`].filter(Boolean).join(" · ")}
                    </div>
                  </td>
                  <td className="p-2">
                    <AutoSaveSelect
                      action={setBookingField}
                      fields={{ booking_id: i.booking_id }}
                      name="status"
                      value={i.status}
                      options={statusOptions}
                      label={`Status for ${i.venue_name}`}
                      tones={STATUS_TONES}
                    />
                  </td>
                  <td className="p-2">
                    <AutoSaveSelect
                      action={setBookingField}
                      fields={{ booking_id: i.booking_id }}
                      name="owner_profile_id"
                      value={i.owner_profile_id ?? ""}
                      options={ownerOptions}
                      label={`Organizer for ${i.venue_name}`}
                    />
                  </td>
                  <td className="max-w-xs p-2">
                    {i.last_note ? (
                      <Link href={`/venues/${i.venue_id}`} className="line-clamp-2 hover:underline" title={i.last_note}>
                        <span className="text-xs text-muted-foreground">{i.last_contact && shortDate(i.last_contact)} </span>
                        {i.last_note}
                      </Link>
                    ) : (
                      <Link href={`/venues/${i.venue_id}`} className="text-xs text-muted-foreground hover:underline">
                        + Add a note
                      </Link>
                    )}
                  </td>
                  <td className="whitespace-nowrap p-2 pr-3">
                    {i.next_follow_up ? (
                      <span
                        className={cn(
                          fu === "overdue" && "font-medium text-destructive",
                          fu === "today" && "font-medium text-brand-orange-text",
                        )}
                      >
                        {fu === "today" ? "Today" : shortDate(i.next_follow_up)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Changes to status and organizer save right away. Click a venue to add notes or set a follow-up.
      </p>
    </div>
  );
}
