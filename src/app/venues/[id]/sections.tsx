import { ActionForm, Checkbox, Field, Select, TextArea, TextInput } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WindowGrid } from "@/components/window-grid";
import type { StaffMember } from "@/lib/app-data";
import type { Booking, Comm } from "@/lib/outreach-data";
import { BOOKING_STATUSES, STATUS_LABELS, describeWindows, followUpState } from "@/lib/outreach";
import {
  addContact,
  addVenueComm,
  completeFollowUp,
  createBooking,
  deleteContact,
  saveBooking,
  saveFollowup,
  saveFollowupNotes,
} from "../actions";

export const CHANNEL_LABELS: Record<string, string> = {
  call: "Call",
  email: "Email",
  in_person: "In person",
  text: "Text",
  social: "Social media",
  other: "Other",
};

const statusOptions = BOOKING_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }));
const channelOptions = Object.entries(CHANNEL_LABELS).map(([value, label]) => ({ value, label }));

export function formatDay(iso: string) {
  return new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: iso.length === 10 ? "UTC" : "America/New_York",
  });
}

/** Booking for the crawl being planned: status, owner, preferred times, comms log. */
export function OutreachCard({
  booking,
  venueId,
  event,
  staff,
  today,
}: {
  booking: Booking | undefined;
  venueId: string;
  event: { id: string; name: string } | null;
  staff: StaffMember[];
  today: string;
}) {
  if (!event) return null;
  if (!booking) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{event.name}</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createBooking} className="flex items-center gap-3 text-sm">
            <input type="hidden" name="venue_id" value={venueId} />
            <input type="hidden" name="event_id" value={event.id} />
            <span className="text-muted-foreground">Not on the outreach list yet.</span>
            <Button type="submit" size="sm">
              Add as prospect
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  const owner = staff.find((s) => s.id === booking.owner_profile_id);
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {event.name}{" "}
          <span className="text-sm font-normal text-muted-foreground">
            · {STATUS_LABELS[booking.status as keyof typeof STATUS_LABELS] ?? booking.status}
            {owner ? ` · ${owner.name}` : ""}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold">Log a contact</h3>
          <ActionForm action={addVenueComm} submitLabel="Log it" resetOnSuccess>
            <input type="hidden" name="booking_id" value={booking.id} />
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="How">
                <Select name="channel" defaultValue="call" options={channelOptions} />
              </Field>
              <Field label="Who reached out">
                <Select
                  name="direction"
                  defaultValue="outbound"
                  options={[
                    { value: "outbound", label: "We did" },
                    { value: "inbound", label: "They did" },
                  ]}
                />
              </Field>
              <Field label="When">
                <TextInput type="date" name="happened_on" defaultValue={today} max={today} />
              </Field>
            </div>
            <Field label="What happened">
              <TextArea name="summary" required rows={2} placeholder="Spoke to the manager; they'd love a Saturday lunch slot." />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Follow up on" hint="Shows on the Outreach page when due.">
                <TextInput type="date" name="next_follow_up_at" min={today} />
              </Field>
              <Field label="Change status to" hint="Leave as-is to keep the status (a prospect becomes Contacted).">
                <Select name="new_status" defaultValue="" options={[{ value: "", label: "(no change)" }, ...statusOptions]} />
              </Field>
            </div>
          </ActionForm>
        </section>

        <CommList comms={booking.comms} today={today} table="venue_comms" />

        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer text-sm font-semibold">
            Status, owner &amp; preferred times{" "}
            <span className="font-normal text-muted-foreground">· {describeWindows(booking.windows)}</span>
          </summary>
          <div className="mt-3">
            <ActionForm action={saveBooking}>
              <input type="hidden" name="booking_id" value={booking.id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Status">
                  <Select name="status" defaultValue={booking.status} options={statusOptions} />
                </Field>
                <Field label="Organizer responsible">
                  <Select
                    name="owner_profile_id"
                    defaultValue={booking.owner_profile_id ?? ""}
                    options={[{ value: "", label: "(nobody yet)" }, ...staff.map((s) => ({ value: s.id, label: s.name }))]}
                  />
                </Field>
                <Field label="Max visits this crawl" hint="Blank = no limit">
                  <TextInput type="number" min={0} name="max_visits" defaultValue={booking.max_visits ?? ""} />
                </Field>
                <Field label="Agreed payment ($)" hint="Only for flat-fee private shows">
                  <TextInput
                    inputMode="decimal"
                    name="agreed_payment"
                    defaultValue={booking.agreed_payment_cents != null ? (booking.agreed_payment_cents / 100).toFixed(2) : ""}
                  />
                </Field>
              </div>
              <Checkbox name="private_show" label="Private / community show" defaultChecked={booking.private_show} />
              <WindowGrid value={booking.windows} legend="Times they'd like us (organizers still schedule)" />
              <Field label="Booking notes">
                <TextArea name="notes" defaultValue={booking.notes ?? ""} />
              </Field>
            </ActionForm>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}

