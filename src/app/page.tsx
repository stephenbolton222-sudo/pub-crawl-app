import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

const ROLE_LABELS: Record<string, string> = {
  director: "Director",
  organizer: "Organizer",
  treasurer: "Treasurer",
  leader: "Leader",
  driver: "Driver",
  dancer: "Dancer",
};

const SECTIONS = [
  {
    href: "/outreach",
    title: "Outreach",
    body: "Follow-ups due, and every venue's 2027 status from prospect to confirmed. Interest form replies land here too.",
  },
  {
    href: "/venues",
    title: "Venues",
    body: "Every pub, diner and community venue with addresses, 2025 and 2026 takings, best run times and socials.",
  },
  { href: "/partners", title: "Partners", body: "Visit Lancaster, WGAL, FOX43 and other tourism and media contacts." },
  { href: "/thank-yous", title: "Thank-yous", body: "Sign photos, social posts and thank-you cards for last year's venues." },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4">
      <AppHeader />

      {/* Reads the session cookie, so it streams in at request time. */}
      <Suspense fallback={<Card className="h-32 animate-pulse" />}>
        <YourRoles />
      </Suspense>

      <div className="grid gap-3 sm:grid-cols-2">
        {SECTIONS.map((s) => (
          <Link key={s.href} href={s.href} className="block rounded-xl border p-4 hover:bg-muted">
            <div className="font-semibold">{s.title} →</div>
            <p className="text-sm text-muted-foreground">{s.body}</p>
          </Link>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Public venue form to share with pubs: <span className="font-mono">/venue-interest</span>
      </p>
    </main>
  );
}

async function YourRoles() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/login");

  const userId = claims.claims.sub;
  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase.from("profiles").select("full_name, email").eq("id", userId).maybeSingle(),
    supabase.from("event_roles").select("role, areas, events(name)").eq("profile_id", userId),
  ]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Signed in as {profile?.full_name || profile?.email || "you"}</CardTitle>
        <CardDescription>Your roles for each crawl.</CardDescription>
      </CardHeader>
      <CardContent>
        {roles && roles.length > 0 ? (
          <ul className="flex flex-col gap-2 text-sm">
            {roles.map((r, i) => {
              const event = r.events as unknown as { name: string } | null;
              return (
                <li key={i}>
                  <span className="font-medium">{ROLE_LABELS[r.role] ?? r.role}</span>
                  {event ? ` · ${event.name}` : ""}
                  {r.areas?.length ? ` · ${r.areas.join(", ")}` : ""}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            You don&apos;t have a role yet. Ask the director to add you.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
