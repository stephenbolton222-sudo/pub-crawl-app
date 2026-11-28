import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm, Checkbox, Field, Select, TextInput } from "@/components/action-form";
import { AutoSaveSelect } from "@/components/autosave-select";
import { ConfirmButton } from "@/components/confirm-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getOrgContext } from "@/lib/app-data";
import { format12h } from "@/lib/schedule";
import { LEVELS, VOLUNTEER_KINDS, formatShortDate, getDays, getSettings, getSignups } from "@/lib/schedule-data";
import { addDancer, addDriver, deleteDriver, deleteVolunteer, removeSignup, savePrivateNote, setCanLead, setShirt } from "./actions";

export const metadata: Metadata = { title: "Sign-ups" };

export default function SignupsPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <Signups />
      </Suspense>
    </main>
  );
}

async function Signups() {
  const ctx = await getOrgContext();
  if (!ctx?.current) return <p className="text-sm text-muted-foreground">No crawl being planned.</p>;
  const [{ dancers, drivers, volunteers }, days, settings] = await Promise.all([
    getSignups(ctx.current.id),
    getDays(ctx.current.id),
    getSettings(ctx.current.id),
  ]);
  const runs = days.flatMap((d) => d.runs);
  const runLabel = (id: string) => {
    const r = runs.find((x) => x.id === id);
    return r ? `${formatShortDate(r.date)} ${r.name}` : "";
  };
  const agreed = dancers.filter((d) => d.agreement_accepted_at).length;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Sign-ups</h1>
          <p className="text-sm text-muted-foreground">
            Families sign up at <span className="font-mono text-foreground">/family</span>.{" "}
            {settings?.signups_open ? (
              <span className="font-medium text-brand-green-text">Sign-ups are open.</span>
            ) : (
              <span className="font-medium text-brand-orange-text">Sign-ups are closed. Open them in Settings.</span>
            )}
          </p>
        </div>
        <div className="flex gap-3 text-sm">
          <span>
            <strong>{dancers.length}</strong> dancers
          </span>
          <span>
            <strong>{agreed}</strong> agreements
          </span>
          <span>
            <strong>{drivers.length}</strong> drivers
          </span>
        </div>
      </div>

      {runs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Coverage by run</CardTitle>
            <CardDescription>Who&apos;s available for each run, before teams are built.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-1 font-medium">Run</th>
                  <th className="py-1 text-right font-medium">Dancers</th>
                  <th className="py-1 text-right font-medium">Approved leaders</th>
                  <th className="py-1 text-right font-medium">Driver seats</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => {
                  const here = dancers.filter((d) => d.run_ids.has(r.id));
                  const leaders = here.filter((d) => d.can_lead).length;
                  const seats = drivers.filter((d) => d.run_ids.includes(r.id)).reduce((s, d) => s + d.seats, 0);
                  return (
                    <tr key={r.id} className="border-t">
                      <td className="py-1.5">
                        {formatShortDate(r.date)} · {r.name} <span className="text-xs text-muted-foreground">{format12h(r.starts_at)}</span>
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{here.length}</td>
                      <td className={`py-1.5 text-right tabular-nums ${leaders < 2 && here.length > 0 ? "text-brand-orange-text" : ""}`}>{leaders}</td>
                      <td className={`py-1.5 text-right tabular-nums ${seats < here.length ? "text-brand-orange-text" : ""}`}>{seats}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Dancers ({dancers.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {dancers.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">Nobody has signed up yet.</p>
          ) : (
            <table className="w-full min-w-[48rem] text-sm">
              <thead className="border-y bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-2 pl-4 font-medium">Dancer</th>
                  <th className="p-2 font-medium">Runs</th>
                  <th className="p-2 font-medium">Agreement</th>
                  <th className="p-2 font-medium">Leader?</th>
                  <th className="p-2 font-medium">Shirt</th>
                  <th className="p-2 pr-4 font-medium">Private notes</th>
                </tr>
              </thead>
              <tbody>
                {dancers.map((d) => (
                  <tr key={d.id} className="border-t align-top">
                    <td className="p-2 pl-4">
                      <div className="font-medium">{d.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {[d.level, d.is_minor ? "minor" : "adult", d.household && `family: ${d.household}`, ...d.special_pieces.map((s) => s.replace("_", " "))]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                      <ConfirmButton action={removeSignup} fields={{ participant_id: d.id }} label="Remove" question={`Remove ${d.first_name} from this crawl?`} />
                    </td>
                    <td className="p-2" title={[...d.run_ids].map(runLabel).join("\n")}>
                      {d.run_ids.size} of {runs.length}
                    </td>
                    <td className="p-2">
                      {d.agreement_accepted_at ? (
                        <span className="text-brand-green-text">✓ {d.agreement_version}</span>
                      ) : (
                        <span className="text-brand-orange-text">Not yet</span>
                      )}
                    </td>
                    <td className="p-2">
                      <AutoSaveSelect
                        action={setCanLead}
                        fields={{ participant_id: d.id }}
                        name="can_lead"
                        value={d.can_lead ? "yes" : "no"}
                        options={[
                          { value: "no", label: "No" },
                          { value: "yes", label: "Approved" },
                        ]}
                        label={`Leader approval for ${d.name}`}
                        tone={(v) => (v === "yes" ? "border-brand-green/40 bg-brand-green/10 text-brand-green-text font-medium" : undefined)}
                      />
                    </td>
                    <td className="p-2">
                      <form action={setShirt}>
                        <input type="hidden" name="participant_id" value={d.id} />
                        <input type="hidden" name="value" value={String(!d.shirt_signed_out)} />
                        <button type="submit" className="text-xs underline-offset-4 hover:underline">
                          {d.shirt_signed_out ? "✓ Signed out" : "Sign out"}
                        </button>
                      </form>
                    </td>
                    <td className="p-2 pr-4">
                      <ActionForm action={savePrivateNote} submitLabel="Save" submitVariant="outline" className="flex-row items-start gap-2">
                        <input type="hidden" name="participant_id" value={d.id} />
                        <TextInput name="notes" defaultValue={d.private_notes ?? ""} placeholder="Organizers only" aria-label={`Private notes for ${d.name}`} />
                      </ActionForm>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Drivers ({drivers.length})</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <ul className="flex flex-col divide-y">
              {drivers.map((d) => (
                <li key={d.id} className="flex items-start justify-between gap-2 py-2">
                  <div>
                    <div className="font-medium">
                      {d.name} <span className="font-normal text-muted-foreground">· {d.seats} seats</span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {[d.phone, `${d.run_ids.length} run${d.run_ids.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <ConfirmButton action={deleteDriver} fields={{ id: d.id }} question="Delete driver?" />
                </li>
              ))}
            </ul>
            <details>
              <summary className="cursor-pointer text-muted-foreground">Add a driver</summary>
              <div className="mt-2">
                <ActionForm action={addDriver} submitLabel="Add driver" resetOnSuccess submitVariant="outline">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Name">
                      <TextInput name="name" required />
                    </Field>
                    <Field label="Phone">
                      <TextInput type="tel" name="phone" />
                    </Field>
                    <Field label="Seats for dancers">
                      <TextInput type="number" min={0} max={15} name="seats" required />
                    </Field>
                  </div>
                  <RunCheckboxes runs={runs} />
                </ActionForm>
              </div>
            </details>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Volunteers ({volunteers.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {volunteers.length === 0 ? (
              <p className="text-sm text-muted-foreground">No volunteers yet.</p>
            ) : (
              <ul className="flex flex-col divide-y text-sm">
                {volunteers.map((v) => (
                  <li key={v.id} className="flex items-start justify-between gap-2 py-2">
                    <div>
                      <div className="font-medium">{v.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {VOLUNTEER_KINDS[v.kind] ?? v.kind}
                        {v.detail && ` · ${v.detail}`}
                      </div>
                    </div>
                    <ConfirmButton action={deleteVolunteer} fields={{ id: v.id }} question="Delete?" />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add a dancer</CardTitle>
          <CardDescription>For anyone signing up on paper or by phone.</CardDescription>
        </CardHeader>
        <CardContent>
          <ActionForm action={addDancer} submitLabel="Add dancer" resetOnSuccess>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="First name">
                <TextInput name="first_name" required />
              </Field>
              <Field label="Last name">
                <TextInput name="last_name" required />
              </Field>
              <Field label="Level">
                <Select name="level" defaultValue="Open Champion" options={LEVELS.map((l) => ({ value: l, label: l }))} />
              </Field>
            </div>
            <div className="flex flex-wrap gap-4">
              <Checkbox name="is_minor" label="Under 18" defaultChecked />
              <Checkbox name="can_lead" label="Approved leader" />
            </div>
            <RunCheckboxes runs={runs} />
          </ActionForm>
        </CardContent>
      </Card>
    </>
  );
}

function RunCheckboxes({ runs }: { runs: { id: string; date: string; name: string }[] }) {
  if (runs.length === 0) return <p className="text-xs text-muted-foreground">Add crawl days on the Schedule page to pick runs.</p>;
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-medium">Available for</legend>
      <div className="grid gap-x-4 gap-y-1 sm:grid-cols-3">
        {runs.map((r) => (
          <label key={r.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="run_id" value={r.id} className="size-4 accent-primary" />
            {formatShortDate(r.date)} · {r.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
