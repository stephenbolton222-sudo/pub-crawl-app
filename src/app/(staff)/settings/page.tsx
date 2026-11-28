import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm, Checkbox, Field, TextArea, TextInput } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getOrgContext } from "@/lib/app-data";
import { getSettings } from "@/lib/schedule-data";
import { createClient } from "@/lib/supabase/server";
import { addKit, deleteKit, saveEventDetails, saveSettings } from "./actions";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">
      <div>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-muted-foreground">Things that change year to year. Defaults come from 2026.</p>
      </div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <Settings />
      </Suspense>
    </main>
  );
}

async function Settings() {
  const ctx = await getOrgContext();
  if (!ctx?.current) return <p className="text-sm text-muted-foreground">No crawl being planned.</p>;
  const supabase = await createClient();
  const [s, { data: event }, { data: kits }] = await Promise.all([
    getSettings(ctx.current.id),
    supabase.from("events").select("name, starts_on, ends_on").eq("id", ctx.current.id).single(),
    supabase.from("kits").select("id, name, items").order("name"),
  ]);
  if (!s) return <p className="text-sm text-muted-foreground">Settings not found.</p>;

  const setListText = s.set_list
    .map((i) => `${i.optional ? "Optional: " : ""}${i.title}${i.length ? ` (${i.length})` : ""}${i.note ? ` - ${i.note}` : ""}`)
    .join("\n");

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>The crawl</CardTitle>
          <CardDescription>Dates show on the family sign-up page.</CardDescription>
        </CardHeader>
        <CardContent>
          <ActionForm action={saveEventDetails}>
            <Field label="Name">
              <TextInput name="name" defaultValue={event?.name ?? ""} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="First day">
                <TextInput type="date" name="starts_on" defaultValue={event?.starts_on ?? ""} />
              </Field>
              <Field label="Last day">
                <TextInput type="date" name="ends_on" defaultValue={event?.ends_on ?? ""} />
              </Field>
            </div>
          </ActionForm>
        </CardContent>
      </Card>

      <ActionForm action={saveSettings} submitLabel="Save settings" className="gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Sign-ups &amp; timing</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Checkbox name="signups_open" label="Family sign-ups are open" defaultChecked={s.signups_open} />
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Arrive before departure (min)" hint="Families see: earliest team departure minus this.">
                <TextInput type="number" min={0} name="arrival_buffer_minutes" defaultValue={s.arrival_buffer_minutes} />
              </Field>
              <Field label="Show length (min)">
                <TextInput type="number" min={1} name="default_show_minutes" defaultValue={s.default_show_minutes} />
              </Field>
              <Field label="Travel between stops (min)">
                <TextInput type="number" min={0} name="travel_buffer_minutes" defaultValue={s.travel_buffer_minutes} />
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Show</CardTitle>
            <CardDescription>Printed on every team&apos;s schedule.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Field label="Set list" hint="One per line. Start with “Optional:”, put the length in brackets, add a note after a dash.">
              <TextArea name="set_list" rows={7} defaultValue={setListText} className="font-mono text-xs" />
            </Field>
            <Field label="Announcement" hint="{venue} is replaced with the venue's name.">
              <TextArea name="announcement_template" rows={6} defaultValue={s.announcement_template ?? ""} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Participation agreement</CardTitle>
            <CardDescription>Families accept this when signing up. Change the version when you change the wording.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Field label="Version">
              <TextInput name="agreement_version" defaultValue={s.agreement_version} className="w-40" />
            </Field>
            <Field label="Agreement" hint="One point per line.">
              <TextArea name="agreement_text" rows={10} defaultValue={s.agreement_text} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Checklists</CardTitle>
            <CardDescription>One item per line. Printed on team schedules.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <Field label="Leaders">
              <TextArea name="checklist_leader" rows={8} defaultValue={(s.checklists.leader ?? []).join("\n")} />
            </Field>
            <Field label="Drivers">
              <TextArea name="checklist_driver" rows={8} defaultValue={(s.checklists.driver ?? []).join("\n")} />
            </Field>
            <Field label="Walking teams">
              <TextArea name="checklist_walking" rows={8} defaultValue={(s.checklists.walking ?? []).join("\n")} />
            </Field>
          </CardContent>
        </Card>
      </ActionForm>

      <Card>
        <CardHeader>
          <CardTitle>Sound kits</CardTitle>
          <CardDescription>Color-coded kits you assign to teams.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {(kits ?? []).length === 0 && <p className="text-sm text-muted-foreground">No kits yet.</p>}
          <ul className="flex flex-col divide-y text-sm">
            {(kits ?? []).map((k) => (
              <li key={k.id} className="flex items-start justify-between gap-3 py-2">
                <div>
                  <div className="font-medium">{k.name}</div>
                  {k.items && <div className="text-xs text-muted-foreground">{k.items}</div>}
                </div>
                <ConfirmButton action={deleteKit} fields={{ id: k.id }} question="Delete kit?" />
              </li>
            ))}
          </ul>
          <ActionForm action={addKit} submitLabel="Add kit" resetOnSuccess submitVariant="outline">
            <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
              <Field label="Name">
                <TextInput name="name" placeholder="Green kit" />
              </Field>
              <Field label="What's in it">
                <TextInput name="items" placeholder="Speaker, mic, cables, dongle, charger, QR sign, money bag" />
              </Field>
            </div>
          </ActionForm>
        </CardContent>
      </Card>
    </>
  );
}
