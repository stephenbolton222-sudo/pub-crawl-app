import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getOrgContext } from "@/lib/app-data";
import { followUpState, todayIn } from "@/lib/outreach";
import { getBoard, getPartnerFollowUps } from "@/lib/outreach-data";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { href: "/signups", title: "Sign-ups", body: "Dancers, drivers and volunteers who signed up, with coverage for every run." },
  { href: "/schedule", title: "Schedule", body: "Crawl days and runs, the team builder, and printable schedule sheets." },
  { href: "/outreach", title: "Outreach", body: "Every venue's status for this year, who's on it, and the latest note." },
  { href: "/venues", title: "Venues", body: "Addresses, contacts and past takings for every pub, diner and community venue." },
  { href: "/thank-yous", title: "Thank-yous", body: "Sign photos, social posts and thank-you cards after the crawl." },
  { href: "/partners", title: "Partners", body: "Visit Lancaster, WGAL, FOX43 and other tourism and media contacts." },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 py-6">
      <Suspense fallback={<div className="h-28 animate-pulse rounded-xl bg-muted" />}>
        <Today />
      </Suspense>

      <section className="grid gap-3 sm:grid-cols-2">
        {SECTIONS.map((s) => (
          <Link key={s.href} href={s.href} className="group rounded-xl border bg-card p-4 transition-colors hover:border-primary/40">
            <div className="font-semibold text-brand-navy">
              {s.title} <span className="inline-block transition-transform group-hover:translate-x-0.5">→</span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
          </Link>
        ))}
      </section>

      <p className="text-xs text-muted-foreground">
        Share this form with pubs that want a visit: <span className="font-mono text-foreground">/venue-interest</span>
      </p>
    </main>
  );
}

async function Today() {
  const ctx = await getOrgContext();
  // Families (no organizer role) use the sign-up page instead.
  if (!ctx) redirect("/family");
  const supabase = await createClient();
  const today = todayIn(ctx.current?.timezone);
  const [{ data: profile }, board, partnerFollowUps, submissions] = await Promise.all([
    supabase.from("profiles").select("full_name, email").eq("id", ctx.userId).maybeSingle(),
    ctx.current ? getBoard(ctx.current.id, null) : Promise.resolve([]),
    getPartnerFollowUps(),
    ctx.current
      ? supabase
          .from("venue_interest_submissions")
          .select("id", { count: "exact", head: true })
          .eq("event_id", ctx.current.id)
          .eq("status", "new")
      : Promise.resolve({ count: 0 }),
  ]);

  const isDue = (d: string | null) => ["overdue", "today"].includes(followUpState(d, false, today));
  const due = board.filter((b) => isDue(b.next_follow_up)).length + partnerFollowUps.filter((p) => isDue(p.next_follow_up_at)).length;
  const mine = board.filter((b) => b.owner_profile_id === ctx.userId);
  const confirmed = board.filter((b) => b.status === "confirmed").length;
  const name = profile?.full_name?.split(" ")[0];

  const tiles = [
    { label: "Follow-ups due", value: due, href: "/outreach", alert: due > 0 },
    { label: "New form replies", value: submissions.count ?? 0, href: "/outreach/submissions", alert: (submissions.count ?? 0) > 0 },
    { label: "My venues", value: mine.length, href: "/outreach", alert: false },
    { label: "Confirmed", value: confirmed, href: "/outreach", alert: false },
  ];

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{name ? `Hi ${name}` : "Welcome back"}</h1>
        <p className="text-sm text-muted-foreground">{ctx.current ? `Planning ${ctx.current.name}.` : "No crawl being planned yet."}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <Link
            key={t.label}
            href={t.href}
            className={cn(
              "rounded-xl border bg-card p-3 transition-colors hover:border-primary/40",
              t.alert && "border-brand-orange/50 bg-brand-orange/5",
            )}
          >
            <div className="text-xs text-muted-foreground">{t.label}</div>
            <div className={cn("text-2xl font-semibold tabular-nums", t.alert && "text-brand-orange-text")}>{t.value}</div>
          </Link>
        ))}
      </div>
    </section>
  );
}
