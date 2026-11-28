"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { formatDollars } from "@/lib/money";
import type { VenueListItem } from "@/lib/venues-data";

type Sort = "takings" | "average" | "name";
type Show = "all" | "2026" | "prospects";

const KIND_LABELS: Record<string, string> = {
  pub: "Pub",
  restaurant: "Restaurant",
  diner: "Diner",
  brewery: "Brewery",
  retirement: "Retirement",
  school: "School",
  media: "Media",
  other: "Other",
};

const selectClass =
  "h-9 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

export function VenueList({ venues }: { venues: VenueListItem[] }) {
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");
  const [kind, setKind] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [sort, setSort] = useState<Sort>("takings");

  const areas = useMemo(
    () => [...new Set(venues.map((v) => v.area).filter(Boolean))].sort() as string[],
    [venues],
  );

  const visited = (v: VenueListItem) => v.summary.paidShows + v.summary.unpaidShows > 0;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return venues
      .filter((v) => !q || v.name.toLowerCase().includes(q) || v.notes?.toLowerCase().includes(q))
      .filter((v) => !area || v.area === area)
      .filter((v) => !kind || v.kind === kind)
      .filter((v) => show === "all" || (show === "2026" ? visited(v) : !visited(v)))
      .sort((a, b) =>
        sort === "name"
          ? a.name.localeCompare(b.name)
          : sort === "average"
            ? b.summary.averageCents - a.summary.averageCents
            : b.summary.totalCents - a.summary.totalCents,
      );
  }, [venues, query, area, kind, show, sort]);

  const total = filtered.reduce((s, v) => s + v.summary.totalCents, 0);
  const visitedCount = venues.filter(visited).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Venues" value={String(venues.length)} />
        <Stat label="Performed at in 2026" value={String(visitedCount)} />
        <Stat label="Prospects to try" value={String(venues.length - visitedCount)} />
        <Stat label="Shown venues' 2026 takings" value={formatDollars(total)} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="Search name or notes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-9 min-w-0 flex-1 basis-48"
          aria-label="Search venues"
        />
        <select className={selectClass} value={show} onChange={(e) => setShow(e.target.value as Show)} aria-label="Which venues">
          <option value="all">All venues</option>
          <option value="2026">Visited in 2026</option>
          <option value="prospects">Prospects</option>
        </select>
        <select className={selectClass} value={area} onChange={(e) => setArea(e.target.value)} aria-label="Area">
          <option value="">Any area</option>
          {areas.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type">
          <option value="">Any type</option>
          {Object.entries(KIND_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <select className={selectClass} value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
          <option value="takings">Sort: total takings</option>
          <option value="average">Sort: average per show</option>
          <option value="name">Sort: name</option>
        </select>
      </div>

      <p className="text-sm text-muted-foreground">
        {filtered.length} of {venues.length} venues
      </p>

      {/* Cards on phones, table on wider screens. */}
      <ul className="flex flex-col gap-2 sm:hidden">
        {filtered.map((v) => (
          <li key={v.id}>
            <Link href={`/venues/${v.id}`} className="block rounded-xl border p-3 hover:bg-muted">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{v.name}</span>
                <span className="tabular-nums">{v.summary.totalCents ? formatDollars(v.summary.totalCents) : "—"}</span>
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {[KIND_LABELS[v.kind], v.area, showsLabel(v), v.summary.bestSlot && `best: ${v.summary.bestSlot.slot}`]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-xl border sm:block">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-2 font-medium">Venue</th>
              <th className="p-2 font-medium">Type</th>
              <th className="p-2 font-medium">Area</th>
              <th className="p-2 text-right font-medium">2026 shows</th>
              <th className="p-2 text-right font-medium">Takings</th>
              <th className="p-2 text-right font-medium">Avg / show</th>
              <th className="p-2 font-medium">Best run</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((v) => (
              <tr key={v.id} className="border-t hover:bg-muted/40">
                <td className="p-2">
                  <Link href={`/venues/${v.id}`} className="font-medium underline-offset-4 hover:underline">
                    {v.name}
                  </Link>
                  {v.needs_flooring && <span className="ml-2 text-xs text-muted-foreground">flooring</span>}
                </td>
                <td className="p-2">{KIND_LABELS[v.kind]}</td>
                <td className="p-2">{v.area ?? <span className="text-muted-foreground">—</span>}</td>
                <td className="p-2 text-right tabular-nums">{showsLabel(v) ?? "—"}</td>
                <td className="p-2 text-right tabular-nums">
                  {v.summary.totalCents ? formatDollars(v.summary.totalCents) : "—"}
                </td>
                <td className="p-2 text-right tabular-nums">
                  {v.summary.averageCents ? formatDollars(v.summary.averageCents) : "—"}
                </td>
                <td className="p-2">{v.summary.bestSlot?.slot ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function showsLabel(v: VenueListItem): string | null {
  const { paidShows, unpaidShows } = v.summary;
  if (!paidShows && !unpaidShows) return null;
  return unpaidShows ? `${paidShows} + ${unpaidShows} unpaid` : String(paidShows);
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}
