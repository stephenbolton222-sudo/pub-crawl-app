import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getOrgContext } from "@/lib/app-data";
import { arrivalTime, format12h } from "@/lib/schedule";
import { formatLongDate, getRunBuilder, getSettings } from "@/lib/schedule-data";

export const metadata: Metadata = { title: "Schedule sheet" };

export default function SheetPage({ params }: PageProps<"/schedule/[runId]/sheet">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 print:p-0">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <Sheet params={params} />
      </Suspense>
    </main>
  );
}

const CHECKLIST_TITLES: Record<string, string> = { leader: "Leaders", driver: "Drivers", walking: "Walking teams" };

async function Sheet({ params }: Pick<PageProps<"/schedule/[runId]/sheet">, "params">) {
  const { runId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(runId)) notFound();
  const ctx = await getOrgContext();
  if (!ctx?.current) notFound();
  const [data, s] = await Promise.all([getRunBuilder(runId, ctx.current.id), getSettings(ctx.current.id)]);
  if (!data) notFound();
  const { run, teams, members, shows, dancers, drivers, kits, venues } = data;
  const dancerBy = new Map(dancers.map((d) => [d.id, d]));
  const driverBy = new Map(drivers.map((d) => [d.id, d]));
  const venueBy = new Map(venues.map((v) => [v.id, v]));
  const kitBy = new Map(kits.map((k) => [k.id, k.name]));
  const arrive = arrivalTime(run.starts_at, teams.map((t) => t.departure_time), s?.arrival_buffer_minutes ?? 15);
  const firstName = (id: string | null) => (id ? dancerBy.get(id)?.first_name ?? "" : "");

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2 print:hidden">
        <Link href={`/schedule/${run.id}`} className="text-sm text-muted-foreground hover:underline">
          ← Back to the team builder
        </Link>
        <span className="text-xs text-muted-foreground">
          {run.published ? "Published" : "Draft: not visible to families yet"} · Use your browser&apos;s Print to make a paper copy.
        </span>
      </div>

      <header>
        <h1 className="text-2xl font-semibold">
          {formatLongDate(run.date)} · {run.name} run
        </h1>
        <p className="text-sm text-muted-foreground">
          Arrive at the studio by <strong className="text-foreground">{format12h(arrive)}</strong>
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border bg-card p-4">
          <h2 className="mb-2 font-semibold">Set list (12–15 min)</h2>
          <ol className="flex flex-col gap-0.5 text-sm">
            {(s?.set_list ?? []).map((i, n) => (
              <li key={n}>
                {i.optional && <span className="text-muted-foreground">Optional: </span>}
                {i.title}
                {i.length && <span className="text-muted-foreground"> ({i.length})</span>}
                {i.note && <span className="text-xs text-muted-foreground"> · {i.note}</span>}
              </li>
            ))}
          </ol>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <h2 className="mb-2 font-semibold">Announcement</h2>
          <p className="text-sm">{(s?.announcement_template ?? "").replace(/\{venue\}/g, "[venue]")}</p>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 print:grid-cols-2">
        {teams.length === 0 && <p className="text-sm text-muted-foreground">No teams yet.</p>}
        {teams.map((t) => {
          const mine = members.filter((m) => m.team_id === t.id);
          const leaders = mine.filter((m) => m.role === "leader").map((m) => dancerBy.get(m.participant_id!)?.name);
          const dancersHere = mine.filter((m) => m.role === "member").map((m) => firstName(m.participant_id));
          const driversHere = mine.filter((m) => m.role === "driver").map((m) => driverBy.get(m.driver_id!));
          const stops = shows.filter((x) => x.team_id === t.id);
          return (
            <article key={t.id} className="break-inside-avoid rounded-xl border bg-card p-4 text-sm">
              <h2 className="text-lg font-semibold text-brand-navy">Team {t.number}</h2>
              <p className="text-muted-foreground">
                Leaves {format12h(t.departure_time) || "—"}
                {t.kit_id && ` · ${kitBy.get(t.kit_id)}`}
                {t.walking && " · walking"}
                {t.carries_flooring && " · take flooring"}
              </p>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt className="text-muted-foreground">Leaders</dt>
                <dd>{leaders.filter(Boolean).join(", ") || "—"}</dd>
                <dt className="text-muted-foreground">Dancers</dt>
                <dd>{dancersHere.filter(Boolean).join(", ") || "—"}</dd>
                <dt className="text-muted-foreground">Drivers</dt>
                <dd>{driversHere.map((d) => (d ? `${d.name} (${d.seats})` : "")).join(", ") || (t.walking ? "Walking" : "—")}</dd>
              </dl>
              <ol className="mt-3 flex flex-col gap-1 border-t pt-2">
                {stops.length === 0 && <li className="text-muted-foreground">No stops yet</li>}
                {stops.map((x) => {
                  const v = venueBy.get(x.venue_id);
                  return (
                    <li key={x.id} className="flex gap-3">
                      <span className="w-16 shrink-0 tabular-nums font-medium">{format12h(x.scheduled_start)}</span>
                      <span>
                        {v?.name}
                        {v?.needs_flooring && <span className="text-xs text-brand-orange-text"> · flooring</span>}
                        {v?.address && <span className="block text-xs text-muted-foreground">{v.address}</span>}
                      </span>
                    </li>
                  );
                })}
              </ol>
              {t.notes && <p className="mt-2 text-xs text-muted-foreground">{t.notes}</p>}
            </article>
          );
        })}
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {Object.entries(s?.checklists ?? {})
          .filter(([, items]) => items.length > 0)
          .map(([role, items]) => (
            <div key={role} className="break-inside-avoid rounded-xl border bg-card p-4">
              <h2 className="mb-2 font-semibold">{CHECKLIST_TITLES[role] ?? role} checklist</h2>
              <ul className="flex flex-col gap-1 text-sm">
                {items.map((item, n) => (
                  <li key={n} className="flex gap-2">
                    <span aria-hidden="true">☐</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
      </section>
    </>
  );
}
