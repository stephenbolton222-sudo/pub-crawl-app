// Builds SQL that imports 2026 venues, show history, social handles, contacts
// and 2027 prospects from the private exports in docs/data/ (git-ignored).
//
//   node scripts/seed-venues-2026.mjs
//   npx supabase db query --remote -f docs/data/generated/seed-venues-2026.sql
//
// The output SQL holds real data, so it is written under docs/data/ too.
// Safe to re-run: venues upsert by name; 2026 history is replaced.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DATA = join(process.cwd(), "docs", "data");
const CSV = join(DATA, "sheets-csv");
const ORG_NAME = "Doherty Petri";
const EVENT_2026 = "St. Patrick's Day Pub Crawl 2026";
const EVENT_2027 = "St. Patrick's Day Pub Crawl 2027";
const SOURCE = "2026 accounting sheet";

// ── CSV ─────────────────────────────────────────────────────────────────────
function parseCsv(text) {
  text = text.replace(/^﻿/, "");
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.some((v) => v !== ""));
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}
const readCsv = (name) => parseCsv(readFileSync(join(CSV, name), "utf8"));

// ── Venue knowledge (public business info only) ─────────────────────────────
// Earnings-sheet names are canonical; other sheets' spellings map onto them.
const ALIASES = {
  "3rd & Spruce": "3rd and Spruce",
  "Brewer's": "Brewer's Bar & Grill",
  "Flynn Restaurant (Lancaster Country Club)": "Lancaster Country Club",
  "Stoneridge Retirment Living": "Stoneridge Retirement",
};

const DOWNTOWN = ["Annie Bailey's", "Ganly's", "Tellus 360", "Yorgo's", "DipCo", "Shot & Bottle", "Quip's",
  "Zoetropolis", "Thistle & Finch", "Bert & The Elephant", "Southern Market", "C'est La Vie", "West Art Lancaster"];

const KIND = {
  pub: ["Annie Bailey's", "Ganly's", "Tellus 360", "Yorgo's", "DipCo", "Shot & Bottle", "Quip's", "Black Sheep Tavern",
    "Bull's Head Inn", "Stubby's (Frederick St)", "Stubby's (Oregon Pike)", "West Reading Tavern", "Miller's Ale House",
    "White Rose Bar & Grill", "Brewer's Bar & Grill", "Turning Point", "Sandwich Factory", "3rd and Spruce",
    "Thistle & Finch", "West Reading Motor Club", "Black Horse Tavern", "McCleary's Pub", "Shank's Tavern", "Fireside Tavern"],
  brewery: ["Bube's Brewery", "Mad Chef", "Pour Man's Brewing Co (Ephrata)", "Sly Fox (W Reading)", "South County Brewing",
    "Springhouse Brewing Co", "St. Boniface (Ephrata)"],
  diner: ["American Diner", "Black Olive Diner", "Centerville Diner (Centerville)", "Centerville Diner (Mount Joy)",
    "Columbia Diner", "Knight and Day", "Lyndon Diner", "Neptune Diner", "Pagoda City Diner", "Park City Diner",
    "Roherstown Diner"],
  retirement: ["Calvary Homes", "Legend Senior Living (Lititz)", "Stoneridge Retirement", "Trillium Place",
    "United Zion Retirement", "The Crossings"],
  school: ["Millersville University", "Second Place Homeshool Collective"],
  media: ["Fox43 News", "WGAL"],
};
const kindOf = (name) => Object.keys(KIND).find((k) => KIND[k].includes(name)) ??
  (/coffee|bagel|cafe|restaurant|bistro|pizza|chang|crepe/i.test(name) ? "restaurant" : "other");

