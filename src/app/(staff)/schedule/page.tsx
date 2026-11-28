import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, Checkbox, Field, Select, TextInput } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getOrgContext } from "@/lib/app-data";
import { format12h } from "@/lib/schedule";
import { formatLongDate, getDays } from "@/lib/schedule-data";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { addDay, addRun, deleteDay, deleteRun } from "./actions";

export const metadata: Metadata = { title: "Schedule" };

export default function SchedulePage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4">
      <div>
        <h1 className="text-2xl font-semibold">Schedule</h1>
        <p className="text-sm text-muted-foreground">
          Add the crawl days, then build each run&apos;s teams. Publish a run when it&apos;s ready for families and leaders.
        </p>
      </div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <Days />
      </Suspense>
    </main>
  );
}

async function Days() {
  const ctx = await getOrgContext();
  if (!ctx?.current) return <p className="text-sm text-muted-foreground">No crawl being planned.</p>;
  const supabase = await createClient();
  const [days, { data: teams }, { data: avail }] = await Promise.all([
    getDays(ctx.current.id),
    supabase.from("teams").select("run_id").eq("event_id", ctx.current.id),
    supabase.from("availability").select("run_id").eq("event_id", ctx.current.id),
  ]);
  const teamCount = new Map<string, number>();
  for (const t of teams ?? []) teamCount.set(t.run_id, (teamCount.get(t.run_id) ?? 0) + 1);
  const availCount = new Map<string, number>();
  for (const a of avail ?? []) availCount.set(a.run_id, (availCount.get(a.run_id) ?? 0) + 1);

  return (
    <>
      {days.length === 0 && (
        <div className="rounded-xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
          No days yet. Add the first crawl day below. Breakfast, Lunch and Dinner runs are added for you.
        </div>
      )}

      {days.map((d) => (
        <Card key={d.id}>
          <CardHeader className="flex-row items-center justify-between gap-3">
            <CardTitle>
              {formatLongDate(d.date)}
              {d.kind === "shows" && <span className="ml-2 text-sm font-normal text-muted-foreground">Shows day</span>}
            </CardTitle>
            <ConfirmButton action={deleteDay} fields={{ id: d.id }} label="Delete day" question="Delete this day, its runs and teams?" />
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <ul className="grid gap-2 sm:grid-cols-3">
              {d.runs.map((r) => (
                <li key={r.id} className="relative rounded-lg border bg-background p-3 text-sm transition-colors hover:border-primary/40">
                  <Link href={`/schedule/${r.id}`} className="font-medium text-brand-navy after:absolute after:inset-0">
                    {r.name}
                  </Link>
                  <div className="text-xs text-muted-foreground">
                    {format12h(r.starts_at)}
                    {r.ends_at && `–${format12h(r.ends_at)}`}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs">
                    <span>{teamCount.get(r.id) ?? 0} teams</span>
                    <span className="text-muted-foreground">· {availCount.get(r.id) ?? 0} dancers available</span>
                  </div>
                  <span
                    className={cn(
                      "mt-2 inline-block rounded-full px-2 py-0.5 text-xs",
                      r.published ? "bg-brand-green/10 font-medium text-brand-green-text" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {r.published ? "Published" : "Draft"}
                  </span>
                  <div className="relative z-10 mt-1">
                    <ConfirmButton action={deleteRun} fields={{ id: r.id }} label="Delete" question="Delete run and its teams?" />
                  </div>
                </li>
              ))}
            </ul>
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">Add a run to this day</summary>
              <div className="mt-2">
                <ActionForm action={addRun} submitLabel="Add run" resetOnSuccess submitVariant="outline">
                  <input type="hidden" name="day_id" value={d.id} />
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Name">
                      <TextInput name="name" placeholder="Late show" required />
                    </Field>
                    <Field label="Starts">
                      <TextInput type="time" name="starts_at" required />
                    </Field>
                    <Field label="Ends">
                      <TextInput type="time" name="ends_at" />
                    </Field>
                  </div>
                </ActionForm>
              </div>
            </details>
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardHeader>
          <CardTitle>Add a day</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={addDay} submitLabel="Add day" resetOnSuccess>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Date">
                <TextInput type="date" name="date" required />
              </Field>
              <Field label="Kind">
                <Select
                  name="kind"
                  defaultValue="crawl"
                  options={[
                    { value: "crawl", label: "Crawl day" },
                    { value: "shows", label: "Shows day (rec center, rehearsal…)" },
                  ]}
                />
              </Field>
            </div>
            <Checkbox name="standard_runs" label="Add the usual runs (Breakfast, Lunch, Dinner)" defaultChecked />
          </ActionForm>
        </CardContent>
      </Card>
    </>
  );
}
