import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, Checkbox, Field, Select, TextInput } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { format12h } from "@/lib/schedule";
import { LEVELS, SPECIAL_PIECES, VOLUNTEER_KINDS, formatShortDate, getDays, getSettings, type DayRow } from "@/lib/schedule-data";
import { createClient } from "@/lib/supabase/server";
import { deleteDancer, saveDancer, saveDriving, saveHousehold, saveVolunteering, signUpDancer, stopDriving, withdrawDancer } from "./actions";

export const metadata: Metadata = { title: "Family sign-up" };

export default function FamilyPage() {
  return (
    <>
      <header className="border-b bg-card">
        <div className="flex h-1" aria-hidden="true">
          <div className="flex-1 bg-brand-magenta" />
          <div className="flex-1 bg-brand-orange" />
        </div>
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <Image src="/dp-logo.png" alt="" width={36} height={36} className="size-9" priority />
            <span className="leading-tight">
              <span className="block text-sm font-semibold text-brand-navy">Doherty Petri</span>
              <span className="block text-xs text-muted-foreground">Lancaster Pub Crawl</span>
            </span>
          </div>
          <form action="/auth/signout" method="post">
            <Button type="submit" variant="ghost" size="sm">
              Sign out
            </Button>
          </form>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 p-4 py-6">
        <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
          <Family />
        </Suspense>
      </main>
    </>
  );
}

type Participant = {
  id: string;
  first_name: string;
  last_name: string;
  is_minor: boolean;
  level: string | null;
  gender: string | null;
  special_pieces: string[];
  shirt_size: string | null;
};

type ScheduleRow = {
  participant_id: string;
  dancer: string;
  run_date: string;
  run_name: string;
  team_number: number;
  role: string;
  departure_time: string | null;
  leaders: string | null;
  stops: { time: string; venue: string; address: string | null }[];
};

