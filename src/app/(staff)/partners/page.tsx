import type { Metadata } from "next";
export const metadata: Metadata = { title: "Partners" };
import Link from "next/link";
import { Suspense } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { PARTNER_KINDS, PartnerForm, type Partner } from "./partner-form";

export default function PartnersPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">
      <div>
        <h1 className="text-2xl font-semibold">Partners</h1>
        <p className="text-sm text-muted-foreground">Tourism boards and media we work with to promote the crawl.</p>
      </div>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" />}>
        <Partners />
      </Suspense>
    </main>
  );
}

async function Partners() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("outreach_partners")
    .select("id, name, kind, contact_name, email, phone, website, notes, active, partner_comms(happened_at)")
    .order("name");
  const partners = (data ?? []) as unknown as (Partner & { partner_comms: { happened_at: string }[] })[];
  const kindLabel = (k: string) => PARTNER_KINDS.find((p) => p.value === k)?.label ?? k;

  return (
    <>
      <ul className="flex flex-col gap-2">
        {partners.map((p) => {
          const last = p.partner_comms.map((c) => c.happened_at).sort().at(-1);
          return (
            <li key={p.id}>
              <Link href={`/partners/${p.id}`} className="block rounded-xl border p-3 hover:bg-muted">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">
                    {p.name}
                    {!p.active && <span className="ml-2 text-xs text-muted-foreground">inactive</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">{kindLabel(p.kind)}</span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {[p.contact_name, p.email, p.phone].filter(Boolean).join(" · ") || "No contact details yet"}
                  {last && ` · last contact ${new Date(last).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      <Card>
        <CardHeader>
          <CardTitle>Add a partner</CardTitle>
        </CardHeader>
        <CardContent>
          <PartnerForm />
        </CardContent>
      </Card>
    </>
  );
}
