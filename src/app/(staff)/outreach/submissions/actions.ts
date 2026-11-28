"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/components/action-form";
import { getOrgContext } from "@/lib/app-data";
import { clean, describeWindows, mergeWindows, parseWindows } from "@/lib/outreach";
import { createClient } from "@/lib/supabase/server";

/**
 * Accept a form reply: attach it to an existing venue (or create one), mark the
 * venue Interested for this crawl, merge their preferred times, save the contact
 * and log the submission in the venue's comms.
 */
export async function linkSubmission(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await getOrgContext();
  if (!ctx) return { error: "Sign in as an organizer first." };
  const id = clean(form.get("submission_id"));
  const target = clean(form.get("venue_id"));
  if (!id || !target) return { error: "Pick a venue (or “New venue”)." };

  const supabase = await createClient();
  const { data: sub, error: subError } = await supabase
    .from("venue_interest_submissions")
    .select("*")
    .eq("id", id)
    .single();
  if (subError || !sub) return { error: "Submission not found." };

  let venueId = target;
  if (target === "new") {
    const { data: created, error } = await supabase
      .from("venues")
      .insert({ organization_id: sub.organization_id, name: sub.venue_name, address: sub.address, kind: "pub" })
      .select("id")
      .single();
    if (error) {
      return {
        error: /duplicate/i.test(error.message)
          ? "A venue with that name already exists. Pick it from the list instead."
          : error.message,
      };
    }
    venueId = created.id;
  } else if (sub.address) {
    await supabase.from("venues").update({ address: sub.address }).eq("id", venueId).is("address", null);
  }

  // Booking for this crawl: create or update to Interested (never downgrade a confirmed one).
  const windows = parseWindows(sub.preferred_windows);
  const { data: existing } = await supabase
    .from("venue_bookings")
    .select("id, status, preferred_windows")
    .eq("event_id", sub.event_id)
    .eq("venue_id", venueId)
    .maybeSingle();
  let bookingId = existing?.id as string | undefined;
  if (existing) {
    await supabase
      .from("venue_bookings")
      .update({
        status: existing.status === "confirmed" ? "confirmed" : "interested",
        preferred_windows: mergeWindows(parseWindows(existing.preferred_windows), windows),
      })
      .eq("id", existing.id);
  } else {
    const { data: created, error } = await supabase
      .from("venue_bookings")
      .insert({
        organization_id: sub.organization_id,
        event_id: sub.event_id,
        venue_id: venueId,
        status: "interested",
        preferred_windows: windows,
      })
      .select("id")
      .single();
    if (error) return { error: error.message };
    bookingId = created.id;
  }

  if (sub.contact_name || sub.contact_email || sub.contact_phone) {
    await supabase.from("venue_contacts").insert({
      organization_id: sub.organization_id,
      venue_id: venueId,
      name: sub.contact_name,
      email: sub.contact_email,
      phone: sub.contact_phone,
      notes: "From the venue interest form",
    });
  }

  await supabase.from("venue_comms").insert({
    organization_id: sub.organization_id,
    booking_id: bookingId,
    channel: "other",
    direction: "inbound",
    summary: [`Filled in the interest form. Times: ${describeWindows(windows)}.`, sub.notes].filter(Boolean).join("\n"),
    happened_at: sub.submitted_at,
  });

  const { error } = await supabase
    .from("venue_interest_submissions")
    .update({
      status: "linked",
      venue_id: venueId,
      booking_id: bookingId,
      reviewed_by: ctx.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) return { error: error.message };
  refresh();
  return { ok: true, message: "Added to the venue." };
}

export async function dismissSubmission(form: FormData) {
  const ctx = await getOrgContext();
  const id = clean(form.get("submission_id"));
  if (!ctx || !id) return;
  const supabase = await createClient();
  await supabase
    .from("venue_interest_submissions")
    .update({ status: "dismissed", reviewed_by: ctx.userId, reviewed_at: new Date().toISOString() })
    .eq("id", id);
  refresh();
}

export async function deleteSubmission(form: FormData) {
  const id = clean(form.get("submission_id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("venue_interest_submissions").delete().eq("id", id);
  refresh();
}
