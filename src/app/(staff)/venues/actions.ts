"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/components/action-form";
import { getOrgContext } from "@/lib/app-data";
import { BOOKING_STATUSES, clean, windowsFromForm } from "@/lib/outreach";
import { createClient } from "@/lib/supabase/server";

const KINDS = ["pub", "restaurant", "diner", "brewery", "retirement", "school", "media", "other"];
const CHANNELS = ["call", "email", "in_person", "text", "social", "other"];

const fail = (error: string): ActionResult => ({ error });
const friendly = (message: string) =>
  /row-level security|permission/i.test(message)
    ? "You don't have permission to change this. Ask the director for the venues area."
    : /duplicate key/i.test(message)
      ? "A venue with that name already exists."
      : message;

/** Create or update a venue. On create, go to its page. */
export async function saveVenue(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await getOrgContext();
  if (!ctx) return fail("Sign in as an organizer first.");
  const name = clean(form.get("name"), 200);
  if (!name) return fail("Name is required.");
  const kind = String(form.get("kind") ?? "other");

  const fields = {
    name,
    address: clean(form.get("address"), 300),
    area: clean(form.get("area"), 100),
    kind: KINDS.includes(kind) ? kind : "other",
    needs_flooring: form.get("needs_flooring") === "on",
    facebook: clean(form.get("facebook"), 200)?.replace(/^@/, "") ?? null,
    instagram: clean(form.get("instagram"), 200)?.replace(/^@/, "") ?? null,
    notes: clean(form.get("notes"), 4000),
    active: form.get("active") !== null ? form.get("active") === "on" : true,
  };

  const supabase = await createClient();
  const id = clean(form.get("id"));
  if (id) {
    const { error } = await supabase.from("venues").update(fields).eq("id", id);
    if (error) return fail(friendly(error.message));
    redirect(`/venues/${id}`);
  }

  const { data, error } = await supabase
    .from("venues")
    .insert({ ...fields, organization_id: ctx.orgId })
    .select("id")
    .single();
  if (error) return fail(friendly(error.message));

  // New venues start as a prospect for the crawl being planned.
  if (ctx.current) {
    await supabase
      .from("venue_bookings")
      .insert({ organization_id: ctx.orgId, event_id: ctx.current.id, venue_id: data.id, status: "prospect" });
  }
  redirect(`/venues/${data.id}`);
}

export async function addContact(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const venueId = clean(form.get("venue_id"));
  const name = clean(form.get("name"), 200);
  const email = clean(form.get("email"), 200);
  const phone = clean(form.get("phone"), 50);
  if (!venueId) return fail("Missing venue.");
  if (!name && !email && !phone) return fail("Enter a name, email or phone.");

  const supabase = await createClient();
  const { data: venue } = await supabase.from("venues").select("organization_id").eq("id", venueId).single();
  if (!venue) return fail("Venue not found.");
  const { error } = await supabase.from("venue_contacts").insert({
    organization_id: venue.organization_id,
    venue_id: venueId,
    name,
    role: clean(form.get("role"), 100),
    email,
    phone,
    notes: clean(form.get("notes"), 1000),
  });
  if (error) return fail(friendly(error.message));
  refresh();
  return { ok: true, message: "Contact added." };
}

export async function deleteContact(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("venue_contacts").delete().eq("id", id);
  refresh();
}