function areaOf(name) {
  if (DOWNTOWN.includes(name)) return "Downtown Lancaster";
  const rules = [
    [/lititz|bull's head|beccafico|rooster|abc|brickerville/i, "Lititz"], [/ephrata/i, "Ephrata"],
    [/columbia|john wright/i, "Columbia"], [/mount joy/i, "Mount Joy"],
    [/w reading|west reading|american diner/i, "West Reading"], [/york/i, "York"],
    [/marietta|mccleary|shank/i, "Marietta"], [/strasburg|fireside/i, "Strasburg"],
    [/elizabethtown|rockwell|folklore/i, "Elizabethtown"], [/leola|gracie/i, "Leola"],
  ];
  return rules.find(([re]) => re.test(name))?.[1] ?? null;
}

const FLOORING = ["Legend Senior Living (Lititz)", "AMT Celtic Women"];
const NOTES = {
  "Yorgo's": "Weekend evenings only.",
  "Centerville Diner (Centerville)": "2026: some staff were not excited. Consider fewer visits.",
  "Centerville Diner (Mount Joy)": "2026: some staff were not excited. Consider fewer visits.",
  "Columbia Family Restaurant": "Very appreciative; offered to give breakfast.",
  "Columbia Diner": "Didn't make a ton, but they were receptive.",
  "Neptune Diner": "Very small, but they loved it and we did pretty well.",
  "Bube's Brewery": "Very excited to have us but small crowd (Sunday evening). Would love us back when busier.",
  "Pour Man's Brewing Co (Ephrata)": "Bring shower pan liner.",
  "St. Boniface (Ephrata)": "Bring shower pan liner.",
  "West Reading Motor Club": "Across the street from The American Diner. Go early.",
  "AMT Celtic Women": "Community show; take flooring.",
  "York Parade": "York St. Patrick's parade (community appearance).",
};

// 2027 prospects from "Future ideas for planning and venues to add".
const PROSPECTS = {
  "Black Horse Tavern": "Contact listed in Future ideas doc; may be the same as Black Sheep Tavern.",
  "Lucky Peg Cafe": null,
  "John Wright Restaurant (Columbia)": "Had a St Patrick's Day event.",
  "JB Dawson's": "At the mall; had St Patrick's specials.",
  "McCleary's Pub": "Marietta. Interested but had a live band. Several walkable taverns nearby.",
  "John J Jeffries": "Might be worth a try.",
  "Beccafico (Lititz)": null, "Rooster Butcher (Lititz)": null, "ABC (Lititz)": null,
  "Rachel's Cafe and Crepes": null, "PJ Whelihan's": null, "MOD Pizza": null, "P.F. Chang's": null,
  "Brickerville House": null, "Fox Meadows": null, "Mick's (various locations)": "Penn Cinema, Mount Joy, etc.",
  "TJ Rockwell's (Elizabethtown)": null, "Folklore Coffee (Elizabethtown)": null, "Gracie's (Leola)": null,
  "Shank's Tavern (Marietta)": null, "Fireside Tavern (Strasburg)": null,
};

const NOT_VENUES = new Set(["VENMO", "CASHAPP", "ZEFFY", "Discrepancy", ""]);

// ── Build ───────────────────────────────────────────────────────────────────
const report = { fixes: [], skipped: {}, aliases: [] };
const venues = new Map(); // name -> {kind, area, notes, flooring, facebook, instagram}
const ensure = (name) => {
  if (!venues.has(name)) {
    venues.set(name, { kind: kindOf(name), area: areaOf(name), notes: NOTES[name] ?? null,
      flooring: FLOORING.includes(name), facebook: null, instagram: null });
  }
  return venues.get(name);
};

const outcomeOf = (comment, name, amount) => {
  if (KIND.media.includes(name) || /news show/i.test(comment)) return "media";
  if (/didn'?t go/i.test(comment)) return "cancelled";
  if (/free show/i.test(comment)) return "free_show";
  if (amount === null && /(did not|didn'?t) dance|no winnings/i.test(comment)) return "no_audience";
  return "performed";
};

const history = [];
for (const r of readCsv("Pub Crawl Accounting 2026 - Earnings.csv")) {
  const name = r.Restaurant.trim();
  if (NOT_VENUES.has(name)) {
    if (r.Date) report.skipped[name || "(blank)"] = (report.skipped[name || "(blank)"] ?? 0) + 1;
    continue;
  }
  ensure(name);
  let time = r.Time ? r.Time.slice(0, 5) : null;
  if (name === "Black Sheep Tavern" && r.Date.startsWith("2026-03-13") && time === "05:45") {
    time = "17:45";
    report.fixes.push("Black Sheep Tavern 3/13 05:45 -> 17:45 (Friday dinner run per schedule)");
  }
  const amount = r.Earnings ? Math.round(parseFloat(r.Earnings) * 100) : null;
  history.push({ name, date: r.Date.slice(0, 10), time, amount, note: r.Comment.trim() || null,
    outcome: outcomeOf(r.Comment, name, amount) });
}

// Social handles from the thank-you tracker.
let previous = null;
for (const r of readCsv("Pub Crawl 2026 Thank you Cards - Thank You Tracking.csv")) {
  let name = r.Restaurant.trim();
  if (ALIASES[name]) { report.aliases.push(`${name} -> ${ALIASES[name]}`); name = ALIASES[name]; }
  const v = ensure(name);
  const clean = (h, prevHandle) => {
    h = (h ?? "").trim();
    if (/^same as above$/i.test(h)) return prevHandle;
    if (!h || /^-+$/.test(h)) return null;
    return h.replace(/^@/, "");
  };
  v.facebook = clean(r["FB Handle"], previous?.facebook);
  v.instagram = clean(r["Insta Handle"], previous?.instagram);
  previous = v;
}

const performed2026 = new Set(venues.keys());
for (const [name, note] of Object.entries(PROSPECTS)) {
  const v = ensure(name);
  v.notes = [v.notes, note].filter(Boolean).join(" ") || null;
}

const contacts = JSON.parse(readFileSync(join(DATA, "venue-contacts.json"), "utf8"));
for (const c of contacts) ensure(c.venue);

// ── SQL ─────────────────────────────────────────────────────────────────────
const q = (v) => (v === null || v === undefined ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const lines = [];
lines.push("-- GENERATED by scripts/seed-venues-2026.mjs. Contains real data; do not commit.");
lines.push("begin;");
lines.push(`do $$
declare org uuid; e26 uuid; e27 uuid;
begin
  select id into org from public.organizations where name = ${q(ORG_NAME)};
  if org is null then raise exception 'Run supabase/snippets/bootstrap.sql first'; end if;
  select id into e26 from public.events where organization_id = org and name = ${q(EVENT_2026)};
  if e26 is null then
    insert into public.events (organization_id, name, starts_on, ends_on, status)
    values (org, ${q(EVENT_2026)}, '2026-03-13', '2026-03-17', 'closed') returning id into e26;
  end if;
  select id into e27 from public.events where organization_id = org and name = ${q(EVENT_2027)};
  if e27 is null then raise exception '2027 event missing; run bootstrap.sql'; end if;
  create temp table _ids (org uuid, e26 uuid, e27 uuid) on commit drop;
  insert into _ids values (org, e26, e27);
end $$;`);

lines.push("insert into public.venues (organization_id, name, area, kind, needs_flooring, facebook, instagram, notes) values");
lines.push([...venues].map(([name, v]) =>
  `  ((select org from _ids), ${q(name)}, ${q(v.area)}, ${q(v.kind)}, ${v.flooring}, ${q(v.facebook)}, ${q(v.instagram)}, ${q(v.notes)})`
).join(",\n"));
lines.push(`on conflict (organization_id, name) do update set
  area = coalesce(public.venues.area, excluded.area), kind = excluded.kind,
  needs_flooring = public.venues.needs_flooring or excluded.needs_flooring,
  facebook = coalesce(excluded.facebook, public.venues.facebook),
  instagram = coalesce(excluded.instagram, public.venues.instagram),
  notes = coalesce(public.venues.notes, excluded.notes);`);

lines.push(`delete from public.venue_show_history where source = ${q(SOURCE)} and event_id = (select e26 from _ids);`);
lines.push("insert into public.venue_show_history (organization_id, event_id, venue_id, show_date, show_time, outcome, amount_cents, note, source) values");
lines.push(history.map((h) =>
  `  ((select org from _ids), (select e26 from _ids), (select id from public.venues where organization_id = (select org from _ids) and name = ${q(h.name)}), ${q(h.date)}, ${q(h.time)}, ${q(h.outcome)}, ${h.amount ?? "null"}, ${q(h.note)}, ${q(SOURCE)})`
).join(",\n") + ";");

// 2026 bookings: confirmed for everyone who appeared. 2027: everyone starts as a prospect.
lines.push(`insert into public.venue_bookings (organization_id, event_id, venue_id, status)
select (select org from _ids), (select e26 from _ids), v.id, 'confirmed'
from public.venues v where v.organization_id = (select org from _ids) and v.name in (${[...performed2026].map(q).join(", ")})
on conflict (event_id, venue_id) do nothing;`);
lines.push(`insert into public.venue_bookings (organization_id, event_id, venue_id, status)
select (select org from _ids), (select e27 from _ids), v.id, 'prospect'
from public.venues v where v.organization_id = (select org from _ids) and v.active
on conflict (event_id, venue_id) do nothing;`);

lines.push(`delete from public.venue_contacts where organization_id = (select org from _ids) and notes like '[import]%';`);
if (contacts.length) {
  lines.push("insert into public.venue_contacts (organization_id, venue_id, name, role, phone, email, notes) values");
  lines.push(contacts.map((c) =>
    `  ((select org from _ids), (select id from public.venues where organization_id = (select org from _ids) and name = ${q(c.venue)}), ${q(c.name)}, ${q(c.role)}, ${q(c.phone)}, ${q(c.email)}, ${q(`[import] ${c.notes ?? "From Future ideas doc."}`)})`
  ).join(",\n") + ";");
}
lines.push("commit;");

mkdirSync(join(DATA, "generated"), { recursive: true });
const out = join(DATA, "generated", "seed-venues-2026.sql");
writeFileSync(out, lines.join("\n") + "\n");

const total = history.reduce((s, h) => s + (h.amount ?? 0), 0);
console.log(JSON.stringify({
  out, venues: venues.size, performed2026: performed2026.size, prospects: Object.keys(PROSPECTS).length,
  showRows: history.length, venueTakings: (total / 100).toFixed(2), contacts: contacts.length, ...report,
}, null, 2));
