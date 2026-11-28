import type { Metadata } from "next";
import Image from "next/image";
import { ActionForm, Field, TextArea, TextInput } from "@/components/action-form";
import { WindowGrid } from "@/components/window-grid";
import { submitInterest } from "./actions";

export const metadata: Metadata = {
  title: { absolute: "Host Irish dancers on St. Patrick's Day · Doherty Petri" },
  description: "Let the Doherty Petri School of Irish Dance know you'd like a St. Patrick's Day performance.",
};

export default function VenueInterestPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-4 py-8">
      <div className="flex h-1 overflow-hidden rounded-full" aria-hidden="true">
        <div className="flex-1 bg-brand-magenta" />
        <div className="flex-1 bg-brand-orange" />
      </div>
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <Image src="/dp-logo.png" alt="Doherty Petri Irish Dance" width={56} height={56} className="size-14" priority />
          <p className="text-sm font-medium text-brand-green-text">☘ St. Patrick&apos;s Day in Lancaster</p>
        </div>
        <h1 className="text-2xl font-semibold">Host Irish dancers at your venue</h1>
        <p className="text-sm text-muted-foreground">
          Every year around St. Patrick&apos;s Day, dancers from the Doherty Petri School of Irish Dance visit pubs,
          restaurants and community venues across Lancaster County and beyond for a 12–15 minute show. There&apos;s no
          fee: afterwards we pass the hat, and everything collected helps our dancers travel to regional, national and
          world competitions.
        </p>
        <p className="text-sm text-muted-foreground">
          Tell us a little about your venue and when you&apos;re busiest. We&apos;ll be in touch to find a time.
        </p>
      </header>

      <ActionForm action={submitInterest} submitLabel="Send" pendingLabel="Sending…">
        {/* Honeypot for bots; hidden from people and screen readers. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Website <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>

        <Field label="Venue name">
          <TextInput name="venue_name" required autoComplete="organization" />
        </Field>
        <Field label="Address">
          <TextInput name="address" autoComplete="street-address" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Your name">
            <TextInput name="contact_name" autoComplete="name" />
          </Field>
          <Field label="Email">
            <TextInput type="email" name="contact_email" autoComplete="email" />
          </Field>
          <Field label="Phone">
            <TextInput type="tel" name="contact_phone" autoComplete="tel" />
          </Field>
        </div>
        <p className="-mt-1 text-xs text-muted-foreground">An email or phone number is enough.</p>

        <WindowGrid legend="When would a visit work best? Tick any that suit (breakfast ≈ 7–11am, lunch ≈ 11am–4pm, dinner ≈ 4–9pm)." />

        <Field label="Anything else we should know?" hint="Space for dancers, flooring, a St. Patrick's event you're hosting…">
          <TextArea name="notes" rows={3} />
        </Field>
      </ActionForm>

      <p className="text-xs text-muted-foreground">
        We only use these details to arrange a performance and won&apos;t share them.
      </p>
    </main>
  );
}
