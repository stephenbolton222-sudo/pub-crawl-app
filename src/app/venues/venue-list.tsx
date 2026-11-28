"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { formatDollars } from "@/lib/money";
import type { VenueListItem } from "@/lib/venues-data";

type Sort = "y2026" | "y2025" | "average" | "name";
type Show = "all" | "2026" | "2025" | "prospects" | "inactive";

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

const yearTotal = (v: VenueListItem, year: string) => v.byYear[year]?.totalCents ?? 0;
const visitedIn = (v: VenueListItem, year: string) => {
  const s = v.byYear[year];
  return Boolean(s && s.shows + s.skipped > 0);
};
const everVisited = (v: VenueListItem) => Object.keys(v.byYear).length > 0;

export function VenueList({ venues }: { venues: VenueListItem[] }) {
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");
  const [kind, setKind] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [sort, setSort] = useState<Sort>("y2026");

  const areas = useMemo(
    () => [...new Set(venues.map((v) => v.area).filter(Boolean))].sort() as string[],
    [venues],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return venues
      .filter(
        (v) =>
          !q ||
          v.name.toLowerCase().includes(q) ||
          v.notes?.toLowerCase().includes(q) ||
          v.address?.toLowerCase().includes(q),
      )
      .filter((v) => !area || v.area === area)
      .filter((v) => !kind || v.kind === kind)
      .filter((v) => {
        if (show === "inactive") return !v.active;
        if (!v.active && show !== "all") return false;
        if (show === "2026" || show === "2025") return visitedIn(v, show);
        if (show === "prospects") return !everVisited(v);
        return true;
      })
      .sort((a, b) => {
        if (sort === "name") return a.name.localeCompare(b.name);
        if (sort === "average") return b.summary.averageCents - a.summary.averageCents;
        const year = sort === "y2025" ? "2025" : "2026";
        return yearTotal(b, year) - yearTotal(a, year) || yearTotal(b, "2025") - yearTotal(a, "2025");
      });
  }, [venues, query, area, kind, show, sort]);

  const totalFor = (year: string) => filtered.reduce((s, v) => s + yearTotal(v, year), 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Venues" value={String(venues.filter((v) => v.active).length)} />
        <Stat label="Prospects (never visited)" value={String(venues.filter((v) => v.active && !everVisited(v)).length)} />
        <Stat label="2025 takings (shown)" value={formatDollars(totalFor("2025"))} />
        <Stat label="2026 takings (shown)" value={formatDollars(totalFor("2026"))} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="Search name, notes or address"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-9 min-w-0 flex-1 basis-48"
          aria-label="Search venues"
        />
        <select className={selectClass} value={show} onChange={(e) => setShow(e.target.value as Show)} aria-label="Which venues">
          <option value="all">All venues</option>
          <option value="2026">Visited in 2026</option>
          <option value="2025">Visited in 2025</option>
          <option value="prospects">Prospects</option>
          <option value="inactive">Closed / inactive</option>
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
          <option value="y2026">Sort: 2026 takings</option>
          <option value="y2025">Sort: 2025 takings</option>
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
                <span className="font-medium">
                  {v.name}
                  {!v.active && <span className="ml-2 text-xs text-muted-foreground">closed</span>}
                </span>
                <span className="tabular-nums">{yearTotal(v, "2026") ? formatDollars(yearTotal(v, "2026")) : "—"}</span>
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {[
                  KIND_LABELS[v.kind],
                  v.area,
                  yearTotal(v, "2025") ? `2025: ${formatDollars(yearTotal(v, "2025"))}` : null,
                  v.summary.bestSlot && `best: ${v.summary.bestSlot.slot}`,
                ]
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
              <th className="p-2 text-right font-medium">2025</th>
              <th className="p-2 text-right font-medium">2026</th>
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
                  {!v.active && <span className="ml-2 text-xs text-muted-foreground">closed</span>}
                </td>
                <td className="p-2">{KIND_LABELS[v.kind]}</td>
                <td className="p-2">{v.area ?? <span className="text-muted-foreground">—</span>}</td>
                <YearCell v={v} year="2025" />
                <YearCell v={v} year="2026" />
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

function YearCell({ v, year }: { v: VenueListItem; year: string }) {
  const s = v.byYear[year];
  if (!s) return <td className="p-2 text-right text-muted-foreground">—</td>;
  return (
    <td className="p-2 text-right tabular-nums">
      {s.totalCents ? formatDollars(s.totalCents) : "$0"}
      <span className="ml-1 text-xs text-muted-foreground">
        ({s.shows}
        {s.skipped ? `, ${s.skipped} skipped` : ""})
      </span>
    </td>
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
