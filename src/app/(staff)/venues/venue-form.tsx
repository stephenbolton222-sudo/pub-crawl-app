import { ActionForm, Checkbox, Field, Select, TextArea, TextInput } from "@/components/action-form";
import type { VenueRow } from "@/lib/venues-data";
import { saveVenue } from "./actions";

export const KIND_OPTIONS = [
  { value: "pub", label: "Pub" },
  { value: "restaurant", label: "Restaurant" },
  { value: "diner", label: "Diner" },
  { value: "brewery", label: "Brewery" },
  { value: "retirement", label: "Retirement / senior living" },
  { value: "school", label: "School / university" },
  { value: "media", label: "Media (TV, radio)" },
  { value: "other", label: "Other" },
];

export function VenueForm({ venue }: { venue?: VenueRow }) {
  return (
    <ActionForm action={saveVenue} submitLabel={venue ? "Save changes" : "Add venue"}>
      {venue && <input type="hidden" name="id" value={venue.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          <TextInput name="name" required defaultValue={venue?.name} />
        </Field>
        <Field label="Type">
          <Select name="kind" defaultValue={venue?.kind ?? "pub"} options={KIND_OPTIONS} />
        </Field>
        <Field label="Address">
          <TextInput name="address" defaultValue={venue?.address ?? ""} placeholder="28 E King St, Lancaster, PA 17602" />
        </Field>
        <Field label="Area" hint="e.g. Downtown Lancaster, Lititz, West Reading">
          <TextInput name="area" defaultValue={venue?.area ?? ""} />
        </Field>
        <Field label="Facebook handle">
          <TextInput name="facebook" defaultValue={venue?.facebook ?? ""} />
        </Field>
        <Field label="Instagram handle">
          <TextInput name="instagram" defaultValue={venue?.instagram ?? ""} />
        </Field>
      </div>
      <Field label="Notes" hint="Anything organizers should know: best times, quirks, who to ask for.">
        <TextArea name="notes" rows={4} defaultValue={venue?.notes ?? ""} />
      </Field>
      <div className="flex flex-wrap gap-4">
        <Checkbox name="needs_flooring" label="Needs flooring" defaultChecked={venue?.needs_flooring} />
        {venue && <Checkbox name="active" label="Active (uncheck if closed)" defaultChecked={venue.active} />}
      </div>
    </ActionForm>
  );
}
