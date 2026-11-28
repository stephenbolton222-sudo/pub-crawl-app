"use client";

import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";

/** A dropdown that saves as soon as it changes, like a spreadsheet cell. */
export function AutoSaveSelect({
  action,
  fields,
  name,
  value,
  options,
  label,
  className,
  tone,
}: {
  action: (form: FormData) => Promise<void>;
  fields: Record<string, string>;
  name: string;
  value: string;
  options: { value: string; label: string }[];
  label: string;
  className?: string;
  tone?: (value: string) => string | undefined;
}) {
  const [current, setCurrent] = useState(value);
  const [pending, start] = useTransition();

  return (
    <select
      aria-label={label}
      value={current}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value;
        setCurrent(next);
        start(async () => {
          const form = new FormData();
          for (const [k, v] of Object.entries(fields)) form.set(k, v);
          form.set(name, next);
          await action(form);
        });
      }}
      className={cn(
        "h-8 max-w-full rounded-md border border-input bg-background px-2 text-sm outline-none transition-opacity focus-visible:ring-3 focus-visible:ring-ring/50",
        pending && "opacity-60",
        tone?.(current),
        className,
      )}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
