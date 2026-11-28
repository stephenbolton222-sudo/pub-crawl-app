"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/components/action-form";
import { getOrgContext } from "@/lib/app-data";
import { clean } from "@/lib/outreach";
import { createClient } from "@/lib/supabase/server";

const KINDS = ["tourism", "media", "community", "other"];
const CHANNELS = ["call", "email", "in_person", "text", "social", "other"];

export async function savePartner(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await getOrgContext();
  if (!ctx) return { error: "Sign in as an organizer first." };
  const name = clean(form.get("name"), 200);
  if (!name) return { error: "Name is required." };
  const kind = String(form.get("kind") ?? "other");
  const fields = {
    name,
    kind: KINDS.includes(kind) ? kind : "other",
    contact_name: clean(form.get("contact_name"), 200),
    email: clean(form.get("email"), 200),
    phone: clean(form.get("phone"), 50),
    website: clean(form.get("website"), 300),
    notes: clean(form.get("notes"), 4000),
    active: form.get("active") !== null ? form.get("active") === "on" : true,
  };
  const supabase = await createClient();
  const id = clean(form.get("id"));
  if (id) {
    const { error } = await supabase.from("outreach_partners").update(fields).eq("id", id);
    if (error) return { error: error.message };
    refresh();
    return { ok: true, message: "Saved." };
  }
  const { data, error } = await supabase
    .from("outreach_partners")
    .insert({ ...fields, organization_id: ctx.orgId })
    .select("id")
    .single();
  if (error) return { error: /duplicate/i.test(error.message) ? "That partner already exists." : error.message };
  redirect(`/partners/${data.id}`);
}

export async function addPartnerComm(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const partnerId = clean(form.get("partner_id"));
  const summary = clean(form.get("summary"), 4000);
  if (!partnerId) return { error: "Missing partner." };
  if (!summary) return { error: "Add a short note about what happened." };
  const channel = String(form.get("channel") ?? "email");
  const happened = clean(form.get("happened_on"));

  const supabase = await createClient();
  const { data: partner } = await supabase.from("outreach_partners").select("organization_id").eq("id", partnerId).single();
  if (!partner) return { error: "Partner not found." };
  await supabase.from("partner_comms").update({ follow_up_done: true }).eq("partner_id", partnerId).eq("follow_up_done", false);
  const { error } = await supabase.from("partner_comms").insert({
    organization_id: partner.organization_id,
    partner_id: partnerId,
    channel: CHANNELS.includes(channel) ? channel : "other",
    direction: form.get("direction") === "inbound" ? "inbound" : "outbound",
    summary,
    happened_at: happened ? new Date(`${happened}T12:00:00`).toISOString() : new Date().toISOString(),
    next_follow_up_at: clean(form.get("next_follow_up_at")),
  });
  if (error) return { error: error.message };
  refresh();
  return { ok: true, message: "Logged." };
}

export async function deletePartner(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  const { error } = await supabase.from("outreach_partners").delete().eq("id", id);
  if (error) throw new Error(error.message);
  redirect("/partners");
}
