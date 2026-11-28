"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";

/**
 * Two-step delete: the first click asks "Sure?", the second runs the action.
 * `fields` become hidden form fields passed to the server action.
 */
export function ConfirmButton({
  action,
  fields,
  label = "Delete",
  confirmLabel = "Yes, delete",
  question = "Delete this?",
  size = "xs",
  variant = "ghost",
}: {
  action: (form: FormData) => Promise<void>;
  fields: Record<string, string>;
  label?: string;
  confirmLabel?: string;
  question?: string;
  size?: "xs" | "sm" | "default";
  variant?: "ghost" | "outline";
}) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();

  if (!asking) {
    return (
      <Button type="button" size={size} variant={variant} className="text-muted-foreground hover:text-destructive" onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-muted-foreground">{question}</span>
      <Button
        type="button"
        size={size}
        variant="destructive"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const form = new FormData();
            for (const [k, v] of Object.entries(fields)) form.set(k, v);
            await action(form);
            setAsking(false);
          })
        }
      >
        {pending ? "Deleting…" : confirmLabel}
      </Button>
      <Button type="button" size={size} variant="ghost" onClick={() => setAsking(false)} disabled={pending}>
        Cancel
      </Button>
    </span>
  );
}
