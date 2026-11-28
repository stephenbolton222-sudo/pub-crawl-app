"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/components/action-form";
import { getOrgContext } from "@/lib/app-data";
import { clean } from "@/lib/outreach";
import { createClient } from "@/lib/supabase/server";

const friendly = (m: string) => (/security|permission/i.test(m) ? "You need the sign-ups area to change this." : m);

export async function setCanLead(form: FormData) {
  const id = clean(form.get("participant_id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("participants").update({ can_lead: form.get("can_lead") === "yes" }).eq("id", id);
  refresh();
}

export async function setShirt(form: FormData) {
  const ctx = await getOrgContext();
  const id = clean(form.get("participant_id"));
  if (!ctx?.current || !id) return;
  const supabase = await createClient();
  await supabase
    .from("event_participants")
    .update({ shirt_signed_out: form.get("value") === "true" })
    .eq("event_id", ctx.current.id)
    .eq("participant_id", id);
  refresh();
}

export async function savePrivateNote(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await getOrgContext();
  const id = clean(form.get("participant_id"));
  if (!ctx || !id) return { error: "Missing dancer." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("participant_private_notes")
    .upsert({ participant_id: id, organization_id: ctx.orgId, notes: clean(form.get("notes"), 2000) });
  if (error) return { error: friendly(error.message) };
  refresh();
  return { ok: true, message: "Saved." };
}

/** Organizer adds a dancer who didn't sign up online, available for the chosen runs. */
export async function addDancer(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await getOrgContext();
  if (!ctx?.current) return { error: "No crawl being planned." };
  const first = clean(form.get("first_name"), 100);
  const last = clean(form.get("last_name"), 100);
  if (!first || !last) return { error: "First and last name are required." };
  const supabase = await createClient();
  const { data: p, error } = await supabase
    .from("participants")
    .insert({
      organization_id: ctx.orgId,
      first_name: first,
      last_name: last,
      is_minor: form.get("is_minor") === "on",
      level: clean(form.get("level"), 50),
      can_lead: form.get("can_lead") === "on",
    })
    .select("id")
    .single();
  if (error) return { error: friendly(error.message) };
  await supabase.from("event_participants").insert({ organization_id: ctx.orgId, event_id: ctx.current.id, participant_id: p.id });
  const runIds = form.getAll("run_id").map(String);
  if (runIds.length) {
    await supabase
      .from("availability")
      .insert(runIds.map((run_id) => ({ organization_id: ctx.orgId, event_id: ctx.current!.id, participant_id: p.id, run_id })));
  }
  refresh();
  return { ok: true, message: `${first} added.` };
}

/** Remove a dancer from this crawl (their availability goes too; the dancer record stays for next year). */
export async function removeSignup(form: FormData) {
  const ctx = await getOrgContext();
  const id = clean(form.get("participant_id"));
  if (!ctx?.current || !id) return;
  const supabase = await createClient();
  await supabase.from("availability").delete().eq("event_id", ctx.current.id).eq("participant_id", id);
  await supabase.from("event_participants").delete().eq("event_id", ctx.current.id).eq("participant_id", id);
  refresh();
}

export async function addDriver(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await getOrgContext();
  if (!ctx?.current) return { error: "No crawl being planned." };
  const name = clean(form.get("name"), 100);
  const seats = parseInt(String(form.get("seats") ?? ""), 10);
  if (!name) return { error: "Name is required." };
  if (!Number.isFinite(seats) || seats < 0) return { error: "How many dancers can they take?" };
  const supabase = await createClient();
  const { error } = await supabase.from("drivers").insert({
    organization_id: ctx.orgId,
    event_id: ctx.current.id,
    name,
    phone: clean(form.get("phone"), 50),
    seats,
    run_ids: form.getAll("run_id").map(String),
  });
  if (error) return { error: friendly(error.message) };
  refresh();
  return { ok: true, message: "Driver added." };
}

export async function deleteDriver(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("drivers").delete().eq("id", id);
  refresh();
}

export async function deleteVolunteer(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("volunteer_signups").delete().eq("id", id);
  refresh();
}
