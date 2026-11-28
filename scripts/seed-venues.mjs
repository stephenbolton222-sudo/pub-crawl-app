// Builds SQL that imports 2025 and 2026 venues, addresses, show history, social handles, contacts
// and 2027 prospects from the private exports in docs/data/ (git-ignored).
//
//   node scripts/seed-venues.mjs
//   npx supabase db query --remote -f docs/data/generated/seed-venues.sql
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
const SOURCE_2025 = "2025 final accounting doc";
const EVENT_2025 = "St. Patrick's Day Pub Crawl 2025";
const REMOVED = ["Black Horse Tavern"];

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
  if (amount === null && /(did not|didn'?t) dance/i.test(comment)) return "no_audience"; // skipped stop
  // e.g. York Parade "No winnings": they marched, just earned $0.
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
  const outcome = outcomeOf(r.Comment, name, amount);
  // Skipped stops (no audience / didn't go) aren't tracked; only shows actually danced.
  if (outcome === "no_audience" || outcome === "cancelled") {
    report.skippedStops = (report.skippedStops ?? 0) + 1;
    continue;
  }
  history.push({ name, date: r.Date.slice(0, 10), time, amount, note: r.Comment.trim() || null, outcome });
}

// Social handles from the thank-you tracker.
let previous = null;
const followups2026 = [];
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

  // Thank-you tracking for 2026 (becomes venue_followups on the 2026 booking).
  const flag = (x) => /^true$/i.test((x ?? "").trim());
  const odd = [r["Photo Received"], r["Photo Posted to Socials"]].map((x) => (x ?? "").trim())
    .filter((x) => x && !/^(true|false)$/i.test(x));
  followups2026.push({
    name,
    photo: flag(r["Photo Received"]),
    posted: flag(r["Photo Posted to Socials"]),
    made: flag(r["Thank You Made in Canva"]),
    sent: flag(r["Thank You Sent"]),
    notNeeded: odd.some((x) => /not needed/i.test(x)),
    notes: odd.length ? [...new Set(odd)].join("; ") : null,
  });
}

const performed2026 = new Set(venues.keys());

for (const [name, note] of Object.entries(PROSPECTS)) {
  const v = ensure(name);
  v.notes = [v.notes, note].filter(Boolean).join(" ") || null;
}

const contacts = JSON.parse(readFileSync(join(DATA, "venue-contacts.json"), "utf8"));
for (const c of contacts) ensure(c.venue);

// ── 2025: "Pub Crawl 2025 Final Accounting" (one "time | venue | $amount" line per show) ──
const ALIASES_2025 = {
  "Stubby's (Downtown)": "Stubby's (Frederick St)", "Stubby's (downtown)": "Stubby's (Frederick St)",
  "Stubby's (Oregon Pk)": "Stubby's (Oregon Pike)", "Lyndon Diner (Lancaster)": "Lyndon Diner",
  "Lydon Diner (York)": "Lyndon Diner (York)", "Springhouse Brewing Company": "Springhouse Brewing Co",
  "Springhouse Brewing": "Springhouse Brewing Co", "Springhouse Brewing Co.": "Springhouse Brewing Co",
  "Pour Man's Brewing": "Pour Man's Brewing Co (Ephrata)", "St. Boniface": "St. Boniface (Ephrata)",
  "Hinkle's": "Hinkle's (Columbia)", "Quips": "Quip's", "Knight & Day Diner": "Knight and Day", "Dipco": "DipCo",
  "Centerville Diner 1": "Centerville Diner (Centerville)", "Centerville Diner 2": "Centerville Diner (Mount Joy)",
  "Centerville Diner (Mt. Joy)": "Centerville Diner (Mount Joy)", "Bulls Head Inn": "Bull's Head Inn",
  "Black Forest": "Black Forest Brewery", "Britain Hill Venue": "Britain Hill Vineyard", "Sly Fox": "Sly Fox (W Reading)",
  "New Holland Coffee Company": "New Holland Coffee Co", "American Bar and Grill": "American Bar & Grill",
  "Yorketown Hotel (with York St. Patrick's Day Parade)": "Yorktowne Hotel",
  "York St. Patrick's Day Parade – Honorable Mention, 2nd place Irish Dance Group Award": "York Parade",
  "Artifice Ale & Mead": "Artifice Ale & Meads",
};
const KIND_2025 = {
  brewery: ["Black Forest Brewery", "Our Town Brewery", "Columbia Kettle Works", "Artifice Ale & Meads", "Chatty Monk"],
  pub: ["Flanagan's", "Lancaster Sports Bar", "Dan's Pub", "American Bar & Grill", "Ugly Oyster", "Old Lincoln House"],
  diner: ["Park Place Diner", "Ephrata Plaza Diner", "Lyndon Diner (York)"],
  restaurant: ["Old Hickory Grill", "New Cloister Restaurant", "Mesa Moreira"],
  retirement: ["Masonic Homes"],
};
const AREA_2025 = { "Black Forest Brewery": "Ephrata", "Old Lincoln House": "Ephrata", "Ephrata Plaza Diner": "Ephrata",
  "New Cloister Restaurant": "Ephrata", "Lyndon Diner (York)": "York", "Yorktowne Hotel": "York", "Streets of Reading": "Reading",
  "Columbia Kettle Works": "Lancaster", "Musser Park": "Downtown Lancaster", "Hamilton Club": "Downtown Lancaster" };

