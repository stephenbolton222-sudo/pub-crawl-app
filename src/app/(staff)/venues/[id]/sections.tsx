import { ActionForm, Checkbox, Field, Select, TextArea, TextInput } from "@/components/action-form";
import { AutoSaveSelect } from "@/components/autosave-select";
import { ConfirmButton } from "@/components/confirm-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WindowGrid } from "@/components/window-grid";
import type { StaffMember } from "@/lib/app-data";
import type { Booking, Comm } from "@/lib/outreach-data";
import { BOOKING_STATUSES, STATUS_LABELS, describeWindows, followUpState, STATUS_TONES } from "@/lib/outreach";
import {
  addContact,
  addVenueComm,
  completeFollowUp,
  createBooking,
  deleteComm,
  deleteContact,
  removeBooking,
  saveBooking,
  saveFollowup,
  setBookingField,
} from "../actions";

export const CHANNEL_LABELS: Record<string, string> = {
  call: "Call",
  email: "Email",
  in_person: "In person",
  text: "Text",
  social: "Social media",
  other: "Other",
};

export const statusOptions = BOOKING_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }));
const channelOptions = Object.entries(CHANNEL_LABELS).map(([value, label]) => ({ value, label }));

export function formatDay(iso: string) {
  return new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: iso.length === 10 ? "UTC" : "America/New_York",
  });
}

/**
 * This crawl's outreach for a venue. Kept deliberately simple: status, who's
 * on it, and a running list of notes. Everything else is tucked away.
 */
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
          <form action={createBooking} className="flex flex-wrap items-center gap-3 text-sm">
            <input type="hidden" name="venue_id" value={venueId} />
            <input type="hidden" name="event_id" value={event.id} />
            <span className="text-muted-foreground">Not on this year&apos;s outreach list.</span>
            <Button type="submit" size="sm">
              Add to the list
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{event.name}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Status</span>
            <AutoSaveSelect
              action={setBookingField}
              fields={{ booking_id: booking.id }}
              name="status"
              value={booking.status}
              options={statusOptions}
              label="Status"
              tones={STATUS_TONES}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Organizer</span>
            <AutoSaveSelect
              action={setBookingField}
              fields={{ booking_id: booking.id }}
              name="owner_profile_id"
              value={booking.owner_profile_id ?? ""}
              options={[{ value: "", label: "Nobody yet" }, ...staff.map((s) => ({ value: s.id, label: s.name }))]}
              label="Organizer"
            />
          </label>
        </div>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Add a note</h3>
          <ActionForm action={addVenueComm} submitLabel="Add note" resetOnSuccess>
            <input type="hidden" name="booking_id" value={booking.id} />
            <TextArea name="summary" required rows={2} aria-label="Note" placeholder="Called and spoke to the manager. They'd love a Saturday lunch slot." />
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Follow up on (optional)">
                <TextInput type="date" name="next_follow_up_at" min={today} className="w-44" />
              </Field>
            </div>
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">More details</summary>
              <div className="mt-2 grid gap-3 sm:grid-cols-3">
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
            </details>
          </ActionForm>
        </section>

        <CommList comms={booking.comms} today={today} table="venue_comms" />

        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer text-sm font-medium">
            More options{" "}
            <span className="font-normal text-muted-foreground">· preferred times, visit limit, private show</span>
          </summary>
          <div className="mt-3 flex flex-col gap-4">
            <ActionForm action={saveBooking}>
              <input type="hidden" name="booking_id" value={booking.id} />
              <input type="hidden" name="status" value={booking.status} />
              <input type="hidden" name="owner_profile_id" value={booking.owner_profile_id ?? ""} />
              <p className="text-xs text-muted-foreground">Preferred times: {describeWindows(booking.windows)}</p>
              <WindowGrid value={booking.windows} legend="Times they'd like us (we still do the scheduling)" />
              <div className="grid gap-3 sm:grid-cols-2">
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
              <Field label="Other notes for this year">
                <TextArea name="notes" defaultValue={booking.notes ?? ""} />
              </Field>
            </ActionForm>
            <div className="border-t pt-3">
              <ConfirmButton
                action={removeBooking}
                fields={{ booking_id: booking.id }}
                label="Remove from this year's list"
                question="Remove it and its notes for this year?"
                confirmLabel="Yes, remove"
                size="sm"
                variant="outline"
              />
            </div>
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
  if (comms.length === 0) return <p className="text-sm text-muted-foreground">No notes yet.</p>;
  return (
    <ul className="flex flex-col divide-y text-sm">
      {comms.map((c) => {
        const state = followUpState(c.next_follow_up_at, c.follow_up_done, today);
        return (
          <li key={c.id} className="group flex flex-col gap-1 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {formatDay(c.happened_at)}
                {c.channel !== "call" || c.direction === "inbound" ? ` · ${CHANNEL_LABELS[c.channel] ?? c.channel}` : ""}
                {c.direction === "inbound" ? " from them" : ""}
                {c.by ? ` · ${c.by}` : ""}
              </span>
              <span className="flex items-center gap-2">
                {c.next_follow_up_at && !c.follow_up_done && (
                  <span
                    className={
                      state === "overdue"
                        ? "font-medium text-destructive"
                        : state === "today"
                          ? "font-medium text-brand-orange-text"
                          : ""
                    }
                  >
                    Follow up {formatDay(c.next_follow_up_at)}
                  </span>
                )}
                <ConfirmButton action={deleteComm} fields={{ id: c.id, table }} label="Delete" question="Delete note?" />
              </span>
            </div>
            <p className="whitespace-pre-wrap">{c.summary}</p>
            {state !== "none" && (
              <form action={completeFollowUp}>
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="table" value={table} />
                <Button type="submit" size="xs" variant="outline">
                  Mark followed up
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
        <CardTitle>Contacts</CardTitle>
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
              {c.email && <div className="break-all">{c.email}</div>}
              {c.phone && <div>{c.phone}</div>}
              {c.notes && <div className="text-xs text-muted-foreground">{c.notes.replace(/^\[import\]\s*/, "")}</div>}
            </div>
            <ConfirmButton action={deleteContact} fields={{ id: c.id }} label="Delete" question="Delete contact?" />
          </div>
        ))}
        {(facebook || instagram) && (
          <div className="flex flex-wrap gap-4 border-t pt-3">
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
          <summary className="cursor-pointer font-medium">Add a contact</summary>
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
            </ActionForm>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}

export function FollowupToggle({
  bookingId,
  field,
  label,
  on,
  setTo,
}: {
  bookingId: string;
  field: string;
  label: string;
  on: boolean;
  /** Value to save on click; defaults to toggling `on`. */
  setTo?: boolean;
}) {
  return (
    <form action={saveFollowup}>
      <input type="hidden" name="booking_id" value={bookingId} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="value" value={String(setTo ?? !on)} />
      <button
        type="submit"
        aria-pressed={on}
        title={on ? `${label}: done (click to undo)` : `${label}: click when done`}
        className={
          on
            ? "inline-flex h-7 items-center gap-1 rounded-md border border-brand-green/40 bg-brand-green/10 px-2 text-xs font-medium text-brand-green-text"
            : "inline-flex h-7 items-center gap-1 rounded-md border border-dashed px-2 text-xs text-muted-foreground hover:border-solid hover:bg-accent"
        }
      >
        <span aria-hidden="true">{on ? "✓" : "○"}</span>
        {label}
      </button>
    </form>
  );
}
