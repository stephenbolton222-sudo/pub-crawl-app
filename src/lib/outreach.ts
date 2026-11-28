/** Outreach helpers: availability windows, follow-ups, bookings board (spec §8 Phase 1). */

export const RUN_SLOTS = ["Breakfast", "Lunch", "Dinner"] as const;
export type RunSlotName = (typeof RUN_SLOTS)[number];

/** Crawl days are around March 17; dates for 2027 aren't fixed, so windows use weekdays. */
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export interface Window {
  day: Weekday;
  slots: RunSlotName[];
}

export const BOOKING_STATUSES = ["prospect", "contacted", "interested", "confirmed", "declined", "ask_around"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const STATUS_LABELS: Record<BookingStatus, string> = {
  prospect: "Prospect",
  contacted: "Contacted",
  interested: "Interested",
  confirmed: "Confirmed",
  declined: "Declined",
  ask_around: "Ask around",
};

/** Form fields named `window:<Day>:<Slot>` (checkboxes) → windows, in weekday order. */
export function windowsFromForm(form: FormData | Iterable<[string, FormDataEntryValue]>): Window[] {
  const picked = new Map<Weekday, Set<RunSlotName>>();
  for (const [key] of form as Iterable<[string, FormDataEntryValue]>) {
    const m = /^window:([A-Za-z]+):([A-Za-z]+)$/.exec(key);
    if (!m) continue;
    const day = m[1] as Weekday;
    const slot = m[2] as RunSlotName;
    if (!WEEKDAYS.includes(day) || !RUN_SLOTS.includes(slot)) continue;
    picked.set(day, (picked.get(day) ?? new Set()).add(slot));
  }
  return WEEKDAYS.filter((d) => picked.has(d)).map((day) => ({
    day,
    slots: RUN_SLOTS.filter((s) => picked.get(day)!.has(s)),
  }));
}

/** Accepts stored JSON of unknown shape and returns only valid windows. */
export function parseWindows(value: unknown): Window[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((w): w is { day: string; slots: unknown } => typeof w === "object" && w !== null && "day" in w)
    .filter((w) => WEEKDAYS.includes(w.day as Weekday))
    .map((w) => ({
      day: w.day as Weekday,
      slots: Array.isArray(w.slots) ? RUN_SLOTS.filter((s) => (w.slots as unknown[]).includes(s)) : [],
    }))
    .filter((w) => w.slots.length > 0);
}

/** Merge two window lists (union of slots per day). */
export function mergeWindows(a: Window[], b: Window[]): Window[] {
  const all = new Map<Weekday, Set<RunSlotName>>();
  for (const w of [...a, ...b]) {
    all.set(w.day, new Set([...(all.get(w.day) ?? []), ...w.slots]));
  }
  return WEEKDAYS.filter((d) => all.has(d)).map((day) => ({
    day,
    slots: RUN_SLOTS.filter((s) => all.get(day)!.has(s)),
  }));
}

export function hasWindow(windows: Window[], day: Weekday, slot: RunSlotName): boolean {
  return windows.some((w) => w.day === day && w.slots.includes(slot));
}

/** "Sat: Breakfast, Dinner · Sun: Lunch" */
export function describeWindows(windows: Window[]): string {
  if (windows.length === 0) return "No preference given";
  return windows.map((w) => `${w.day.slice(0, 3)}: ${w.slots.join(", ")}`).join(" · ");
}

export type FollowUpState = "overdue" | "today" | "upcoming" | "none";

/** Compare a YYYY-MM-DD follow-up date with today (YYYY-MM-DD, in the event's time zone). */
export function followUpState(date: string | null, done: boolean, today: string): FollowUpState {
  if (!date || done) return "none";
  if (date < today) return "overdue";
  if (date === today) return "today";
  return "upcoming";
}

/** Today's date as YYYY-MM-DD in a time zone (default America/New_York). */
export function todayIn(timeZone = "America/New_York", now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Group items by booking status in board order. */
export function groupByStatus<T extends { status: string }>(items: T[]): { status: BookingStatus; items: T[] }[] {
  return BOOKING_STATUSES.map((status) => ({ status, items: items.filter((i) => i.status === status) }));
}

/** Lowercase words with punctuation, "the" and generic venue words removed. */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !["the", "and", "pub", "bar", "grill", "restaurant", "inn", "co", "company", "irish", "tavern"].includes(w))
    .join(" ");
}

/** Best existing venue for a submitted name, or null if nothing is close. */
export function matchVenue<T extends { name: string }>(submitted: string, venues: T[]): T | null {
  const key = nameKey(submitted);
  if (!key) return null;
  const exact = venues.find((v) => nameKey(v.name) === key);
  if (exact) return exact;
  const words = new Set(key.split(" "));
  let best: { v: T; score: number } | null = null;
  for (const v of venues) {
    const vw = nameKey(v.name).split(" ").filter(Boolean);
    if (vw.length === 0) continue;
    const overlap = vw.filter((w) => words.has(w)).length;
    const score = overlap / Math.max(vw.length, words.size);
    if (overlap > 0 && score >= 0.5 && (!best || score > best.score)) best = { v, score };
  }
  return best?.v ?? null;
}

/** Trimmed string or null; empty strings become null. */
export function clean(value: FormDataEntryValue | null | undefined, max = 2000): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  return v ? v.slice(0, max) : null;
}

/** Subtle color cue per status (Tailwind classes). */
export function statusTone(status: string): string | undefined {
  switch (status) {
    case "confirmed":
      return "border-brand-green/40 bg-brand-green/10 text-brand-green-text font-medium";
    case "interested":
      return "border-brand-orange/40 bg-brand-orange/10 text-brand-orange-text font-medium";
    case "declined":
      return "text-muted-foreground";
    default:
      return undefined;
  }
}