const DAYS_2025 = { Friday: "2025-03-14", Saturday: "2025-03-15", Sunday: "2025-03-16", Monday: "2025-03-17" };
const history2025 = [];
{
  const text = readFileSync(join(DATA, "docs-txt", "Pub Crawl 2025 Final Accounting.txt"), "utf8")
    .replace(/[‘’]/g, "'").replace(/\r/g, "");
  let date = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (/^Total Performances/i.test(line)) break;
    const day = line.match(/^(Friday|Saturday|Sunday|Monday),\s+March/i);
    if (day) { date = DAYS_2025[day[1][0].toUpperCase() + day[1].slice(1).toLowerCase()]; continue; }
    const m = date && line.match(/^(\d{1,2}):(\d{2})\s*([ap]m)\s*\|\s*(.+?)\s*\|\s*(.+)$/i);
    if (!m) continue;
    let [, hh, mm, ampm, venue, amountText] = m;
    let h = Number(hh) % 12 + (ampm.toLowerCase() === "pm" ? 12 : 0);
    if (h === 23) { h = 11; report.fixes.push(`2025 ${date} ${venue}: 11:${mm}pm -> 11:${mm}am`); }
    const name = ALIASES_2025[venue.trim()] ?? venue.trim();
    // "$117.53 + $750.00 (from owner...)" sums; otherwise the first amount (it already includes extras).
    const amounts = [...amountText.matchAll(/\$?\s*([\d,]+(?:\.\d+)?)/g)].map((x) => parseFloat(x[1].replace(/,/g, "")));
    const total = /\+/.test(amountText) ? amounts.reduce((s, a) => s + a, 0) : amounts[0];
    const extra = amountText.replace(/^\$?\s*[\d,]+(?:\.\d+)?\s*/, "").trim();
    const v = ensure(name);
    if (v.kind === "other") v.kind = Object.keys(KIND_2025).find((k) => KIND_2025[k].includes(name)) ?? v.kind;
    v.area ??= AREA_2025[name] ?? null;
    history2025.push({ name, date, time: `${String(h).padStart(2, "0")}:${mm}`,
      amount: Math.round(total * 100), note: extra || null, outcome: "performed" });
  }
}
const performed2025 = new Set(history2025.map((h) => h.name));

