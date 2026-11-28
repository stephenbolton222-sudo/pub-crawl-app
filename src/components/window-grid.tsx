import { RUN_SLOTS, WEEKDAYS, hasWindow, type Window } from "@/lib/outreach";

/** Weekday × run checkbox grid; fields are named window:<Day>:<Slot>. */
export function WindowGrid({ value = [], legend }: { value?: Window[]; legend?: string }) {
  return (
    <fieldset className="flex flex-col gap-2">
      {legend && <legend className="mb-1 text-sm font-medium">{legend}</legend>}
      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th className="pr-3 text-left font-normal" />
              {RUN_SLOTS.map((s) => (
                <th key={s} className="px-2 font-normal">
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {WEEKDAYS.map((day) => (
              <tr key={day}>
                <td className="py-1 pr-3">{day}</td>
                {RUN_SLOTS.map((slot) => (
                  <td key={slot} className="px-2 text-center">
                    <input
                      type="checkbox"
                      name={`window:${day}:${slot}`}
                      defaultChecked={hasWindow(value, day, slot)}
                      aria-label={`${day} ${slot}`}
                      className="size-4 accent-primary"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </fieldset>
  );
}
