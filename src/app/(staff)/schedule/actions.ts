"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/components/action-form";
import { getOrgContext } from "@/lib/app-data";
import { clean } from "@/lib/outreach";
import { createClient } from "@/lib/supabase/server";

const friendly = (m: string) =>
  /security|permission/i.test(m)
    ? "You need the schedule area to change this. Ask the director."
    : /duplicate key.*run_id_participant/i.test(m)
      ? "That dancer is already on a team in this run."
      : /duplicate key.*run_id_driver/i.test(m)
        ? "That driver is already on a team in this run."
        : /duplicate key.*event_id_date/i.test(m)
          ? "That day is already added."
          : m;

const STANDARD_RUNS = [
  { name: "Breakfast", starts_at: "07:00", ends_at: "11:00" },
  { name: "Lunch", starts_at: "11:00", ends_at: "16:00" },
  { name: "Dinner", starts_at: "16:30", ends_at: "21:00" },
];

export async function addDay(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await getOrgContext();
  if (!ctx?.current) return { error: "No crawl being planned." };
  const date = clean(form.get("date"));
  if (!date) return { error: "Pick a date." };
  const kind = form.get("kind") === "shows" ? "shows" : "crawl";
  const supabase = await createClient();
  const { data: day, error } = await supabase
    .from("days")
    .insert({ organization_id: ctx.orgId, event_id: ctx.current.id, date, kind })
    .select("id")
    .single();
  if (error) return { error: friendly(error.message) };
  if (form.get("standard_runs") === "on") {
    const runs = kind === "crawl" ? STANDARD_RUNS : [{ name: "Shows", starts_at: "10:00", ends_at: "16:00" }];
    await supabase
      .from("runs")
      .insert(runs.map((r) => ({ ...r, organization_id: ctx.orgId, event_id: ctx.current!.id, day_id: day.id })));
  }
  refresh();
  return { ok: true, message: "Day added." };
}

export async function deleteDay(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("days").delete().eq("id", id);
  refresh();
}

export async function addRun(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await getOrgContext();
  if (!ctx?.current) return { error: "No crawl being planned." };
  const dayId = clean(form.get("day_id"));
  const name = clean(form.get("name"), 50);
  const starts = clean(form.get("starts_at"));
  if (!dayId || !name || !starts) return { error: "Name and start time are required." };
  const supabase = await createClient();
  const { error } = await supabase.from("runs").insert({
    organization_id: ctx.orgId,
    event_id: ctx.current.id,
    day_id: dayId,
    name,
    starts_at: starts,
    ends_at: clean(form.get("ends_at")),
  });
  if (error) return { error: friendly(error.message) };
  refresh();
  return { ok: true, message: "Run added." };
}

export async function deleteRun(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("runs").delete().eq("id", id);
  refresh();
}

export async function setRunPublished(form: FormData) {
  const id = clean(form.get("run_id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("runs").update({ published: form.get("published") === "true" }).eq("id", id);
  refresh();
}

export async function addTeam(form: FormData) {
  const ctx = await getOrgContext();
  const runId = clean(form.get("run_id"));
  if (!ctx?.current || !runId) return;
  const supabase = await createClient();
  const { data: existing } = await supabase.from("teams").select("number, departure_time").eq("run_id", runId).order("number");
  const numbers = (existing ?? []).map((t) => t.number as number);
  let next = 1;
  while (numbers.includes(next)) next++;
  const { data: run } = await supabase.from("runs").select("starts_at").eq("id", runId).single();
  await supabase.from("teams").insert({
    organization_id: ctx.orgId,
    event_id: ctx.current.id,
    run_id: runId,
    number: next,
    departure_time: existing?.[0]?.departure_time ?? run?.starts_at ?? null,
  });
  refresh();
}

export async function saveTeam(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const id = clean(form.get("team_id"));
  if (!id) return { error: "Missing team." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("teams")
    .update({
      departure_time: clean(form.get("departure_time")),
      kit_id: clean(form.get("kit_id")),
      walking: form.get("walking") === "on",
      carries_flooring: form.get("carries_flooring") === "on",
      notes: clean(form.get("notes"), 1000),
    })
    .eq("id", id);
  if (error) return { error: friendly(error.message) };
  refresh();
  return { ok: true, message: "Saved." };
}

export async function deleteTeam(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("teams").delete().eq("id", id);
  refresh();
}

export async function addMember(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await getOrgContext();
  const teamId = clean(form.get("team_id"));
  const runId = clean(form.get("run_id"));
  const who = clean(form.get("who")); // "p:<participant>" or "d:<driver>"
  if (!ctx || !teamId || !runId || !who) return { error: "Pick someone to add." };
  const isDriver = who.startsWith("d:");
  const id = who.slice(2);
  const role = isDriver ? "driver" : form.get("role") === "leader" ? "leader" : "member";
  const supabase = await createClient();
  const { error } = await supabase.from("team_members").insert({
    organization_id: ctx.orgId,
    run_id: runId,
    team_id: teamId,
    participant_id: isDriver ? null : id,
    driver_id: isDriver ? id : null,
    role,
  });
  if (error) return { error: friendly(error.message) };
  refresh();
  return { ok: true };
}

export async function removeMember(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("team_members").delete().eq("id", id);
  refresh();
}

export async function toggleLeader(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("team_members").update({ role: form.get("role") === "leader" ? "leader" : "member" }).eq("id", id);
  refresh();
}

export async function addShow(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await getOrgContext();
  const teamId = clean(form.get("team_id"));
  const runId = clean(form.get("run_id"));
  const venueId = clean(form.get("venue_id"));
  const start = clean(form.get("scheduled_start"));
  if (!ctx?.current || !teamId || !runId) return { error: "Missing team." };
  if (!venueId || !start) return { error: "Pick a venue and a time." };
  const supabase = await createClient();
  const { error } = await supabase.from("shows").insert({
    organization_id: ctx.orgId,
    event_id: ctx.current.id,
    run_id: runId,
    team_id: teamId,
    venue_id: venueId,
    scheduled_start: start,
    notes: clean(form.get("notes"), 500),
  });
  if (error) return { error: friendly(error.message) };
  refresh();
  return { ok: true };
}

export async function removeShow(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("shows").delete().eq("id", id);
  refresh();
}
