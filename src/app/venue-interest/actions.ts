"use server";

import { redirect } from "next/navigation";
import type { ActionResult } from "@/components/action-form";
import { clean, windowsFromForm } from "@/lib/outreach";
import { createClient } from "@/lib/supabase/server";

/** Public form: no sign-in. The database function files it against the next crawl. */
export async function submitInterest(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  // Honeypot: real people never see or fill this field.
  if (clean(form.get("website"))) redirect("/venue-interest/thanks");

  const venueName = clean(form.get("venue_name"), 200);
  const email = clean(form.get("contact_email"), 200);
  const phone = clean(form.get("contact_phone"), 50);
  if (!venueName) return { error: "Please tell us the name of your venue." };
  if (!email && !phone) return { error: "Please give us an email or phone number so we can reach you." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "That email address doesn't look right." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_venue_interest", {
    p_venue_name: venueName,
    p_contact_name: clean(form.get("contact_name"), 200),
    p_contact_email: email,
    p_contact_phone: phone,
    p_address: clean(form.get("address"), 300),
    p_preferred_windows: windowsFromForm(form),
    p_notes: clean(form.get("notes"), 2000),
  });
  if (error) {
    return {
      error: /try again|not accepting|required/i.test(error.message)
        ? error.message
        : "Sorry, something went wrong. Please try again, or contact the studio directly.",
    };
  }
  redirect("/venue-interest/thanks");
}