async function Family() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub as string | undefined;
  if (!userId) redirect("/login?next=/family");

  const { data: event } = await supabase
    .from("events")
    .select("id, name, starts_on, ends_on")
    .neq("status", "closed")
    .order("starts_on", { ascending: true, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (!event) {
    return <p className="text-sm text-muted-foreground">There&apos;s no pub crawl to sign up for right now. Check back closer to St. Patrick&apos;s Day!</p>;
  }

  const [settings, days, { data: profile }, { data: household }, { data: dancers }, { data: signups }, { data: avail }, { data: driving }, { data: volunteering }, { data: arrivals }, { data: schedule }] =
    await Promise.all([
      getSettings(event.id),
      getDays(event.id),
      supabase.from("profiles").select("full_name, email, phone").eq("id", userId).single(),
      supabase.from("households").select("phone, emergency_name, emergency_phone").eq("profile_id", userId).maybeSingle(),
      supabase.from("participants").select("id, first_name, last_name, is_minor, level, gender, special_pieces, shirt_size").eq("household_profile_id", userId).order("first_name"),
      supabase.from("event_participants").select("participant_id, agreement_accepted_at, agreement_version").eq("event_id", event.id),
      supabase.from("availability").select("participant_id, run_id").eq("event_id", event.id),
      supabase.from("drivers").select("id, seats, phone, run_ids, notes").eq("event_id", event.id).eq("profile_id", userId).maybeSingle(),
      supabase.from("volunteer_signups").select("kind, detail").eq("event_id", event.id).eq("profile_id", userId),
      supabase.rpc("run_arrival_times", { p_event: event.id }),
      supabase.rpc("my_schedule", { p_event: event.id }),
    ]);

  const open = settings?.signups_open ?? false;
  const arrivalBy = new Map(((arrivals ?? []) as { run_id: string; arrival: string }[]).map((a) => [a.run_id, a.arrival]));
  const signupBy = new Map((signups ?? []).map((s) => [s.participant_id as string, s]));
  const runsBy = new Map<string, Set<string>>();
  for (const a of avail ?? []) runsBy.set(a.participant_id, (runsBy.get(a.participant_id) ?? new Set()).add(a.run_id));
  const myVolunteering = new Map((volunteering ?? []).map((v) => [v.kind as string, v.detail as string | null]));
  const mySchedule = (schedule ?? []) as ScheduleRow[];
  const kids = (dancers ?? []) as Participant[];
  const dates =
    event.starts_on && event.ends_on ? `${formatShortDate(event.starts_on)} – ${formatShortDate(event.ends_on)}` : "Dates coming soon";

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold">{event.name}</h1>
        <p className="text-sm text-muted-foreground">
          {dates} ·{" "}
          {open ? <span className="font-medium text-brand-green-text">Sign-ups are open</span> : <span>Sign-ups aren&apos;t open yet</span>}
        </p>
      </div>

      {mySchedule.length > 0 && (
        <Card className="border-brand-green/40">
          <CardHeader>
            <CardTitle>Your schedule</CardTitle>
            <CardDescription>Shows can still be added on the day by team leaders.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {mySchedule.map((r, n) => (
              <div key={n} className="text-sm">
                <div className="font-medium">
                  {r.dancer} · {formatShortDate(r.run_date)} {r.run_name} · Team {r.team_number}
                  {r.role === "leader" && " (leader)"}
                </div>
                <div className="text-muted-foreground">
                  Leaves the studio {format12h(r.departure_time) || "—"}
                  {r.leaders && ` · Leaders: ${r.leaders}`}
                </div>
                <ol className="mt-1 flex flex-col">
                  {r.stops.map((s, i) => (
                    <li key={i}>
                      <span className="inline-block w-16 tabular-nums">{format12h(s.time)}</span>
                      {s.venue}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Step n={1} title="About you">
        <ActionForm action={saveHousehold}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Your name">
              <TextInput name="full_name" required defaultValue={profile?.full_name ?? ""} autoComplete="name" />
            </Field>
            <Field label="Phone">
              <TextInput type="tel" name="phone" defaultValue={household?.phone ?? profile?.phone ?? ""} autoComplete="tel" />
            </Field>
            <Field label="Emergency contact">
              <TextInput name="emergency_name" defaultValue={household?.emergency_name ?? ""} />
            </Field>
            <Field label="Emergency phone">
              <TextInput type="tel" name="emergency_phone" defaultValue={household?.emergency_phone ?? ""} />
            </Field>
          </div>
        </ActionForm>
      </Step>

      <Step n={2} title="Your dancers" description="Add each dancer, then pick the runs they can do.">
        {settings && (
          <details className="rounded-lg border bg-muted/30 p-3 text-sm">
            <summary className="cursor-pointer font-medium">Read the participation agreement (v{settings.agreement_version})</summary>
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
              {settings.agreement_text
                .split(/\r?\n/)
                .filter((l) => l.trim())
                .map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
            </ul>
          </details>
        )}

        {kids.map((k) => {
          const s = signupBy.get(k.id);
          const runs = runsBy.get(k.id) ?? new Set<string>();
          return (
            <div key={k.id} className="flex flex-col gap-3 rounded-xl border bg-background p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">
                    {k.first_name} {k.last_name}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {[k.level, k.is_minor ? "under 18" : "adult"].filter(Boolean).join(" · ")}
                    {s?.agreement_accepted_at ? (
                      <span className="ml-2 font-medium text-brand-green-text">✓ Signed up for {runs.size} run{runs.size === 1 ? "" : "s"}</span>
                    ) : (
                      <span className="ml-2 text-brand-orange-text">Not signed up yet</span>
                    )}
                  </div>
                </div>
                <ConfirmButton action={deleteDancer} fields={{ id: k.id }} label="Delete" question={`Delete ${k.first_name}?`} />
              </div>

              {open && days.length > 0 && (
                <ActionForm action={signUpDancer} submitLabel={s ? "Update sign-up" : "Sign up"}>
                  <input type="hidden" name="participant_id" value={k.id} />
                  <RunPicker days={days} selected={runs} arrivals={arrivalBy} />
                  <Checkbox
                    name="agree"
                    label={`I've read the participation agreement and agree${k.is_minor ? ` on ${k.first_name}'s behalf` : ""}.`}
                    defaultChecked={Boolean(s?.agreement_accepted_at)}
                  />
                  <Field label={k.is_minor ? "Parent / guardian name" : "Your name"}>
                    <TextInput name="agreement_name" required defaultValue={profile?.full_name ?? ""} className="sm:w-72" />
                  </Field>
                </ActionForm>
              )}
              {open && days.length === 0 && <p className="text-sm text-muted-foreground">The run times aren&apos;t posted yet. Check back soon.</p>}

              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground">Edit {k.first_name}&apos;s details</summary>
                <div className="mt-2">
                  <DancerForm dancer={k} />
                </div>
              </details>
              {s && (
                <div>
                  <ConfirmButton
                    action={withdrawDancer}
                    fields={{ participant_id: k.id }}
                    label="Withdraw from this crawl"
                    question={`Withdraw ${k.first_name}?`}
                    confirmLabel="Yes, withdraw"
                  />
                </div>
              )}
            </div>
          );
        })}

        <details className="rounded-xl border border-dashed bg-background p-4" open={kids.length === 0}>
          <summary className="cursor-pointer font-medium">+ Add a dancer</summary>
          <div className="mt-3">
            <DancerForm />
          </div>
        </details>
      </Step>

      {open && days.length > 0 && (
        <Step n={3} title="Driving (optional)" description="Drivers take dancers between venues. Only sign up if you can drive dancers.">
          <ActionForm action={saveDriving} submitLabel={driving ? "Update" : "I can drive"}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Seats for dancers (not counting you)">
                <TextInput type="number" min={1} max={15} name="seats" defaultValue={driving?.seats ?? ""} required />
              </Field>
              <Field label="Phone on the day">
                <TextInput type="tel" name="phone" defaultValue={driving?.phone ?? household?.phone ?? ""} />
              </Field>
            </div>
            <RunPicker days={days} selected={new Set(driving?.run_ids ?? [])} />
          </ActionForm>
          {driving && (
            <ConfirmButton action={stopDriving} fields={{ id: driving.id }} label="I can't drive after all" question="Remove your driving sign-up?" confirmLabel="Yes, remove" />
          )}
        </Step>
      )}

      {open && (
        <Step n={days.length > 0 ? 4 : 3} title="Volunteering (optional)">
          <ActionForm action={saveVolunteering} submitLabel="Save">
            <div className="flex flex-col gap-3">
              {Object.entries(VOLUNTEER_KINDS).map(([kind, label]) => (
                <div key={kind} className="grid gap-2 sm:grid-cols-[18rem_1fr] sm:items-center">
                  <Checkbox name="kind" value={kind} label={label} defaultChecked={myVolunteering.has(kind)} />
                  <TextInput name={`detail_${kind}`} placeholder="Details (optional)" defaultValue={myVolunteering.get(kind) ?? ""} aria-label={`${label} details`} />
                </div>
              ))}
            </div>
          </ActionForm>
        </Step>
      )}
    </>
  );
}

function Step({ n, title, description, children }: { n: number; title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">{n}</span>
          {title}
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

function RunPicker({ days, selected, arrivals }: { days: DayRow[]; selected: Set<string>; arrivals?: Map<string, string> }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">Runs {arrivals ? "(arrive by the time shown)" : ""}</legend>
      {days.map((d) => (
        <div key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="w-28 text-sm text-muted-foreground">{formatShortDate(d.date)}</span>
          {d.runs.map((r) => (
            <label key={r.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="run_id" value={r.id} defaultChecked={selected.has(r.id)} className="size-4 accent-primary" />
              {r.name}
              {arrivals?.get(r.id) && <span className="text-xs text-muted-foreground">arrive {format12h(arrivals.get(r.id))}</span>}
            </label>
          ))}
        </div>
      ))}
    </fieldset>
  );
}

function DancerForm({ dancer }: { dancer?: Participant }) {
  return (
    <ActionForm action={saveDancer} submitLabel={dancer ? "Save" : "Add dancer"} submitVariant={dancer ? "outline" : "default"} resetOnSuccess={!dancer}>
      {dancer && <input type="hidden" name="id" value={dancer.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First name">
          <TextInput name="first_name" required defaultValue={dancer?.first_name} />
        </Field>
        <Field label="Last name">
          <TextInput name="last_name" required defaultValue={dancer?.last_name} />
        </Field>
        <Field label="Level">
          <Select name="level" defaultValue={dancer?.level ?? "Open Champion"} options={LEVELS.map((l) => ({ value: l, label: l }))} />
        </Field>
        <Field label="Shirt size" hint="For the QR code shirts">
          <Select
            name="shirt_size"
            defaultValue={dancer?.shirt_size ?? ""}
            options={["", "Youth M", "Youth L", "Adult S", "Adult M", "Adult L", "Adult XL"].map((s) => ({ value: s, label: s || "—" }))}
          />
        </Field>
        <Field label="Gender (optional)" hint="Helps us balance teams">
          <TextInput name="gender" defaultValue={dancer?.gender ?? ""} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-4">
        <Checkbox name="is_minor" label="Under 18" defaultChecked={dancer ? dancer.is_minor : true} />
        {Object.entries(SPECIAL_PIECES).map(([value, label]) => (
          <Checkbox key={value} name="special_pieces" value={value} label={label} defaultChecked={dancer?.special_pieces.includes(value)} />
        ))}
      </div>
    </ActionForm>
  );
}