/** Update a venue's booking for a crawl: status, owner, limits, preferred times. */
export async function saveBooking(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const id = clean(form.get("booking_id"));
  if (!id) return fail("Missing booking.");
  const status = String(form.get("status") ?? "prospect");
  if (!BOOKING_STATUSES.includes(status as (typeof BOOKING_STATUSES)[number])) return fail("Unknown status.");

  const maxVisits = clean(form.get("max_visits"));
  const payment = clean(form.get("agreed_payment"));
  const paymentCents = payment ? Math.round(parseFloat(payment.replace(/[$,]/g, "")) * 100) : null;
  if (payment && (!Number.isFinite(paymentCents) || paymentCents! < 0)) return fail("Payment must be a dollar amount.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("venue_bookings")
    .update({
      status,
      owner_profile_id: clean(form.get("owner_profile_id")),
      max_visits: maxVisits ? Math.max(0, parseInt(maxVisits, 10) || 0) : null,
      private_show: form.get("private_show") === "on",
      agreed_payment_cents: paymentCents,
      preferred_windows: windowsFromForm(form),
      notes: clean(form.get("notes"), 4000),
    })
    .eq("id", id);
  if (error) return fail(friendly(error.message));
  refresh();
  return { ok: true, message: "Saved." };
}

/** Start tracking a venue for a crawl it has no booking for yet. */
export async function createBooking(form: FormData) {
  const venueId = clean(form.get("venue_id"));
  const eventId = clean(form.get("event_id"));
  if (!venueId || !eventId) return;
  const supabase = await createClient();
  const { data: venue } = await supabase.from("venues").select("organization_id").eq("id", venueId).single();
  if (!venue) return;
  await supabase
    .from("venue_bookings")
    .insert({ organization_id: venue.organization_id, event_id: eventId, venue_id: venueId, status: "prospect" });
  refresh();
}

/** Log a call/email/visit. An outbound contact moves a prospect to "contacted". */
export async function addVenueComm(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const bookingId = clean(form.get("booking_id"));
  const summary = clean(form.get("summary"), 4000);
  if (!bookingId) return fail("Missing booking.");
  if (!summary) return fail("Add a short note about what happened.");
  const channel = String(form.get("channel") ?? "call");
  const direction = form.get("direction") === "inbound" ? "inbound" : "outbound";
  const happened = clean(form.get("happened_on"));

  const supabase = await createClient();
  const { data: booking } = await supabase
    .from("venue_bookings")
    .select("organization_id, status")
    .eq("id", bookingId)
    .single();
  if (!booking) return fail("Booking not found.");

  // Any earlier open follow-up on this booking is handled by this new contact.
  const { error: closeError } = await supabase
    .from("venue_comms")
    .update({ follow_up_done: true })
    .eq("booking_id", bookingId)
    .eq("follow_up_done", false);
  if (closeError) return fail(friendly(closeError.message));

  const { error } = await supabase.from("venue_comms").insert({
    organization_id: booking.organization_id,
    booking_id: bookingId,
    channel: CHANNELS.includes(channel) ? channel : "other",
    direction,
    summary,
    happened_at: happened ? new Date(`${happened}T12:00:00`).toISOString() : new Date().toISOString(),
    next_follow_up_at: clean(form.get("next_follow_up_at")),
  });
  if (error) return fail(friendly(error.message));

  const newStatus = clean(form.get("new_status"));
  if (newStatus && BOOKING_STATUSES.includes(newStatus as (typeof BOOKING_STATUSES)[number])) {
    await supabase.from("venue_bookings").update({ status: newStatus }).eq("id", bookingId);
  } else if (booking.status === "prospect" && direction === "outbound") {
    await supabase.from("venue_bookings").update({ status: "contacted" }).eq("id", bookingId);
  }
  refresh();
  return { ok: true, message: "Logged." };
}

/** Mark a follow-up done (venue or partner comm). */
export async function completeFollowUp(form: FormData) {
  const id = clean(form.get("id"));
  const table = form.get("table") === "partner_comms" ? "partner_comms" : "venue_comms";
  if (!id) return;
  const supabase = await createClient();
  await supabase.from(table).update({ follow_up_done: true }).eq("id", id);
  refresh();
}

/** Thank-you / photo tracking for a past crawl booking. Creates the row if needed. */
export async function saveFollowup(form: FormData) {
  const bookingId = clean(form.get("booking_id"));
  const field = String(form.get("field") ?? "");
  const allowed = ["photo_received", "posted_to_socials", "thank_you_made", "thank_you_sent", "not_needed"];
  if (!bookingId || !allowed.includes(field)) return;
  const value = form.get("value") === "true";

  const supabase = await createClient();
  const { data: booking } = await supabase
    .from("venue_bookings")
    .select("organization_id")
    .eq("id", bookingId)
    .single();
  if (!booking) return;
  await supabase
    .from("venue_followups")
    .upsert(
      { organization_id: booking.organization_id, booking_id: bookingId, [field]: value },
      { onConflict: "booking_id" },
    );
  refresh();
}

export async function saveFollowupNotes(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const bookingId = clean(form.get("booking_id"));
  if (!bookingId) return fail("Missing booking.");
  const supabase = await createClient();
  const { data: booking } = await supabase
    .from("venue_bookings")
    .select("organization_id")
    .eq("id", bookingId)
    .single();
  if (!booking) return fail("Booking not found.");
  const { error } = await supabase.from("venue_followups").upsert(
    {
      organization_id: booking.organization_id,
      booking_id: bookingId,
      feedback: clean(form.get("feedback"), 4000),
      notes: clean(form.get("notes"), 4000),
    },
    { onConflict: "booking_id" },
  );
  if (error) return fail(friendly(error.message));
  refresh();
  return { ok: true, message: "Saved." };
}

/** Inline edits from the outreach table / venue page: status or organizer. */
export async function setBookingField(form: FormData) {
  const id = clean(form.get("booking_id"));
  if (!id) return;
  const supabase = await createClient();
  if (form.has("status")) {
    const status = String(form.get("status"));
    if (!BOOKING_STATUSES.includes(status as (typeof BOOKING_STATUSES)[number])) return;
    await supabase.from("venue_bookings").update({ status }).eq("id", id);
  }
  if (form.has("owner_profile_id")) {
    await supabase.from("venue_bookings").update({ owner_profile_id: clean(form.get("owner_profile_id")) }).eq("id", id);
  }
  refresh();
}

/** Delete one note from a contact log (venue or partner). */
export async function deleteComm(form: FormData) {
  const id = clean(form.get("id"));
  const table = form.get("table") === "partner_comms" ? "partner_comms" : "venue_comms";
  if (!id) return;
  const supabase = await createClient();
  await supabase.from(table).delete().eq("id", id);
  refresh();
}

/** Take a venue off this crawl's outreach list (its notes for this crawl go too). */
export async function removeBooking(form: FormData) {
  const id = clean(form.get("booking_id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("venue_bookings").delete().eq("id", id);
  refresh();
}

/** Delete a venue and everything attached to it (contacts, notes, show history). */
export async function deleteVenue(form: FormData) {
  const id = clean(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  const { error } = await supabase.from("venues").delete().eq("id", id);
  if (error) throw new Error(friendly(error.message));
  redirect("/venues");
}
