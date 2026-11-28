import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, Checkbox, Field, Select, TextInput } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getOrgContext } from "@/lib/app-data";
import { formatDollars } from "@/lib/money";
import { STATUS_LABELS } from "@/lib/outreach";
import { arrivalTime, format12h, sortIssues, validateRun } from "@/lib/schedule";
import { formatLongDate, getRunBuilder, getSettings, type Dancer } from "@/lib/schedule-data";
import { cn } from "@/lib/utils";
import { addMember, addShow, addTeam, deleteTeam, removeMember, removeShow, saveTeam, setRunPublished, toggleLeader } from "../actions";

export const metadata: Metadata = { title: "Team builder" };

export default function RunPage({ params }: PageProps<"/schedule/[runId]">) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4">
      <Link href="/schedule" className="text-sm text-muted-foreground hover:underline">
        ← Schedule
      </Link>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <Builder params={params} />
      </Suspense>
    </main>
  );
}

async function Builder({ params }: Pick<PageProps<"/schedule/[runId]">, "params">) {
  const { runId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(runId)) notFound();
  const ctx = await getOrgContext();
  if (!ctx?.current) notFound();
  const [data, settings] = await Promise.all([getRunBuilder(runId, ctx.current.id), getSettings(ctx.current.id)]);
  if (!data) notFound();
  const { run, teams, members, shows, dancers, available, drivers, kits, venues, eventVisits, slot } = data;

  const dancerBy = new Map(dancers.map((d) => [d.id, d]));
  const driverBy = new Map(drivers.map((d) => [d.id, d]));
  const venueBy = new Map(venues.map((v) => [v.id, v]));
  const assigned = new Set(members.map((m) => m.participant_id).filter(Boolean) as string[]);
  const assignedDrivers = new Set(members.map((m) => m.driver_id).filter(Boolean) as string[]);
  const unassigned = dancers.filter((d) => available.has(d.id) && !assigned.has(d.id));
  const runDrivers = drivers.filter((d) => d.run_ids.includes(run.id) && !assignedDrivers.has(d.id));
  const otherDrivers = drivers.filter((d) => !d.run_ids.includes(run.id) && !assignedDrivers.has(d.id));
  const notAvailable = dancers.filter((d) => !available.has(d.id) && !assigned.has(d.id));

  const issues = sortIssues(
    validateRun({
      run: { date: run.date, name: run.name, starts_at: run.starts_at },
      teams,
      members,
      people: dancers.map((d) => ({ id: d.id, name: d.name, can_lead: d.can_lead })),
      drivers: drivers.map((d) => ({ id: d.id, name: d.name, seats: d.seats })),
      shows,
      venues,
      available,
      eventVisits,
      showMinutes: settings?.default_show_minutes ?? 15,
      travelBufferMinutes: settings?.travel_buffer_minutes ?? 10,
    }),
  );
  const arrive = arrivalTime(run.starts_at, teams.map((t) => t.departure_time), settings?.arrival_buffer_minutes ?? 15);
  const errors = issues.filter((i) => i.level === "error").length;

  const venueOptions = [
    { value: "", label: "Pick a venue…" },
    ...[...venues]
      .sort((a, b) => b.slotAverageCents - a.slotAverageCents || a.name.localeCompare(b.name))
      .map((v) => ({
        value: v.id,
        label: [
          v.name,
          v.slotAverageCents ? `avg ${formatDollars(v.slotAverageCents)} at ${slot.toLowerCase()}` : null,
          v.status && v.status !== "prospect" ? STATUS_LABELS[v.status as keyof typeof STATUS_LABELS] : null,
          v.needs_flooring ? "flooring" : null,
        ]
          .filter(Boolean)
          .join(" · "),
      })),
  ];

  const personOptions = [
    { value: "", label: "Add someone…" },
    ...unassigned.map((d) => ({ value: `p:${d.id}`, label: `${d.name}${d.can_lead ? " ★ leader" : ""}` })),
    ...runDrivers.map((d) => ({ value: `d:${d.id}`, label: `🚗 ${d.name} (${d.seats} seats)` })),
    ...otherDrivers.map((d) => ({ value: `d:${d.id}`, label: `🚗 ${d.name} (${d.seats} seats, not signed up for this run)` })),
    ...notAvailable.map((d) => ({ value: `p:${d.id}`, label: `${d.name} (not signed up for this run)` })),
  ];

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            {run.name} <span className="font-normal text-muted-foreground">· {formatLongDate(run.date)}</span>
          </h1>
          <p className="text-sm text-muted-foreground">
            Starts {format12h(run.starts_at)} · dancers arrive by <strong className="text-foreground">{format12h(arrive)}</strong> ·{" "}
            {available.size} signed up · {unassigned.length} not on a team yet
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/schedule/${run.id}/sheet`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            View schedule sheet
          </Link>
          <form action={setRunPublished}>
            <input type="hidden" name="run_id" value={run.id} />
            <input type="hidden" name="published" value={String(!run.published)} />
            <Button type="submit" size="sm" variant={run.published ? "outline" : "default"}>
              {run.published ? "Unpublish" : errors ? `Publish anyway (${errors} problem${errors === 1 ? "" : "s"})` : "Publish"}
            </Button>
          </form>
        </div>
      </div>

      {issues.length > 0 && (
        <Card className={cn(errors ? "border-destructive/40" : "border-brand-orange/40")}>
          <CardContent className="py-3">
            <ul className="flex flex-col gap-1 text-sm">
              {issues.map((i, n) => (
                <li key={n} className="flex gap-2">
                  <span aria-hidden="true" className={i.level === "error" ? "text-destructive" : "text-brand-orange-text"}>
                    {i.level === "error" ? "●" : "▲"}
                  </span>
                  <span>{i.message}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_16rem]">
        <div className="grid gap-4 md:grid-cols-2">
          {teams.map((t) => {
            const mine = members.filter((m) => m.team_id === t.id);
            const leaders = mine.filter((m) => m.role === "leader");
            const dancersHere = mine.filter((m) => m.role === "member");
            const driversHere = mine.filter((m) => m.role === "driver");
            const seats = driversHere.reduce((s, m) => s + (driverBy.get(m.driver_id!)?.seats ?? 0), 0);
            const stops = shows.filter((s) => s.team_id === t.id);
            return (
              <Card key={t.id}>
                <CardHeader className="flex-row items-center justify-between gap-2">
                  <CardTitle>
                    Team {t.number}{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      · leaves {format12h(t.departure_time) || "—"} · {leaders.length + dancersHere.length} dancers
                      {t.walking ? " · walking" : ` · ${seats} seats`}
                    </span>
                  </CardTitle>
                  <ConfirmButton action={deleteTeam} fields={{ id: t.id }} label="Delete" question="Delete team?" />
                </CardHeader>
                <CardContent className="flex flex-col gap-4 text-sm">
                  <section className="flex flex-col gap-1.5">
                    <PersonList title="Leaders" ids={leaders} dancerBy={dancerBy} leaderToggle="member" />
                    <PersonList title="Dancers" ids={dancersHere} dancerBy={dancerBy} leaderToggle="leader" />
                    <div>
                      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Drivers</h3>
                      {driversHere.length === 0 && !t.walking && <p className="text-xs text-muted-foreground">None yet</p>}
                      <ul>
                        {driversHere.map((m) => {
                          const d = driverBy.get(m.driver_id!);
                          return (
                            <li key={m.id} className="flex items-center justify-between gap-2">
                              <span>
                                🚗 {d?.name} <span className="text-xs text-muted-foreground">({d?.seats} seats)</span>
                              </span>
                              <RemoveButton id={m.id} />
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                    <ActionForm action={addMember} submitLabel="Add" submitVariant="outline" className="flex-row flex-wrap items-end gap-2">
                      <input type="hidden" name="team_id" value={t.id} />
                      <input type="hidden" name="run_id" value={run.id} />
                      <Select name="who" aria-label="Person" options={personOptions} className="min-w-0 flex-1 basis-40" />
                      <Select
                        name="role"
                        aria-label="Role"
                        defaultValue="member"
                        options={[
                          { value: "member", label: "Dancer" },
                          { value: "leader", label: "Leader" },
                        ]}
                        className="w-28"
                      />
                    </ActionForm>
                  </section>

                  <section className="flex flex-col gap-1.5 border-t pt-3">
                    <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Stops</h3>
                    {stops.length === 0 && <p className="text-xs text-muted-foreground">No stops yet</p>}
                    <ol className="flex flex-col gap-1">
                      {stops.map((s) => {
                        const v = venueBy.get(s.venue_id);
                        return (
                          <li key={s.id} className="flex items-center justify-between gap-2">
                            <span>
                              <span className="inline-block w-16 tabular-nums text-muted-foreground">{format12h(s.scheduled_start)}</span>
                              <Link href={`/venues/${s.venue_id}`} className="hover:underline">
                                {v?.name ?? "Venue"}
                              </Link>
                            </span>
                            <form action={removeShow}>
                              <input type="hidden" name="id" value={s.id} />
                              <Button type="submit" size="xs" variant="ghost" aria-label={`Remove ${v?.name}`}>
                                ✕
                              </Button>
                            </form>
                          </li>
                        );
                      })}
                    </ol>
                    <ActionForm action={addShow} submitLabel="Add stop" submitVariant="outline" className="flex-row flex-wrap items-end gap-2">
                      <input type="hidden" name="team_id" value={t.id} />
                      <input type="hidden" name="run_id" value={run.id} />
                      <TextInput type="time" name="scheduled_start" aria-label="Time" className="w-28" required />
                      <Select name="venue_id" aria-label="Venue" options={venueOptions} className="min-w-0 flex-1 basis-48" />
                    </ActionForm>
                  </section>

                  <details className="border-t pt-3">
                    <summary className="cursor-pointer text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Departure, kit &amp; notes
                    </summary>
                    <div className="mt-2">
                      <ActionForm action={saveTeam} submitVariant="outline">
                        <input type="hidden" name="team_id" value={t.id} />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Leaves the studio">
                            <TextInput type="time" name="departure_time" defaultValue={t.departure_time?.slice(0, 5) ?? ""} />
                          </Field>
                          <Field label="Sound kit">
                            <Select
                              name="kit_id"
                              defaultValue={t.kit_id ?? ""}
                              options={[{ value: "", label: "None" }, ...kits.map((k) => ({ value: k.id, label: k.name }))]}
                            />
                          </Field>
                        </div>
                        <div className="flex flex-wrap gap-4">
                          <Checkbox name="walking" label="Walking team" defaultChecked={t.walking} />
                          <Checkbox name="carries_flooring" label="Carries flooring" defaultChecked={t.carries_flooring} />
                        </div>
                        <Field label="Notes">
                          <TextInput name="notes" defaultValue={t.notes ?? ""} />
                        </Field>
                      </ActionForm>
                    </div>
                  </details>
                </CardContent>
              </Card>
            );
          })}

          <form action={addTeam} className="flex min-h-32 items-center justify-center rounded-xl border border-dashed bg-card">
            <input type="hidden" name="run_id" value={run.id} />
            <Button type="submit" variant="ghost">
              + Add team {teams.length + 1}
            </Button>
          </form>
        </div>

        <aside className="flex flex-col gap-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Not on a team ({unassigned.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {unassigned.length === 0 ? (
                <p className="text-sm text-muted-foreground">Everyone who signed up is placed.</p>
              ) : (
                <ul className="flex flex-col gap-1 text-sm">
                  {unassigned.map((d) => (
                    <li key={d.id}>
                      {d.name}
                      {d.can_lead && <span className="ml-1 text-xs text-brand-orange-text">★ leader</span>}
                      {d.special_pieces.includes("fiddle") && <span className="ml-1 text-xs text-muted-foreground">fiddle</span>}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Drivers free ({runDrivers.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {runDrivers.length === 0 ? (
                <p className="text-sm text-muted-foreground">No unassigned drivers signed up for this run.</p>
              ) : (
                <ul className="flex flex-col gap-1 text-sm">
                  {runDrivers.map((d) => (
                    <li key={d.id}>
                      {d.name} <span className="text-xs text-muted-foreground">· {d.seats} seats</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  );
}

function PersonList({
  title,
  ids,
  dancerBy,
  leaderToggle,
}: {
  title: string;
  ids: { id: string; participant_id: string | null }[];
  dancerBy: Map<string, Dancer>;
  leaderToggle: "leader" | "member";
}) {
  return (
    <div>
      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>
      {ids.length === 0 && <p className="text-xs text-muted-foreground">None yet</p>}
      <ul>
        {ids.map((m) => {
          const d = dancerBy.get(m.participant_id!);
          return (
            <li key={m.id} className="flex items-center justify-between gap-2">
              <span>
                {d?.name ?? "Dancer"}
                {leaderToggle === "leader" && d?.can_lead && <span className="ml-1 text-xs text-brand-orange-text">★</span>}
              </span>
              <span className="flex items-center">
                <form action={toggleLeader}>
                  <input type="hidden" name="id" value={m.id} />
                  <input type="hidden" name="role" value={leaderToggle} />
                  <Button type="submit" size="xs" variant="ghost" className="text-muted-foreground">
                    {leaderToggle === "leader" ? "Make leader" : "Make dancer"}
                  </Button>
                </form>
                <RemoveButton id={m.id} />
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RemoveButton({ id }: { id: string }) {
  return (
    <form action={removeMember}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="xs" variant="ghost" aria-label="Remove from team">
        ✕
      </Button>
    </form>
  );
}
