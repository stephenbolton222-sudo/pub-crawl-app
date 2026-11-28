import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, Field, Select, TextArea, TextInput } from "@/components/action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getOrgContext } from "@/lib/app-data";
import { todayIn } from "@/lib/outreach";
import { COMM_SELECT_WITH_AUTHOR, toComm, type CommRow } from "@/lib/outreach-data";
import { createClient } from "@/lib/supabase/server";
import { CHANNEL_LABELS, CommList } from "../../venues/[id]/sections";
import { ConfirmButton } from "@/components/confirm-button";
import { addPartnerComm, deletePartner } from "../actions";
import { PartnerForm, type Partner } from "../partner-form";

export default function PartnerPage({ params }: PageProps<"/partners/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">
      <Link href="/partners" className="text-sm text-muted-foreground hover:underline">
        ← Partners
      </Link>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <PartnerDetail params={params} />
      </Suspense>
    </main>
  );
}

async function PartnerDetail({ params }: Pick<PageProps<"/partners/[id]">, "params">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: partner }, { data: comms }, ctx] = await Promise.all([
    supabase.from("outreach_partners").select("id, name, kind, contact_name, email, phone, website, notes, active").eq("id", id).maybeSingle(),
    supabase.from("partner_comms").select(COMM_SELECT_WITH_AUTHOR).eq("partner_id", id).order("happened_at", { ascending: false }),
    getOrgContext(),
  ]);
  if (!partner) notFound();
  const p = partner as Partner;
  const today = todayIn(ctx?.current?.timezone);

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold">{p.name}</h1>
        {p.website && (
          <a
            className="text-sm underline-offset-4 hover:underline"
            href={p.website.startsWith("http") ? p.website : `https://${p.website}`}
            target="_blank"
            rel="noreferrer"
          >
            {p.website}
          </a>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Contact log</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ActionForm action={addPartnerComm} submitLabel="Log it" resetOnSuccess>
            <input type="hidden" name="partner_id" value={p.id} />
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="How">
                <Select
                  name="channel"
                  defaultValue="email"
                  options={Object.entries(CHANNEL_LABELS).map(([value, label]) => ({ value, label }))}
                />
              </Field>
              <Field label="Who reached out">
                <Select
                  name="direction"
                  defaultValue="outbound"
                  options={[
                    { value: "outbound", label: "We did" },
                    { value: "inbound", label: "They did" },
                  ]}
                />
              </Field>
              <Field label="When">
                <TextInput type="date" name="happened_on" defaultValue={today} max={today} />
              </Field>
            </div>
            <Field label="What happened">
              <TextArea name="summary" required rows={2} />
            </Field>
            <Field label="Follow up on">
              <TextInput type="date" name="next_follow_up_at" min={today} />
            </Field>
          </ActionForm>
          <CommList comms={((comms ?? []) as unknown as CommRow[]).map(toComm)} today={today} table="partner_comms" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent>
          <PartnerForm partner={p} />
        </CardContent>
      </Card>
      <div className="flex justify-end">
        <ConfirmButton
          action={deletePartner}
          fields={{ id: p.id }}
          label="Delete partner"
          question="Delete this partner and its notes?"
          size="sm"
        />
      </div>
    </>
  );
}