// ── Addresses and corrections from web search (public info, committed) ──
const addresses = JSON.parse(readFileSync(join(process.cwd(), "scripts", "data", "venue-addresses.json"), "utf8")).venues;
for (const [name, a] of Object.entries(addresses)) {
  if (!venues.has(name)) { report.unmatchedAddresses = [...(report.unmatchedAddresses ?? []), name]; continue; }
  const v = venues.get(name);
  v.address = a.address ?? null;
  if (a.area) v.area = a.area;
  else if (!v.area && a.address) v.area = a.address.split(",").at(-2)?.trim() ?? null; // city
  if (a.kind) v.kind = a.kind;
  if (a.inactive) v.inactive = true;
  if (a.confidence !== "high" && a.note) v.notes = [v.notes, `Address check: ${a.note}`].filter(Boolean).join(" ");
  else if (a.note) v.notes = [v.notes, a.note].filter(Boolean).join(" ");
}
// ── SQL ─────────────────────────────────────────────────────────────────────
const q = (v) => (v === null || v === undefined ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const lines = [];
lines.push("-- GENERATED by scripts/seed-venues.mjs. Contains real data; do not commit.");
lines.push("begin;");
lines.push(`do $$
declare org uuid; e25 uuid; e26 uuid; e27 uuid;
begin
  select id into org from public.organizations where name = ${q(ORG_NAME)};
  if org is null then raise exception 'Run supabase/snippets/bootstrap.sql first'; end if;
  select id into e25 from public.events where organization_id = org and name = ${q(EVENT_2025)};
  if e25 is null then
    insert into public.events (organization_id, name, starts_on, ends_on, status)
    values (org, ${q(EVENT_2025)}, '2025-03-14', '2025-03-17', 'closed') returning id into e25;
  end if;
  select id into e26 from public.events where organization_id = org and name = ${q(EVENT_2026)};
  if e26 is null then
    insert into public.events (organization_id, name, starts_on, ends_on, status)
    values (org, ${q(EVENT_2026)}, '2026-03-13', '2026-03-17', 'closed') returning id into e26;
  end if;
  select id into e27 from public.events where organization_id = org and name = ${q(EVENT_2027)};
  if e27 is null then raise exception '2027 event missing; run bootstrap.sql'; end if;
  create temp table _ids (org uuid, e25 uuid, e26 uuid, e27 uuid) on commit drop;
  insert into _ids values (org, e25, e26, e27);
end $$;`);

// Venues merged into another name (cascades their bookings/contacts).
lines.push(`delete from public.venues where organization_id = (select org from _ids) and name in (${REMOVED.map(q).join(", ")});`);

lines.push("insert into public.venues (organization_id, name, address, area, kind, needs_flooring, facebook, instagram, notes, active) values");
lines.push([...venues].map(([name, v]) =>
  `  ((select org from _ids), ${q(name)}, ${q(v.address)}, ${q(v.area)}, ${q(v.kind)}, ${v.flooring}, ${q(v.facebook)}, ${q(v.instagram)}, ${q(v.notes)}, ${!v.inactive})`
).join(",\n"));
// The import is the source of truth until organizers start editing venues in the app.
lines.push(`on conflict (organization_id, name) do update set
  address = coalesce(excluded.address, public.venues.address),
  area = coalesce(excluded.area, public.venues.area), kind = excluded.kind,
  needs_flooring = public.venues.needs_flooring or excluded.needs_flooring,
  facebook = coalesce(excluded.facebook, public.venues.facebook),
  instagram = coalesce(excluded.instagram, public.venues.instagram),
  notes = excluded.notes, active = excluded.active;`);

const historySql = (rows, eventCol, source) => [
  `delete from public.venue_show_history where source = ${q(source)} and event_id = (select ${eventCol} from _ids);`,
  "insert into public.venue_show_history (organization_id, event_id, venue_id, show_date, show_time, outcome, amount_cents, note, source) values",
  rows.map((h) =>
    `  ((select org from _ids), (select ${eventCol} from _ids), (select id from public.venues where organization_id = (select org from _ids) and name = ${q(h.name)}), ${q(h.date)}, ${q(h.time)}, ${q(h.outcome)}, ${h.amount ?? "null"}, ${q(h.note)}, ${q(source)})`
  ).join(",\n") + ";",
];
lines.push(...historySql(history, "e26", SOURCE));
lines.push(...historySql(history2025, "e25", SOURCE_2025));

const bookingsSql = (eventCol, status, names) => `insert into public.venue_bookings (organization_id, event_id, venue_id, status)
select (select org from _ids), (select ${eventCol} from _ids), v.id, ${q(status)}
from public.venues v where v.organization_id = (select org from _ids) and ${names ? `v.name in (${names.map(q).join(", ")})` : "v.active"}
on conflict (event_id, venue_id) do nothing;`;
// Past years: confirmed for everyone who appeared. 2027: every active venue starts as a prospect.
lines.push(bookingsSql("e25", "confirmed", [...performed2025]));
lines.push(bookingsSql("e26", "confirmed", [...performed2026]));
lines.push(bookingsSql("e27", "prospect", null));
lines.push(`delete from public.venue_bookings b using public.venues v
  where b.venue_id = v.id and b.event_id = (select e27 from _ids) and not v.active and b.status = 'prospect';`);

lines.push(`delete from public.venue_contacts where organization_id = (select org from _ids) and notes like '[import]%';`);
if (contacts.length) {
  lines.push("insert into public.venue_contacts (organization_id, venue_id, name, role, phone, email, notes) values");
  lines.push(contacts.map((c) =>
    `  ((select org from _ids), (select id from public.venues where organization_id = (select org from _ids) and name = ${q(c.venue)}), ${q(c.name)}, ${q(c.role)}, ${q(c.phone)}, ${q(c.email)}, ${q(`[import] ${c.notes ?? "From Future ideas doc."}`)})`
  ).join(",\n") + ";");
}

// 2026 thank-you tracker -> venue_followups (only fills rows not yet edited in the app).
lines.push("insert into public.venue_followups (organization_id, booking_id, photo_received, posted_to_socials, thank_you_made, thank_you_sent, not_needed, notes) values");
lines.push(followups2026.map((f) =>
  `  ((select org from _ids), (select b.id from public.venue_bookings b join public.venues v on v.id = b.venue_id where b.event_id = (select e26 from _ids) and v.organization_id = (select org from _ids) and v.name = ${q(f.name)}), ${f.photo}, ${f.posted}, ${f.made}, ${f.sent}, ${f.notNeeded}, ${q(f.notes)})`
).join(",\n"));
lines.push("on conflict (booking_id) do nothing;");

// Tourism and media partners named in the spec (contact details to be filled in).
const PARTNERS = [
  ["Visit Lancaster", "tourism", "discoverlancaster.com", "Ask about promoting the crawl and listing us in their St. Patrick's Day roundup."],
  ["Visit West Reading", "tourism", null, "Ask about promoting the West Reading stops."],
  ["WGAL", "media", "wgal.com", "Unpaid morning news show on 3/17/2026."],
  ["FOX43", "media", "fox43.com", "Unpaid morning news show on 3/17/2026."],
  ["LNP | LancasterOnline", "media", "lancasteronline.com", null],
];
lines.push("insert into public.outreach_partners (organization_id, name, kind, website, notes) values");
lines.push(PARTNERS.map(([name, kind, web, notes]) => `  ((select org from _ids), ${q(name)}, ${q(kind)}, ${q(web)}, ${q(notes)})`).join(",\n"));
lines.push("on conflict (organization_id, name) do nothing;");
lines.push("commit;");

mkdirSync(join(DATA, "generated"), { recursive: true });
const out = join(DATA, "generated", "seed-venues.sql");
writeFileSync(out, lines.join("\n") + "\n");

const sum = (rows) => (rows.reduce((s, h) => s + (h.amount ?? 0), 0) / 100).toFixed(2);
const byVenue2025 = {};
for (const h of history2025) byVenue2025[h.name] = (byVenue2025[h.name] ?? 0) + h.amount;
console.log(JSON.stringify({
  out, venues: venues.size, withAddress: [...venues.values()].filter((v) => v.address).length,
  performed2025: performed2025.size, performed2026: performed2026.size, prospects: Object.keys(PROSPECTS).length,
  shows2025: history2025.length, takings2025: sum(history2025),
  shows2026: history.length, takings2026: sum(history), contacts: contacts.length, ...report,
  new2025Venues: [...performed2025].filter((n) => !performed2026.has(n) && !PROSPECTS[n] && !(n in PROSPECTS)),
  byVenue2025: Object.fromEntries(Object.entries(byVenue2025).map(([k, v]) => [k, (v / 100).toFixed(2)])),
}, null, 2));
