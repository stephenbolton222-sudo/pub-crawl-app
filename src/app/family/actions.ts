"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/components/action-form";
import { clean } from "@/lib/outreach";
import { createClient } from "@/lib/supabase/server";

const SPECIALS = ["fiddle", "set_dance"];
const VOLUNTEER_KINDS = ["support_person", "food", "first_aid", "setup"];

/** The crawl families sign up for: the earliest one that isn't closed. */
async function openEvent() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub as string | undefined;
  const { data: event } = await supabase
    .from("events")
    .select("id, organization_id, event_settings(signups_open, agreement_version)")
    .neq("status", "closed")
    .order("starts_on", { ascending: true, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  const settings = (Array.isArray(event?.event_settings) ? event?.event_settings[0] : event?.event_settings) as
    | { signups_open: boolean; agreement_version: string }
    | undefined;
  return { supabase, userId, event, settings };
}

async function ensureHousehold(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, orgId: string) {
  await supabase.from("households").upsert({ profile_id: userId, organization_id: orgId }, { onConflict: "profile_id", ignoreDuplicates: true });
}

export async function saveHousehold(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const { supabase, userId, event } = await openEvent();
  if (!userId || !event) return { error: "Sign-ups aren't available right now." };
  const name = clean(form.get("full_name"), 200);
  if (!name) return { error: "Please enter your name." };
  await supabase.from("profiles").update({ full_name: name, phone: clean(form.get("phone"), 50) }).eq("id", userId);
  const { error } = await supabase.from("households").upsert({
    profile_id: userId,
    organization_id: event.organization_id,
    phone: clean(form.get("phone"), 50),
    emergency_name: clean(form.get("emergency_name"), 200),
    emergency_phone: clean(form.get("emergency_phone"), 50),
  });
  if (error) return { error: error.message };
  refresh();
  return { ok: true, message: "Saved." };
}

export async function saveDancer(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const { supabase, userId, event } = await openEvent();
  if (!userId || !event) return { error: "Sign-ups aren't available right now." };
  const first = clean(form.get("first_name"), 100);
  const last = clean(form.get("last_name"), 100);
  if (!first || !last) return { error: "First and last name are required." };
  await ensureHousehold(supabase, userId, event.organization_id);

  const fields = {
    first_name: first,
    last_name: last,
    is_minor: form.get("is_minor") === "on",
    level: clean(form.get("level"), 50),
    gender: clean(form.get("gender"), 50),
    special_pieces: form.getAll("special_pieces").map(String).filter((s) => SPECIALS.includes(s)),
    shirt_size: clean(form.get("shirt_size"), 20),
  };
  const id = clean(form.get("id"));
  const { error } = id
    ? await supabase.from("participants").update(fields).eq("id", id)
    : await supabase
        .from("participants")
        .insert({ ...fields, organization_id: event.organization_id, household_profile_id: userId });
  if (error) return { error: error.message };
  refresh();
  return { ok: true, message: id ? "Saved." : `${first} added. Now pick their runs below.` };
}

export async function deleteDancer(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("participants").delete().eq("id", id);
  refresh();
}

/** Save a dancer's runs and agreement for this crawl. */
export async function signUpDancer(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const { supabase, userId, event, settings } = await openEvent();
  if (!userId || !event) return { error: "Sign-ups aren't available right now." };
  if (!settings?.signups_open) return { error: "Sign-ups are closed." };
  const participantId = clean(form.get("participant_id"));
  if (!participantId) return { error: "Missing dancer." };
  const runIds = form.getAll("run_id").map(String);
  if (runIds.length === 0) return { error: "Pick at least one run." };
  const agreed = form.get("agree") === "on";
  const typedName = clean(form.get("agreement_name"), 200);
  if (!agreed || !typedName) return { error: "Please tick the agreement and type your name." };

  const { error } = await supabase.from("event_participants").upsert(
    {
      organization_id: event.organization_id,
      event_id: event.id,
      participant_id: participantId,
      agreement_version: settings.agreement_version,
      agreement_accepted_name: typedName,
      agreement_accepted_by: userId,
      agreement_accepted_at: new Date().toISOString(),
    },
    { onConflict: "event_id,participant_id" },
  );
  if (error) return { error: error.message };

  await supabase.from("availability").delete().eq("event_id", event.id).eq("participant_id", participantId);
  const { error: availError } = await supabase
    .from("availability")
    .insert(runIds.map((run_id) => ({ organization_id: event.organization_id, event_id: event.id, participant_id: participantId, run_id })));
  if (availError) return { error: availError.message };
  refresh();
  return { ok: true, message: "Signed up! You can change runs any time before the schedule is set." };
}

export async function withdrawDancer(form: FormData) {
  const { supabase, event } = await openEvent();
  const id = clean(form.get("participant_id"));
  if (!event || !id) return;
  await supabase.from("availability").delete().eq("event_id", event.id).eq("participant_id", id);
  await supabase.from("event_participants").delete().eq("event_id", event.id).eq("participant_id", id);
  refresh();
}

export async function saveDriving(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const { supabase, userId, event } = await openEvent();
  if (!userId || !event) return { error: "Sign-ups aren't available right now." };
  const seats = parseInt(String(form.get("seats") ?? ""), 10);
  if (!Number.isFinite(seats) || seats < 1 || seats > 15) return { error: "How many dancers can you take (not counting you)?" };
  const runIds = form.getAll("run_id").map(String);
  if (runIds.length === 0) return { error: "Pick the runs you can drive." };
  const { data: profile } = await supabase.from("profiles").select("full_name, email, phone").eq("id", userId).single();
  const fields = {
    organization_id: event.organization_id,
    event_id: event.id,
    profile_id: userId,
    name: profile?.full_name || profile?.email || "Driver",
    phone: clean(form.get("phone"), 50) ?? profile?.phone ?? null,
    seats,
    run_ids: runIds,
    notes: clean(form.get("notes"), 500),
  };
  const { data: existing } = await supabase.from("drivers").select("id").eq("event_id", event.id).eq("profile_id", userId).maybeSingle();
  const { error } = existing
    ? await supabase.from("drivers").update(fields).eq("id", existing.id)
    : await supabase.from("drivers").insert(fields);
  if (error) return { error: error.message };
  refresh();
  return { ok: true, message: "Thanks for driving!" };
}

export async function stopDriving(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("drivers").delete().eq("id", id);
  refresh();
}

export async function saveVolunteering(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const { supabase, userId, event } = await openEvent();
  if (!userId || !event) return { error: "Sign-ups aren't available right now." };
  const kinds = form.getAll("kind").map(String).filter((k) => VOLUNTEER_KINDS.includes(k));
  const { data: profile } = await supabase.from("profiles").select("full_name, email").eq("id", userId).single();
  await supabase.from("volunteer_signups").delete().eq("event_id", event.id).eq("profile_id", userId);
  if (kinds.length) {
    const { error } = await supabase.from("volunteer_signups").insert(
      kinds.map((kind) => ({
        organization_id: event.organization_id,
        event_id: event.id,
        profile_id: userId,
        name: profile?.full_name || profile?.email || "Volunteer",
        kind,
        detail: clean(form.get(`detail_${kind}`), 300),
      })),
    );
    if (error) return { error: error.message };
  }
  refresh();
  return { ok: true, message: kinds.length ? "Thank you!" : "Saved." };
}