export function CommList({
  comms,
  today,
  table,
}: {
  comms: Comm[];
  today: string;
  table: "venue_comms" | "partner_comms";
}) {
  if (comms.length === 0) return <p className="text-sm text-muted-foreground">No contact logged yet.</p>;
  return (
    <ul className="flex flex-col divide-y text-sm">
      {comms.map((c) => {
        const state = followUpState(c.next_follow_up_at, c.follow_up_done, today);
        return (
          <li key={c.id} className="flex flex-col gap-1 py-2">
            <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {formatDay(c.happened_at)} · {CHANNEL_LABELS[c.channel] ?? c.channel} ·{" "}
                {c.direction === "inbound" ? "they reached out" : "we reached out"}
                {c.by ? ` · ${c.by}` : ""}
              </span>
              {c.next_follow_up_at && (
                <span
                  className={
                    state === "overdue" ? "font-medium text-destructive" : state === "today" ? "font-medium" : ""
                  }
                >
                  {c.follow_up_done ? "Followed up" : `Follow up ${formatDay(c.next_follow_up_at)}`}
                </span>
              )}
            </div>
            <p className="whitespace-pre-wrap">{c.summary}</p>
            {state !== "none" && (
              <form action={completeFollowUp}>
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="table" value={table} />
                <Button type="submit" size="xs" variant="outline">
                  Mark follow-up done
                </Button>
              </form>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ContactsCard({
  venueId,
  contacts,
  facebook,
  instagram,
}: {
  venueId: string;
  contacts: { id: string; name: string | null; role: string | null; email: string | null; phone: string | null; notes: string | null }[];
  facebook: string | null;
  instagram: string | null;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Contacts &amp; socials</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {contacts.length === 0 && <p className="text-muted-foreground">No contacts yet.</p>}
        {contacts.map((c) => (
          <div key={c.id} className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="font-medium">
                {c.name || "(no name)"}
                {c.role && <span className="font-normal text-muted-foreground"> · {c.role}</span>}
              </div>
              {c.email && (
                <div className="break-all">
                  {c.email}{" "}
                  <a className="text-xs underline-offset-4 hover:underline" href={`mailto:${c.email}`}>
                    email
                  </a>
                </div>
              )}
              {c.phone && (
                <div>
                  {c.phone}{" "}
                  <a className="text-xs underline-offset-4 hover:underline" href={`tel:${c.phone}`}>
                    call
                  </a>
                </div>
              )}
              {c.notes && <div className="text-xs text-muted-foreground">{c.notes.replace(/^\[import\]\s*/, "")}</div>}
            </div>
            <form action={deleteContact}>
              <input type="hidden" name="id" value={c.id} />
              <Button type="submit" size="xs" variant="ghost" aria-label={`Remove ${c.name ?? "contact"}`}>
                Remove
              </Button>
            </form>
          </div>
        ))}
        {(facebook || instagram) && (
          <div className="flex flex-wrap gap-4">
            {facebook && (
              <a className="underline-offset-4 hover:underline" href={`https://facebook.com/${facebook}`} target="_blank" rel="noreferrer">
                Facebook: {facebook}
              </a>
            )}
            {instagram && (
              <a className="underline-offset-4 hover:underline" href={`https://instagram.com/${instagram}`} target="_blank" rel="noreferrer">
                Instagram: @{instagram}
              </a>
            )}
          </div>
        )}
        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer font-semibold">Add a contact</summary>
          <div className="mt-3">
            <ActionForm action={addContact} submitLabel="Add contact" resetOnSuccess>
              <input type="hidden" name="venue_id" value={venueId} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Name">
                  <TextInput name="name" />
                </Field>
                <Field label="Role">
                  <TextInput name="role" placeholder="Manager, owner, events…" />
                </Field>
                <Field label="Email">
                  <TextInput type="email" name="email" />
                </Field>
                <Field label="Phone">
                  <TextInput type="tel" name="phone" />
                </Field>
              </div>
              <Field label="Notes">
                <TextInput name="notes" />
              </Field>
            </ActionForm>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}

const FOLLOWUP_STEPS = [
  ["photo_received", "Sign photo received"],
  ["posted_to_socials", "Posted to socials"],
  ["thank_you_made", "Thank-you made (Canva)"],
  ["thank_you_sent", "Thank-you sent"],
] as const;

export function ThankYouCard({ booking }: { booking: Booking | undefined }) {
  if (!booking) return null;
  const f = booking.followup;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Thank-you · <span className="font-normal">{booking.event_name}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <div className="flex flex-wrap gap-2">
          {FOLLOWUP_STEPS.map(([field, label]) => (
            <FollowupToggle key={field} bookingId={booking.id} field={field} label={label} on={Boolean(f?.[field])} />
          ))}
          <FollowupToggle bookingId={booking.id} field="not_needed" label="Not needed" on={Boolean(f?.not_needed)} />
        </div>
        <ActionForm action={saveFollowupNotes} submitVariant="outline">
          <input type="hidden" name="booking_id" value={booking.id} />
          <Field label="Venue feedback">
            <TextArea name="feedback" rows={2} defaultValue={f?.feedback ?? ""} />
          </Field>
          <Field label="Notes">
            <TextInput name="notes" defaultValue={f?.notes ?? ""} />
          </Field>
        </ActionForm>
      </CardContent>
    </Card>
  );
}

export function FollowupToggle({
  bookingId,
  field,
  label,
  on,
  compact = false,
}: {
  bookingId: string;
  field: string;
  label: string;
  on: boolean;
  compact?: boolean;
}) {
  return (
    <form action={saveFollowup}>
      <input type="hidden" name="booking_id" value={bookingId} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="value" value={String(!on)} />
      <Button
        type="submit"
        size={compact ? "xs" : "sm"}
        variant={on ? "default" : "outline"}
        aria-pressed={on}
        title={on ? `${label}: done (click to undo)` : `${label}: not yet`}
      >
        {on ? "✓ " : ""}
        {label}
      </Button>
    </form>
  );
}
