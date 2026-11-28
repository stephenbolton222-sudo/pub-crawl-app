import type { Metadata } from "next";
export const metadata: Metadata = { title: "Interest form replies" };
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, Select } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getOrgContext } from "@/lib/app-data";
import { describeWindows, matchVenue, parseWindows } from "@/lib/outreach";
import { createClient } from "@/lib/supabase/server";
import { formatDay } from "../../venues/[id]/sections";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteSubmission, dismissSubmission, linkSubmission } from "./actions";

export default function SubmissionsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">
      <Link href="/outreach" className="text-sm text-muted-foreground hover:underline">
        ← Outreach
      </Link>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <Submissions />
      </Suspense>
    </main>
  );
}

type Submission = {
  id: string;
  venue_name: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  address: string | null;
  preferred_windows: unknown;
  notes: string | null;
  status: "new" | "linked" | "dismissed";
  venue_id: string | null;
  submitted_at: string;
};

async function Submissions() {
  const ctx = await getOrgContext();
  if (!ctx?.current) return <p className="text-sm text-muted-foreground">No upcoming crawl.</p>;
  const supabase = await createClient();
  const [{ data: subs }, { data: venues }] = await Promise.all([
    supabase
      .from("venue_interest_submissions")
      .select("id, venue_name, contact_name, contact_email, contact_phone, address, preferred_windows, notes, status, venue_id, submitted_at")
      .eq("event_id", ctx.current.id)
      .order("submitted_at", { ascending: false }),
    supabase.from("venues").select("id, name").eq("active", true).order("name"),
  ]);
  const list = (subs ?? []) as Submission[];
  const venueList = (venues ?? []) as { id: string; name: string }[];
  const fresh = list.filter((s) => s.status === "new");
  const done = list.filter((s) => s.status !== "new");

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold">Interest form replies</h1>
        <p className="text-sm text-muted-foreground">
          Venues fill in the public form at <span className="font-mono">/venue-interest</span>. Attach each reply to a
          venue: it becomes <em>Interested</em> for {ctx.current.name}, and their contact and preferred times are saved.
        </p>
      </div>

      {fresh.length === 0 && <p className="text-sm text-muted-foreground">No new replies.</p>}
      {fresh.map((s) => {
        const guess = matchVenue(s.venue_name, venueList);
        return (
          <Card key={s.id}>
            <CardHeader>
              <CardTitle>
                {s.venue_name}{" "}
                <span className="text-sm font-normal text-muted-foreground">· {formatDay(s.submitted_at)}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt className="text-muted-foreground">Contact</dt>
                <dd className="break-words">{[s.contact_name, s.contact_email, s.contact_phone].filter(Boolean).join(" · ") || "—"}</dd>
                <dt className="text-muted-foreground">Address</dt>
                <dd>{s.address || "—"}</dd>
                <dt className="text-muted-foreground">Times</dt>
                <dd>{describeWindows(parseWindows(s.preferred_windows))}</dd>
                {s.notes && (
                  <>
                    <dt className="text-muted-foreground">Notes</dt>
                    <dd className="whitespace-pre-wrap">{s.notes}</dd>
                  </>
                )}
              </dl>
              <ActionForm action={linkSubmission} submitLabel="Attach">
                <input type="hidden" name="submission_id" value={s.id} />
                <Select
                  name="venue_id"
                  aria-label="Venue"
                  defaultValue={guess?.id ?? "new"}
                  options={[
                    { value: "new", label: `➕ New venue: “${s.venue_name}”` },
                    ...venueList.map((v) => ({ value: v.id, label: v.name })),
                  ]}
                />
                {guess && <p className="text-xs text-muted-foreground">Looks like {guess.name}. Change it if that&apos;s wrong.</p>}
              </ActionForm>
              <form action={dismissSubmission}>
                <input type="hidden" name="submission_id" value={s.id} />
                <Button type="submit" variant="ghost" size="sm">
                  Dismiss (spam or duplicate)
                </Button>
              </form>
            </CardContent>
          </Card>
        );
      })}

      {done.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Handled</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y text-sm">
              {done.map((s) => (
                <li key={s.id} className="flex justify-between gap-2 py-2">
                  <span>
                    {s.venue_id ? (
                      <Link href={`/venues/${s.venue_id}`} className="underline-offset-4 hover:underline">
                        {s.venue_name}
                      </Link>
                    ) : (
                      s.venue_name
                    )}
                    <span className="ml-2 text-muted-foreground">{formatDay(s.submitted_at)}</span>
                  </span>
                  <span className="flex items-center gap-2 text-muted-foreground">
                    {s.status === "linked" ? "Attached" : "Dismissed"}
                    <ConfirmButton action={deleteSubmission} fields={{ submission_id: s.id }} label="Delete" question="Delete reply?" />
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
