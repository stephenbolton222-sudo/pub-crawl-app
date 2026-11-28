"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/components/action-form";
import { getOrgContext } from "@/lib/app-data";
import { clean } from "@/lib/outreach";
import { createClient } from "@/lib/supabase/server";

const lines = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

/** "Victory (2:04)" / "Optional: Dance of Love (2:39) - note" → set list item. */
function parseSetListLine(line: string) {
  const optional = /^optional:\s*/i.test(line);
  let rest = line.replace(/^optional:\s*/i, "");
  let note: string | undefined;
  const dash = rest.split(/\s+[-–]\s+/);
  if (dash.length > 1) {
    rest = dash[0];
    note = dash.slice(1).join(" - ");
  }
  const m = rest.match(/^(.*?)\s*\((\d{1,2}:\d{2})\)\s*$/);
  return {
    title: (m ? m[1] : rest).trim(),
    ...(m ? { length: m[2] } : {}),
    ...(optional ? { optional: true } : {}),
    ...(note ? { note } : {}),
  };
}

export async function saveSettings(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await getOrgContext();
  if (!ctx?.current) return { error: "No crawl being planned." };
  const num = (k: string, fallback: number) => {
    const n = parseInt(String(form.get(k) ?? ""), 10);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };
  const supabase = await createClient();
  const { error } = await supabase
    .from("event_settings")
    .update({
      signups_open: form.get("signups_open") === "on",
      arrival_buffer_minutes: num("arrival_buffer_minutes", 15),
      default_show_minutes: num("default_show_minutes", 15),
      travel_buffer_minutes: num("travel_buffer_minutes", 10),
      set_list: lines(form.get("set_list")).map(parseSetListLine),
      announcement_template: clean(form.get("announcement_template"), 4000),
      agreement_text: clean(form.get("agreement_text"), 8000) ?? "",
      agreement_version: clean(form.get("agreement_version"), 50) ?? "1",
      checklists: {
        leader: lines(form.get("checklist_leader")),
        driver: lines(form.get("checklist_driver")),
        walking: lines(form.get("checklist_walking")),
      },
    })
    .eq("event_id", ctx.current.id);
  if (error) return { error: /security|permission/i.test(error.message) ? "Only the director and organizers can change settings." : error.message };
  refresh();
  return { ok: true, message: "Saved." };
}

export async function saveEventDetails(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await getOrgContext();
  if (!ctx?.current) return { error: "No crawl being planned." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("events")
    .update({
      name: clean(form.get("name"), 200) ?? ctx.current.name,
      starts_on: clean(form.get("starts_on")),
      ends_on: clean(form.get("ends_on")),
    })
    .eq("id", ctx.current.id);
  if (error) return { error: /security|permission/i.test(error.message) ? "Only the director can change the crawl dates." : error.message };
  refresh();
  return { ok: true, message: "Saved." };
}

export async function addKit(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await getOrgContext();
  if (!ctx) return { error: "Sign in as an organizer first." };
  const name = clean(form.get("name"), 100);
  if (!name) return { error: "Give the kit a name, e.g. “Green kit”." };
  const supabase = await createClient();
  const { error } = await supabase.from("kits").insert({ organization_id: ctx.orgId, name, items: clean(form.get("items"), 2000) });
  if (error) return { error: /duplicate/i.test(error.message) ? "There's already a kit with that name." : error.message };
  refresh();
  return { ok: true, message: "Kit added." };
}

export async function deleteKit(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("kits").delete().eq("id", id);
  refresh();
}
