import { ActionForm, Checkbox, Field, Select, TextArea, TextInput } from "@/components/action-form";
import { savePartner } from "./actions";

export interface Partner {
  id: string;
  name: string;
  kind: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  notes: string | null;
  active: boolean;
}

export const PARTNER_KINDS = [
  { value: "tourism", label: "Tourism" },
  { value: "media", label: "Media" },
  { value: "community", label: "Community" },
  { value: "other", label: "Other" },
];

export function PartnerForm({ partner }: { partner?: Partner }) {
  return (
    <ActionForm action={savePartner} submitLabel={partner ? "Save" : "Add partner"} submitVariant={partner ? "outline" : "default"}>
      {partner && <input type="hidden" name="id" value={partner.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          <TextInput name="name" required defaultValue={partner?.name} />
        </Field>
        <Field label="Type">
          <Select name="kind" defaultValue={partner?.kind ?? "media"} options={PARTNER_KINDS} />
        </Field>
        <Field label="Contact person">
          <TextInput name="contact_name" defaultValue={partner?.contact_name ?? ""} />
        </Field>
        <Field label="Website">
          <TextInput name="website" defaultValue={partner?.website ?? ""} />
        </Field>
        <Field label="Email">
          <TextInput type="email" name="email" defaultValue={partner?.email ?? ""} />
        </Field>
        <Field label="Phone">
          <TextInput type="tel" name="phone" defaultValue={partner?.phone ?? ""} />
        </Field>
      </div>
      <Field label="Notes">
        <TextArea name="notes" defaultValue={partner?.notes ?? ""} />
      </Field>
      {partner && <Checkbox name="active" label="Active" defaultChecked={partner.active} />}
    </ActionForm>
  );
}
