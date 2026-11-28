import type { Metadata } from "next";
export const metadata: Metadata = { title: "Outreach" };
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getOrgContext } from "@/lib/app-data";
import { followUpState, todayIn } from "@/lib/outreach";
import { getBoard, getPartnerFollowUps } from "@/lib/outreach-data";
import { createClient } from "@/lib/supabase/server";
import { completeFollowUp } from "../venues/actions";
import { formatDay } from "../venues/[id]/sections";
import { Board } from "./board";

export default function OutreachPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <Outreach />
      </Suspense>
    </main>
  );
}

async function Outreach() {
  const ctx = await getOrgContext();
  if (!ctx?.current) {
    return <p className="text-sm text-muted-foreground">No upcoming crawl to plan. Ask the director to create one.</p>;
  }
  const today = todayIn(ctx.current.timezone);
  const supabase = await createClient();
  const [board, partnerFollowUps, submissions] = await Promise.all([
    getBoard(ctx.current.id, ctx.lastClosed?.id ?? null),
    getPartnerFollowUps(),
    supabase
      .from("venue_interest_submissions")
      .select("id", { count: "exact", head: true })
      .eq("event_id", ctx.current.id)
      .eq("status", "new"),
  ]);

  const due = [
    ...board
      .filter((b) => b.next_follow_up && ["overdue", "today"].includes(followUpState(b.next_follow_up, false, today)))
      .map((b) => ({
        id: b.open_follow_up_id!,
        table: "venue_comms" as const,
        href: `/venues/${b.venue_id}`,
        name: b.venue_name,
        date: b.next_follow_up!,
        owner: ctx.staff.find((s) => s.id === b.owner_profile_id)?.name ?? null,
      })),
    ...partnerFollowUps
      .filter((p) => ["overdue", "today"].includes(followUpState(p.next_follow_up_at, false, today)))
      .map((p) => ({
        id: p.id,
        table: "partner_comms" as const,
        href: `/partners/${p.partner_id}`,
        name: `${p.partner_name} (partner)`,
        date: p.next_follow_up_at,
        owner: null,
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const newSubmissions = submissions.count ?? 0;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Outreach · {ctx.current.name}</h1>
          <p className="text-sm text-muted-foreground">
            Who we&apos;ve contacted, who said yes, and who needs a follow-up. Log calls and emails on each venue&apos;s page.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href="/outreach/submissions" className="rounded-lg border px-3 py-1.5 hover:bg-muted">
            Interest form replies
            {newSubmissions > 0 && (
              <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{newSubmissions} new</span>
            )}
          </Link>
          <Link href="/venues/new" className="rounded-lg border px-3 py-1.5 hover:bg-muted">
            + Add venue
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Follow-ups due</CardTitle>
        </CardHeader>
        <CardContent>
          {due.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing due today. 🎉</p>
          ) : (
            <ul className="flex flex-col divide-y text-sm">
              {due.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <Link href={d.href} className="font-medium underline-offset-4 hover:underline">
                      {d.name}
                    </Link>
                    <span className={d.date < today ? "ml-2 text-destructive" : "ml-2 text-muted-foreground"}>
                      {d.date < today ? `overdue since ${formatDay(d.date)}` : "today"}
                    </span>
                    {d.owner && <span className="ml-2 text-muted-foreground">· {d.owner}</span>}
                  </span>
                  <form action={completeFollowUp}>
                    <input type="hidden" name="id" value={d.id} />
                    <input type="hidden" name="table" value={d.table} />
                    <Button type="submit" size="xs" variant="outline">
                      Done
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Board items={board} staff={ctx.staff} userId={ctx.userId} today={today} />
    </>
  );
}
