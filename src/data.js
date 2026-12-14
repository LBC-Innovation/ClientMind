"use strict";
/* Client Mind POC v2: data, value models, process timelines, templates and sample clients.
   Built into client-mind-poc.html by build.mjs together with app.js. */

const KEY = "clientmind-poc-v2";
const TODAY = (d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"))(new Date());
let ME = "You"; // the signed-in staff member's name when hosted (cloud.js)
const STAGES = ["Prospect", "Pitching", "Proposal sent", "Discovery", "Build", "Live", "Paused"];
const PITCH = ["Prospect", "Pitching", "Proposal sent"];
const ENGAGED = ["Discovery", "Build", "Live"];
const HEALTH = ["On track", "At risk", "Off track"];
const PHASES = ["Not started", "Discovery", "Build", "Pilot", "Live", "Paused"];
const CONF = ["Modeled", "Estimate", "Idea"];
const SCOPE = { plan: "In plan", later: "Later", out: "Not in plan" };
// Where a number comes from: [label for staff, label the client sees]
const KIND = {
  client: ["Client said", "You told us"],
  public: ["Public info", "Public information"],
  measured: ["Measured", "Measured"],
  lbc: ["LBC estimate", "LBC estimate"],
  confirm: ["To confirm", "To confirm with you"],
};
const UNIT = { "%": "%", h: "hrs", min: "min", wk: "weeks", d: "days", n: "", $: "" };

const I = (k, label, v, unit, src, kind, max) => ({ k, label, v, unit, src: src || "", kind: kind || "lbc", max: max ?? (unit === "%" ? 100 : undefined) });

/* ---------- value models: yearly amounts once fully live, before realization ---------- */
const C = (label, amt, note) => ({ label, type: "cash", amt, note });
const T = (label, hrs, rate, note) => ({ label, type: "time", hrs, amt: hrs * rate, note });
const MODELS = {
  vet_phones: i => [
    C("Profit from new clients who would have hung up", i.weeks * i.lost * i.win / 100 * i.cv * i.margin / 100),
    T("Front desk time on routine calls", i.weeks * i.days * i.calls * i.ai / 100 * i.mpc / 60, i.rate),
    T("Boarding records prepared for staff to approve", i.weeks * i.rec * i.mrec / 60, i.rate),
  ],
  vet_sick: i => [
    T("Staff time on each sick visit", i.weeks * i.v * i.smin / 60, i.rate),
    T("Doctor time on notes and results", i.weeks * i.v * i.dmin / 60, i.doc, "Valued at what a doctor hour earns in appointments"),
  ],
  vet_rem: i => [
    C("Profit from extra visits booked", 12 * i.rem * i.lift / 100 * i.visit * i.margin / 100),
    T("Staff time on reminder calls", i.weeks * i.hrs, i.rate),
  ],
  vet_rx: i => [C("Profit on preventives kept at the practice", i.clients * i.spend * i.recap / 100 * i.margin / 100)],
  vet_mk: i => [C("Profit from campaign sales", i.n * i.reach * i.conv / 100 * i.sale * i.margin / 100)],
  auto_appr: i => [
    C("Labour billed from lift time that used to sit idle", i.weeks * i.days * i.inc * i.mins / 60 * i.rate * i.rec / 100, "Mechanics are paid either way, so recovered hours count as profit"),
    C("Profit from extra work approved on the spot", i.weeks * i.jobs * i.lift / 100 * i.ticket * i.margin / 100),
  ],
  auto_decl: i => [C("Profit from deferred work that comes back", 12 * i.def * i.lift / 100 * i.ticket * i.margin / 100)],
  acct_found: i => [T("Staff time saved with approved AI tools", i.weeks * i.staff * i.hrs, i.rate)],
  acct_intake: i => [T("Admin time opening, renaming and filing documents", (i.sw * i.sd + (i.weeks - i.sw) * i.od) * i.min / 60 * i.auto / 100, i.rate)],
  acct_missing: i => [
    T("Time spent chasing missing documents", i.clients * i.chases * i.min / 60 * i.cut / 100, i.rate),
    T("Accountant overtime in tax season", i.acc * i.peak * i.sweeks, i.rate),
  ],
  acct_portal: i => [T("Email handling saved once clients use the portal", i.clients * i.adopt / 100 * i.mins / 60, i.rate)],
  acct_qbo: i => [T("Data entry into QuickBooks", i.docs * i.min / 60 * i.auto / 100, i.rate)],
  custom: i => [T("Staff time saved", i.weeks * i.hrs, i.rate), C("Profit from new revenue", 12 * i.rev * i.margin / 100)],
  none: () => [],
};

/* ---------- process timelines ----------
   Step: [label, role, how, minutes, thread, waitHoursBefore, outlined (LBC-built or review), note]
   mile: [today step, AI step] that mark the same event; the finish stamp compares them. */
const hm = (base, x) => { const m = Math.round((base + x) * 60); return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
const FLOWS = {
  vet_phones: {
    axis: 6, ticks: [[0, "07:30"], [2, "09:30"], [4, "11:30"], [6, "13:30"]], clock: x => "Friday " + hm(7.5, x),
    aiTitle: "With the AI agent on overflow", run: "Play the morning", mile: [2, 3],
    stamp: g => `Records at the kennel ${g.toFixed(1)} hours sooner`,
    T: [["New client calls, waits on hold, hangs up", "Front desk", "Phone", 2, "a", 0.25, 0, "Lost"],
      ["Owner asks for boarding records", "Front desk", "Phone", 3, "b", 0.33],
      ["Finds the records in {pms} and emails the kennel", "Front desk", "{pms}", 8, "b", 2.62],
      ["Owner calls to check they arrived", "Front desk", "Phone", 3, "b", 1.0],
      ["Refill request call", "Front desk", "Phone", 3, "c", 0.5],
      ["Doctor approves the refill", "Doctor", "{pms}", 2, "c", 2.95],
      ["Calls the owner: ready for pickup", "Front desk", "Phone", 3, "c", 0.97]],
    A: [["Lines busy: AI agent answers and books the visit", "AI agent", "Partner product", 3, "a", 0.25, 0, "Booked"],
      ["Recognises the caller, takes the records request", "AI agent", "Partner product", 2, "b", 0.33],
      ["Staff check the records and approve", "Front desk", "LBC console", 1, "b", 0.5, 1],
      ["Records emailed to the kennel, owner texted", "AI agent", "Partner product", 0.5, "b", 0.02],
      ["Takes the refill request", "AI agent", "Partner product", 2, "c", 0.5],
      ["Doctor approves the refill", "Doctor", "LBC console", 1, "c", 1, 1],
      ["Owner texted: ready for pickup", "System", "Texting add-on", 0.5, "c", 0.02]],
  },
  vet_sick: {
    axis: 28.5, ticks: [[0, "Day 1"], [9.5, "Day 2"], [19, "Day 3"], [28.5, "Day 4"]],
    clock: x => "Day " + (Math.floor(x / 9.5) + 1) + ", " + hm(7.5, x % 9.5),
    aiTitle: "With AI notes and an approved results text", run: "Play one visit", mile: [6, 5],
    stamp: g => `Owner has the plan ${(g / 9.5).toFixed(1)} working days sooner`,
    T: [["Calls back after waiting on hold, books the visit", "Front desk", "Phone", 6, "x", 1],
      ["Exam and blood draw", "Doctor", "{pms}", 20, "x", 5],
      ["Sends the sample to the lab, keys the charges", "Technician", "{pms}", 8, "x", 0],
      ["Writes up notes after closing", "Doctor", "{pms}", 12, "x", 2.8],
      ["Reviews results between appointments", "Doctor", "{pms}", 5, "x", 3.93],
      ["Calls the owner, plays phone tag", "Technician", "Phone", 10, "x", 2.5],
      ["Owner calls back, books a recheck", "Front desk", "Phone", 5, "x", 4.25]],
    A: [["AI agent answers and books the visit", "AI agent", "Partner product", 0.5, "x", 0],
      ["Exam; doctor approves the AI-drafted note", "Doctor", "AI notes in {pms}", 22, "x", 6.09],
      ["Lab ordered from {pms}", "Technician", "{pms}", 3, "x", 0],
      ["Results arrive; AI drafts the owner message", "AI", "LBC builds", 0.5, "x", 2.98, 1],
      ["Doctor approves the message", "Doctor", "LBC console", 3, "x", 0.5, 1],
      ["Owner gets a text and books the recheck by link", "Technician", "Texting add-on", 1, "x", 0.25]],
  },
  auto_appr: {
    axis: 9, ticks: [[0, "08:00"], [3, "11:00"], [6, "14:00"], [9, "17:00"]], clock: x => "Tuesday " + hm(8, x),
    aiTitle: "With photos and approval by text", run: "Play the day", mile: [5, 3],
    stamp: g => `Car off the lift ${g.toFixed(1)} hours sooner`,
    T: [["Mechanic finds worn brakes and takes photos", "Mechanic", "Phone camera", 10, "x", 1],
      ["Front desk calls the customer, leaves a voicemail", "Front desk", "Phone", 3, "x", 0.2],
      ["Car waits on the lift; front desk calls again", "Front desk", "Phone", 3, "x", 1],
      ["Customer calls back at lunch, unsure without photos", "Customer", "Phone", 6, "x", 1.8],
      ["Car rolled off to free the bay", "Mechanic", "Unbilled time", 45, "x", 0],
      ["Back on a lift later; brakes done", "Mechanic", "Workshop", 60, "x", 1.2]],
    A: [["Mechanic adds photos and a price to the job", "Mechanic", "Approval page", 10, "x", 1],
      ["Customer gets a text with photos and prices", "System", "Texting and approval page", 0.5, "x", 0],
      ["Customer approves the brakes, declines the wipers", "Customer", "Approval page", 2, "x", 0.6],
      ["Mechanic notified; brakes done", "Mechanic", "Workshop", 60, "x", 0.05]],
  },
  acct_missing: {
    axis: 240, ticks: [[0, "Day 1"], [80, "Day 11"], [160, "Day 21"], [240, "Day 31"]], clock: x => "Working day " + (Math.floor(x / 8) + 1),
    aiTitle: "With automatic filing and reminders", run: "Play one client file", mile: [5, 4],
    stamp: g => `Missing statement in hand ${Math.round(g / 8)} working days sooner`,
    T: [["Client emails 6 of the 7 documents", "Client", "Email", 5, "x", 4],
      ["Admin opens, renames and files them", "Admin", "Email and folders", 15, "x", 16],
      ["Accountant notices the December statement is missing", "Accountant", "Review", 20, "x", 144],
      ["Admin emails the client", "Admin", "Email", 10, "x", 8],
      ["Admin chases again by phone", "Admin", "Phone", 15, "x", 40],
      ["Statement finally arrives", "Client", "Email", 5, "x", 24]],
    A: [["Client emails 6 of the 7 documents", "Client", "Email", 5, "x", 4],
      ["Filed automatically; checklist flags the December statement", "AI", "Intake automation", 0.5, "x", 0],
      ["Friendly reminder lists exactly what's missing", "System", "Reminders", 0.5, "x", 8],
      ["Second reminder as the deadline nears", "System", "Reminders", 0.5, "x", 32],
      ["Statement arrives", "Client", "Email", 5, "x", 16],
      ["Accountant checks the extracted figures", "Accountant", "Human review", 20, "x", 8, 1]],
  },
};

/* ---------- workflow templates (generic: no client names or client numbers) ---------- */
const TPL = {
  vet: [
    { key: "vet_phones", title: "Front desk phones", sub: "Staff answer first; an AI agent takes overflow and after-hours calls.",
      story: "When every line is busy, new callers wait on hold and hang up, and records requests wait for a quiet moment. Staff keep answering first. A partner AI agent picks up overflow and after-hours calls, books visits and queues requests for staff to approve.",
      today: ["New callers hang up on hold", "Records requests wait until there's a quiet moment", "No one answers after hours"],
      ai: ["Overflow calls answered and booked", "Records go out as soon as staff approve them", "After-hours calls answered"],
      steps: [["Staff answer first; overflow goes to the AI agent", "Partner product, set up by LBC"], ["Returning callers recognised by phone number", "Partner product"], ["Records and refill requests approved in one screen", "LBC console"], ["Owners texted when it's done", "Texting add-on"]],
      safe: ["A person answers first; callers can always ask for one", "Records go out only after staff approve them", "Refills need a doctor's approval", "Payments go by secure text link, never through the AI agent"],
      model: "vet_phones", flow: "vet_phones", tool: 300, toolNote: "AI phone agent subscription", billable: true, start: 1, confidence: "Estimate",
      inputs: [I("calls", "Routine calls a day", 60, "n"), I("ai", "Share the AI agent handles", 35, "%"), I("mpc", "Minutes per routine call", 3, "min"), I("days", "Days open a week", 5.5, "d"), I("weeks", "Weeks open a year", 50, "wk"), I("rec", "Records requests a week", 10, "n"), I("mrec", "Minutes per records request", 11, "min"), I("lost", "New callers lost a week", 2, "n"), I("win", "Lost callers the agent wins back", 50, "%"), I("cv", "First-year revenue from a new client", 500, "$"), I("margin", "Profit on that revenue", 45, "%"), I("rate", "Front desk cost an hour", 20, "$")] },
    { key: "vet_sick", title: "Sick visits and lab results", sub: "AI-drafted notes and a results text the doctor approves.",
      story: "A sick visit with bloodwork takes days from first call to a plan in hand: notes get written after closing and results turn into phone tag. AI-drafted notes and an approved results text shorten both.",
      today: ["Notes written after closing", "Phone tag over results"], ai: ["Notes approved in the exam room", "Results texted once the doctor approves"],
      steps: [["AI drafts the visit note during the exam", "Built into the practice software, or a partner product"], ["AI drafts the results message", "LBC builds"], ["Doctor approves; owner gets a text", "LBC console and texting add-on"]],
      safe: ["The doctor approves every AI-drafted note", "The doctor approves every results message before it goes out"],
      model: "vet_sick", flow: "vet_sick", tool: 249, toolNote: "Texting add-on", billable: true, start: 1, confidence: "Estimate",
      inputs: [I("v", "Sick visits with bloodwork a week", 20, "n"), I("weeks", "Weeks open a year", 50, "wk"), I("smin", "Staff minutes saved per visit", 20, "min"), I("dmin", "Doctor minutes saved per visit", 10, "min"), I("rate", "Staff cost an hour", 20, "$"), I("doc", "What a doctor hour earns", 150, "$")] },
    { key: "vet_rem", title: "Reminders and online booking", sub: "Text and email reminders with a link to book.",
      story: "Vaccine and wellness reminders go out, and the ones that get ignored aren't chased. Text and email reminders with a booking link, plus a second nudge, bring more pets in.",
      today: ["Reminder cards and calls", "Overdue pets aren't chased"], ai: ["Text and email with a booking link", "A second nudge for overdue pets"],
      steps: [["Reminders sent from the practice software", "Texting add-on"], ["Online booking from the live calendar", "Texting add-on"], ["Overdue list for staff to call", "LBC console"]],
      safe: ["Owners can opt out of texts"], model: "vet_rem", tool: 0, billable: false, start: 2, confidence: "Estimate",
      inputs: [I("rem", "Reminders sent a month", 200, "n"), I("lift", "Extra share that book", 5, "%"), I("visit", "Average wellness visit", 120, "$"), I("margin", "Profit on that revenue", 45, "%"), I("hrs", "Staff hours a week on reminder calls", 3, "h"), I("weeks", "Weeks open a year", 50, "wk"), I("rate", "Staff cost an hour", 20, "$")] },
    { key: "vet_rx", title: "Refills and home delivery", sub: "A practice-branded online store with autoship.",
      story: "Flea, tick and heartworm refills drift to online retailers. A practice-branded store connected to the practice software, with autoship, keeps that revenue in the practice.",
      today: ["Refills by phone", "Clients buy preventives online"], ai: ["A practice-branded online store", "Autoship with reminders"],
      steps: [["Online store linked to the practice software", "Partner product"], ["Refill approvals in one screen", "LBC console"]],
      safe: ["Prescription items still need a doctor's approval"], model: "vet_rx", tool: 0, billable: false, start: 4, confidence: "Idea",
      inputs: [I("clients", "Clients buying preventives elsewhere", 150, "n"), I("spend", "Their yearly preventive spend", 180, "$"), I("recap", "Share brought back", 25, "%"), I("margin", "Margin on preventives", 35, "%")] },
  ],
  auto: [
    { key: "auto_appr", title: "Repair approvals by text", sub: "Photos and prices go to the customer's phone; they approve each item.",
      story: "Cars sit on lifts while the front desk chases customers who are at work and don't answer unknown numbers. With photos and prices sent by text, customers approve or decline each item from their phone and the mechanic gets back to work.",
      today: ["Cars wait on lifts for an answer", "Voicemails and callbacks", "Customers doubt work they can't see"], ai: ["Approval from a phone in minutes", "Status texts at each stage", "Photos of the worn part, priced item by item"],
      steps: [["Status texts at each stage of the job", "Texting service, owned by the shop"], ["Approval page with photos, description and price per item", "LBC builds"], ["Mechanic and front desk notified the moment a customer decides", "LBC builds"], ["Every approval and decline logged with a time", "Shop system, if it has an API"]],
      safe: ["Texting consent collected at drop-off", "Unique links that expire and show only that customer's job", "Customers who don't respond still get a phone call"],
      model: "auto_appr", flow: "auto_appr", tool: 75, toolNote: "Texting service and hosting", billable: true, start: 2, confidence: "Estimate",
      inputs: [I("inc", "Cars waiting on a lift a day", 2, "n"), I("mins", "Minutes lost each time", 40, "min"), I("days", "Days open a week", 5.5, "d"), I("weeks", "Weeks open a year", 52, "wk"), I("rate", "Labour rate an hour", 130, "$"), I("rec", "Share of lost time recovered", 50, "%"), I("jobs", "Extra jobs recommended a week", 15, "n"), I("lift", "Extra share approved", 10, "%"), I("ticket", "Average extra job", 300, "$"), I("margin", "Margin on that work", 50, "%")] },
    { key: "auto_decl", title: "Declined-work follow-up", sub: "Timed reminders, with the original photos, for work customers put off.",
      story: "When customers put off recommended work, many never come back for it. A reminder at the right time, with the original photos and a link to book, brings more of them back.",
      today: ["Deferred work is forgotten"], ai: ["Reminder with the original photos", "Book straight from the text"],
      steps: [["Reminders for deferred repairs", "LBC builds, on the same texting service"], ["Book the repair from the reminder", "Shop system, if it has an API"]],
      safe: ["Customers can opt out"], model: "auto_decl", tool: 0, billable: true, start: 4, confidence: "Estimate",
      inputs: [I("def", "Deferred jobs a month", 25, "n"), I("lift", "Extra share that come back", 15, "%"), I("ticket", "Average deferred job", 300, "$"), I("margin", "Margin on that work", 50, "%")] },
  ],
  acct: [
    { key: "acct_found", title: "Secure AI foundation", sub: "Approved AI tools, a staff policy and a trust note for clients.",
      story: "Staff often use free chatbots on client work without anyone knowing. Banning AI pushes it onto personal phones, so the firm gets approved business tools, a short staff policy and a note for clients who ask how AI is used.",
      today: ["Free AI tools used on client work", "No policy"], ai: ["A business AI plan for every staff member", "A one-page AI use policy", "A client-facing note on how AI is used"],
      steps: [["Business AI plan; free tools retired", "Subscription owned by the firm"], ["AI use policy for staff", "LBC drafts, the firm approves"], ["Client note on AI use", "LBC drafts, the firm approves"]],
      safe: ["Client data excluded from model training (confirm the plan's terms)", "Admin controls and retention settings checked"],
      model: "acct_found", tool: 150, toolNote: "Business AI plan", billable: false, start: 1, confidence: "Estimate",
      inputs: [I("staff", "Staff on the plan", 5, "n"), I("hrs", "Hours a week saved each", 2, "h"), I("weeks", "Working weeks a year", 48, "wk"), I("rate", "Average staff cost an hour", 45, "$")] },
    { key: "acct_intake", title: "Email intake automation", sub: "Documents identified, renamed and filed to the right client folder.",
      story: "Admins open every email, download attachments, work out which client they belong to, rename them and file them. The automation does that from the sender and the document type, and sends anything it isn't sure about to a person.",
      today: ["Every email opened by hand", "Files renamed and filed manually"], ai: ["Client identified from the sender", "Documents classified and filed with a standard name", "Anything uncertain goes to a review queue"],
      steps: [["Watch the documents inbox", "Email platform"], ["Identify the client from the sender", "Client list mapping"], ["Classify and rename each attachment", "LBC builds"], ["File to the client's folder", "File storage"], ["Uncertain documents to a review queue", "LBC builds"]],
      safe: ["Least-privilege access to the inbox and folders", "Uncertain documents go to a person"],
      model: "acct_intake", tool: 50, toolNote: "Automation platform", billable: true, start: 2, confidence: "Estimate",
      inputs: [I("sw", "Tax-season weeks", 16, "wk"), I("sd", "Documents a week in season", 300, "n"), I("od", "Documents a week off season", 80, "n"), I("weeks", "Working weeks a year", 48, "wk"), I("min", "Minutes to sort each", 3, "min"), I("auto", "Share filed automatically", 80, "%"), I("rate", "Admin cost an hour", 28, "$")] },
    { key: "acct_missing", title: "Missing documents and reminders", sub: "A checklist per client and reminders in the firm's voice.",
      story: "Missing documents are often found weeks late and chased by hand, which drives tax-season overtime. A checklist per client updates as files arrive, and friendly reminders do the chasing.",
      today: ["The missing list lives in people's heads", "Manual chasing"], ai: ["A checklist per client, updated as files arrive", "Reminders that list exactly what's missing", "Staff can pause reminders for any client"],
      steps: [["Required-document checklist per client", "LBC builds"], ["Outstanding report by client", "LBC builds"], ["Scheduled reminders, more often near deadlines", "LBC builds, the firm approves the wording"]],
      safe: ["Nothing goes into a return unchecked", "Reminders can be paused per client", "The firm approves reminder wording"],
      model: "acct_missing", flow: "acct_missing", tool: 0, billable: true, start: 2, confidence: "Estimate",
      inputs: [I("clients", "Clients", 200, "n"), I("chases", "Chases per client a season", 3, "n"), I("min", "Minutes per chase", 10, "min"), I("cut", "Share of chasing removed", 60, "%"), I("acc", "Accountants", 3, "n"), I("peak", "Overtime hours cut a week each", 5, "h"), I("sweeks", "Tax-season weeks", 16, "wk"), I("rate", "Accountant cost an hour", 60, "$")] },
  ],
};
const CUSTOM = { key: "custom", title: "New workflow", sub: "One line on what changes.", story: "", today: [], ai: [], steps: [], safe: [], model: "custom", tool: 0, billable: true, start: 3, confidence: "Idea",
  inputs: [I("hrs", "Staff hours saved a week", 5, "h"), I("weeks", "Working weeks a year", 50, "wk"), I("rate", "Staff cost an hour", 30, "$"), I("rev", "New revenue a month", 0, "$"), I("margin", "Profit on that revenue", 40, "%")] };
const TPL_NAMES = { vet: "Veterinary clinic", auto: "Auto repair shop", acct: "Accounting firm", blank: "Blank" };
const tplByKey = k => k === "custom" ? CUSTOM : Object.values(TPL).flat().find(t => t.key === k);


/* ---------- market check: what already does this ---------- */
const EDGE = {
  connect: "Joins systems that don't talk to each other",
  process: "Built on their own process, wording and data",
  approve: "Adds approval steps off-the-shelf tools lack",
  run: "LBC runs it and reports results each month",
  bundle: "Works better with the other workflows in the plan",
};
const COVER = { full: ["Does all of it", 70], most: ["Does most of it", 50], part: ["Does part of it", 25] };
const OWNED = { yes: ["They have it", 20], maybe: ["Might have it", 10], no: ["They don't", 0] };
const ATYPE = { sw: "Part of their software", addon: "Add-on to their software", product: "Separate product", diy: "Do it themselves" };
const A = (name, type, covers, owned, cost, reply) => ({ id: uid(), name, type, covers, owned, cost, reply });
const MK = (alts, edge, checked) => ({ alts, edge: edge || [], checked: checked || "" });
const MARKET = {
  vet_phones: () => MK([
    A("AI receptionist services for vet clinics (several vendors)", "product", "most", "maybe", "Monthly plans; compare 2 or 3", "Most answer and take messages. Few book straight into {pms} or hold records and refills for staff approval, and that's the part we set up."),
    A("Answering service staffed by people", "product", "part", "maybe", "Per minute or monthly", "An answering service takes messages; it can't book or send records. Keep it for emergencies if they like it."),
  ], ["connect", "approve", "run"]),
  vet_sick: () => MK([
    A("AI scribes for vets (e.g. ScribbleVet, Talkatoo, CoVet)", "product", "most", "maybe", "Per doctor, monthly", "A scribe drafts the note. We add the results text the doctor approves, and tie both to {pms}."),
  ], ["connect", "approve"]),
  vet_rem: () => MK([
    A("Vello by IDEXX (reminders, two-way texting, booking requests)", "addon", "full", "maybe", "IDEXX lists $249 a month", "If they have it, use it. We'd tune the wording and booking rules once; there's nothing to build or bill monthly."),
    A("Reminder platforms such as PetDesk", "product", "full", "maybe", "Monthly subscription", "Same answer: if a platform already sends reminders, improve what it sends rather than replace it."),
  ], []),
  vet_rx: () => MK([
    A("Online pharmacy partners (e.g. Vetsource, Covetrus)", "product", "most", "maybe", "Revenue share; usually no fee", "The partner runs the store. Our part is setup and the reminders that bring owners back to it."),
  ], ["run"]),
  auto_appr: () => MK([
    A("Text approvals in shop systems (e.g. Tekmetric, Shopmonkey)", "sw", "full", "maybe", "Included in many shop-system plans", "Check first. If their system already sends inspections with an approval link, we switch it on and train the team instead of building anything."),
  ], ["process", "run"]),
  auto_decl: () => MK([
    A("Declined-work tracking in shop systems, plus a marketing add-on", "sw", "most", "maybe", "Add-on, monthly", "Most systems save declined work. Few send timed follow-ups with the original photos, in the shop's own voice."),
  ], ["process", "bundle"]),
  acct_found: () => MK([
    A("Microsoft 365 Copilot or Google Gemini, with the firm's own policy", "diy", "most", "maybe", "Per user, monthly", "The tools are off the shelf. What we add is the setup, the staff policy and the trust note for clients, done once."),
  ], ["process"]),
  acct_intake: () => MK([
    A("Practice platforms with a client portal (e.g. TaxDome, Karbon)", "product", "most", "maybe", "Per user, monthly", "They file what comes through the portal, but most clients still email. We handle the inbox."),
  ], ["connect", "process"]),
  acct_missing: () => MK([
    A("Document requests and automatic reminders in TaxDome and similar", "product", "full", "maybe", "Per user, monthly", "If they're on one, switch its requests on first. We'd add only the checklist from last year's return and wording in the firm's voice."),
  ], ["process", "bundle"]),
};

function mkWf(t, over) {
  const w = Object.assign(clone(t), { id: uid(), tpl: t.key, scope: "plan", phase: "Not started", metrics: [], measured: {}, notes: "", market: MARKET[t.key] ? MARKET[t.key]() : MK([]) });
  delete w.key;
  if (over) {
    const { inputs, ...rest } = over;
    Object.assign(w, rest);
    if (inputs) Object.entries(inputs).forEach(([k, val]) => {
      let x = w.inputs.find(i => i.k === k);
      if (!x) { x = I(k, val[3] || k, 0, val[4] || "n"); w.inputs.push(x); }
      x.v = val[0]; if (val[1] !== undefined) x.src = val[1]; if (val[2]) x.kind = val[2];
    });
  }
  return w;
}
const M = (name, unit, base, target, better, act) => ({ id: uid(), name, unit, base, target, better, act: act || {} });

/* ---------- sample clients ---------- */
function seed() {
  const vet = k => TPL.vet.find(t => t.key === k), auto = k => TPL.auto.find(t => t.key === k), acct = k => TPL.acct.find(t => t.key === k);
  const it = (text, o) => Object.assign({ id: uid(), text, wf: null, verify: false, ask: false, done: false, answer: "", owner: "", due: "" }, o || {});

  /* Sharp Animal Hospital: pitching */
  const sw = [
    mkWf(vet("vet_phones"), { confidence: "Modeled",
      market: MK([
        A("AI receptionist services for vet clinics (several vendors)", "product", "most", "no", "Monthly plans; compare 2 or 3", "Most answer and take messages. Few book straight into Neo or hold boarding records and refills for staff approval, and that's the part we set up."),
        A("Answering service staffed by people", "product", "part", "no", "Per minute or monthly", "They have nothing after 5 pm today. If they'd rather have a person, an answering service covers messages but can't book or send records."),
      ], ["connect", "approve", "run"], "2026-12-09"),
      story: "On a busy Friday, new callers wait on hold and hang up, and boarding-records requests sit until mid-morning. Your team keeps answering first. When every line is busy, or after 5 pm and on Sundays, a partner AI agent picks up, books visits into Neo and queues records and refill requests for your staff to approve.",
      today: ["About 2 to 3 new callers hang up each week", "Boarding records reach the kennel at 10:38", "No one answers after 5 pm or on Sundays"],
      ai: ["Overflow calls answered and booked straight into Neo", "Records reach the kennel by 08:25, once staff approve them", "After-hours calls answered, with urgent ones passed to the on-call doctor"],
      steps: [["Your team answers first; overflow goes to the AI agent", "Partner product that books into Neo, set up by LBC"], ["Returning callers recognised by phone number", "Partner product"], ["Records and refill requests approved in one screen", "LBC console"], ["Owners texted when it's done", "Vello, IDEXX's texting add-on"]],
      toolNote: "AI phone agent subscription (price to confirm)",
      inputs: { calls: [80, "Practice manager's estimate, role-play 9 Dec", "confirm"], ai: [40, "Overflow and after-hours share; confirm in a pilot", "lbc"], rec: [15, "Practice manager: more before holidays", "client"], lost: [2.5, "Practice manager's guess, role-play 9 Dec", "confirm"], win: [60, "LBC estimate from overflow answer rates", "lbc"], cv: [600, "Practice manager: $500 to $700 for a new dog", "client"], margin: [50, "Typical small-practice gross margin", "confirm"], rate: [21, "Front desk pay plus taxes, Phenix City", "lbc"] } }),
    mkWf(vet("vet_sick"), { confidence: "Modeled",
      story: "A sick visit with bloodwork takes over two days from first call to a plan in hand, and both doctors write notes after closing. AI-Assisted Notes, already in Neo, and a results text the doctor approves cut that roughly in half.",
      today: ["2.2 working days from first call to a plan", "Notes written after closing", "Phone tag over results"],
      ai: ["About 1.1 days to a plan", "Notes approved in the exam room", "Results texted once the doctor approves"],
      steps: [["AI drafts the visit note during the exam", "AI-Assisted Notes, built into Neo"], ["Lab ordered from Neo", "Built into Neo (automatic charges to confirm)"], ["AI drafts the results message", "LBC builds"], ["Doctor approves; owner gets a text", "LBC console and Vello"]],
      toolNote: "Vello (price to confirm)",
      inputs: { v: [30, "Practice manager's estimate; confirm from Neo reports", "confirm"], smin: [25, "Hold time, callbacks and phone tag", "lbc"], dmin: [12, "Charting time per visit, Neo AI Notes users", "lbc"], rate: [21, "Front desk pay plus taxes", "lbc"], doc: [150, "Revenue per appointment hour", "confirm"] } }),
    mkWf(vet("vet_rem"), { start: 2,
      market: MK([
        A("Vello by IDEXX (reminders, two-way texting, booking requests)", "addon", "full", "maybe", "IDEXX lists $249 a month", "Vello is built for Neo. If they already pay for it, we tune the reminder wording and booking rules once and drop this as a monthly automation."),
      ], []),
      story: "Neo already generates vaccine and wellness reminders, but nobody chases the ones that get ignored. Vello sends them by text and email with a link to book from the live Neo calendar, and nudges overdue pets a second time.",
      steps: [["Reminders sent from Neo records", "Vello"], ["Online booking from the live Neo calendar", "Vello"], ["Overdue list for staff to call", "LBC console"]],
      inputs: { rem: [250, "Neo reminder volume, to confirm", "confirm"], lift: [5, "IDEXX reports fewer no-shows; unverified", "lbc"], rate: [21, "Front desk pay plus taxes", "lbc"] } }),
    mkWf(vet("vet_rx"), { scope: "later", start: 5, steps: [["Online store linked to Neo", "Vetsource, a listed Neo partner"], ["Refill approvals in one screen", "LBC console"]], inputs: { clients: [250, "Guess; to confirm", "confirm"] } }),
    mkWf(tplByKey("custom"), { title: "Seasonal campaigns", sub: "Flea and tick season, dental month and services clients don't use yet.", confidence: "Idea", scope: "later", start: 7, billable: true, model: "vet_mk",
      story: "Well-timed messages for flea and tick season and for services clients don't use yet, with a coupon that beats the online price.",
      today: ["No campaigns"], ai: ["Seasonal messages to the right pets", "Coupons with a link to buy"], steps: [["Segments built from Neo records", "Vello"], ["Campaigns drafted by LBC, approved by the practice", "LBC"]], safe: ["The practice approves every campaign before it goes out"],
      inputs: { n: [4, "Proposal", "lbc", "Campaigns a year", "n"], reach: [800, "Active clients, to confirm", "confirm", "Clients reached each time", "n"], conv: [3, "LBC estimate", "lbc", "Share who buy", "%"], sale: [60, "LBC estimate", "lbc", "Average sale", "$"], margin: [40, "To confirm", "confirm"] } }),
    mkWf(tplByKey("custom"), { title: "Estimates and payment plans", sub: "Not explored yet.", confidence: "Idea", scope: "out", start: 0, billable: false, model: "none", inputs: undefined,
      story: "Worth asking about: estimates for dental and surgery, and payment plans. CareCredit is a listed Neo partner.", today: [], ai: [], steps: [], safe: [] }),
  ];
  sw[5].inputs = [];
  sw[4].inputs = sw[4].inputs.filter(x => ["n", "reach", "conv", "sale", "margin"].includes(x.k));
  sw[4].inputs.find(x => x.k === "margin").label = "Margin on preventives";
  const sharp = {
    id: "sharp", name: "Sharp Animal Hospital", industry: "Veterinary clinic", location: "Phenix City, AL", software: "IDEXX Neo", pms: "Neo",
    owner: "You", contact: "Practice manager; Dr. Sharp decides", stage: "Pitching", health: "On track", healthNote: "",
    next: { text: "Get 30 days of call logs to confirm call volume", owner: "You", due: "2026-12-16" },
    settings: { realize: 70, countTime: true, start: "2027-01" }, fees: { oneTime: 500, perAuto: 500 }, workflows: sw,
    facts: [
      { text: "Family-owned, serving Phenix City for more than 35 years; formerly Caldwell Animal Hospital", kind: "public", src: "sharpanimalhospital.org" },
      { text: "Two doctors, Dr. Sharp and Dr. Patton; reviews often single out the front desk", kind: "public", src: "Google reviews" },
      { text: "Open 7:30 to 5 on weekdays and Saturday mornings; closed Sundays", kind: "public", src: "sharpanimalhospital.org" },
      { text: "New clients join by phone or a web form; there's no online booking", kind: "public", src: "sharpanimalhospital.org" },
      { text: "Runs IDEXX Neo, which includes AI-Assisted Notes", kind: "client", src: "Discovery call" },
      { text: "Phones peak at opening, at lunch and on Fridays", kind: "confirm", src: "James's role-play, 9 Dec" },
    ],
    items: [
      it("Call volume and hang-ups from 30 days of phone logs", { wf: sw[0].id, verify: true, ask: true, owner: "You", due: "2026-12-16" }),
      it("Which partner AI agent books into Neo and lets our console act on requests?", { wf: sw[0].id, verify: true, owner: "You" }),
      it("Is AI-Assisted Notes switched on, and have the doctors tried it?", { wf: sw[1].id, ask: true }),
      it("Do lab orders add charges automatically in Neo?", { wf: sw[1].id, verify: true }),
      it("Vello price, and whether the practice already has it", { wf: sw[2].id, verify: true, ask: true }),
      it("Margin on visits and on preventives", { ask: true }),
    ],
    log: [
      { d: "2026-12-08", who: "You", kind: "note", text: "Researched IDEXX Neo: AI-Assisted Notes and Vello cover most of the plan" },
      { d: "2026-12-09", who: "James", kind: "note", text: "Role-play with the practice manager: phones are the pain she feels first" },
      { d: "2026-12-10", who: "You", kind: "version", text: "Saved v1: first draft from the Neo research and role-play" },
    ], versions: [],
  };

  /* Tony's Auto Repair: live */
  const tw = [
    mkWf(auto("auto_appr"), { confidence: "Modeled", phase: "Live", start: 2,
      market: MK([
        A("Estimates by text in their shop system", "sw", "part", "yes", "Included in their plan", "Their system texts a total, with no photos and no approval item by item. That gap is what we built."),
      ], ["connect", "process", "run"], "2026-09-18"),
      story: "About three cars a day sat on a lift while Kayla chased customers who were at work and don't pick up unknown numbers. Now the mechanic's photos and the price go out by text, the customer approves or declines each item from their phone, and the mechanic gets back to work.",
      today: ["About 3 cars a day waited on a lift, 45 minutes each", "Voicemails and callbacks", "Customers doubted work they couldn't see"],
      steps: [["Status texts at each stage of the job", "Texting service, owned by the shop"], ["Approval page with photos, description and price per item", "LBC builds"], ["Mechanic and Kayla notified the moment a customer decides", "LBC builds"], ["Every approval and decline logged with a time", "Shop system API"]],
      inputs: { inc: [3.1, "Two-week baseline, October", "measured"], mins: [45, "Tony, discovery call", "client"], days: [5.5, "Tony, discovery call", "client"], rate: [140, "Tony, discovery call", "client"], rec: [50, "Success threshold agreed with Tony", "client"], jobs: [16, "Two-week baseline, October", "measured"], ticket: [300, "Shop average, to confirm", "confirm"] } }),
    mkWf(auto("auto_decl"), { start: 5, inputs: { def: [30, "Shop records, November: 14 in the first half", "measured"] } }),
  ];
  tw[0].metrics = [
    M("Cars waiting on a lift a day", "", 3.1, 1.5, "down", { "2026-11": 1.8, "2026-12": 1.3 }),
    M("Minutes lost each time", "min", 45, 25, "down", { "2026-11": 31, "2026-12": 26 }),
    M("Minutes from text to approval", "min", 150, 45, "down", { "2026-11": 42, "2026-12": 33 }),
    M("Extra work approved", "%", 52, 65, "up", { "2026-11": 61, "2026-12": 64 }),
  ];
  tw[0].measured = { "2026-11": { v: 2700 }, "2026-12": { v: 1450, partial: true, note: "1 to 11 Dec" } };
  tw[0].notes = "Measured value comes from the shop system: billed hours on cars that used to wait, plus approved extra work at 50% margin.";
  const tony = {
    id: "tony", name: "Tony's Auto Repair", industry: "Auto repair shop", location: "", software: "Shop management system with an API", pms: "the shop system",
    owner: "James", contact: "Tony (owner); his wife keeps the books", stage: "Live", health: "On track", healthNote: "",
    next: { text: "Agree with Tony to move declined-work follow-up from February to January", owner: "James", due: "2026-12-18" },
    settings: { realize: 80, countTime: false, start: "2026-10" }, fees: { oneTime: 500, perAuto: 500 }, workflows: tw,
    facts: [
      { text: "5 mechanics and one front desk person, Kayla", kind: "client", src: "Discovery call" },
      { text: "Mechanics already photograph problems on their phones", kind: "client", src: "Discovery call" },
      { text: "Labour rate is $140 an hour", kind: "client", src: "Discovery call" },
      { text: "Most customers drop off in the morning and ignore unknown numbers", kind: "client", src: "Discovery call" },
      { text: "Customers say yes faster when they can see the worn part", kind: "client", src: "Discovery call" },
    ],
    items: [
      it("Which shop management system, and does it have an API?", { wf: tw[0].id, verify: true, done: true, answer: "Yes; confirmed at kickoff" }),
      it("Who takes the photos and writes the descriptions?", { wf: tw[0].id, done: true, answer: "Mechanics take photos; Kayla writes the descriptions" }),
      it("Are prices standard enough to fill in automatically?", { wf: tw[0].id, done: true, answer: "No. Mechanics enter prices (see v2)" }),
      it("Texting consent wording, checked with the shop's lawyer", { wf: tw[0].id, verify: true, owner: "James", due: "2026-12-20" }),
      it("Average deferred job value from the shop system", { wf: tw[1].id, verify: true, ask: true, owner: "James" }),
    ],
    log: [
      { d: "2026-10-02", who: "James", kind: "version", text: "Saved v1: pitch for repair approvals by text" },
      { d: "2026-10-06", who: "James", kind: "status", text: "Stage changed from Proposal sent to Discovery: Tony signed" },
      { d: "2026-10-20", who: "James", kind: "milestone", text: "Baseline done: 3.1 cars a day waiting, 16 extra jobs recommended a week" },
      { d: "2026-10-28", who: "James", kind: "version", text: "Saved v2: automatic prices dropped; extra jobs a week 20 to 16 from the baseline" },
      { d: "2026-11-03", who: "James", kind: "status", text: "Repair approvals by text went live" },
      { d: "2026-11-24", who: "James", kind: "note", text: "14 deferred jobs in the first half of November; suggest moving follow-up to January" },
    ], versions: [],
  };

  /* Janet's Accounting: build, at risk */
  const jw = [
    mkWf(acct("acct_found"), { confidence: "Modeled", phase: "Live", start: 2,
      story: "Staff were already using free chatbots on client emails. Instead of a ban, all six now use an approved business AI plan, with a one-page policy and a note Janet can give clients who ask.",
      today: ["Free AI tools used on client work", "No policy", "No answer when clients asked about AI"],
      steps: [["Business AI plan for 6 people; free tools retired", "Subscription owned by the firm"], ["AI use policy for staff", "LBC drafted, Janet approved"], ["Client note on AI use", "LBC drafted, Janet approved"]],
      toolNote: "Business AI plan, 6 seats (price to confirm)", tool: 180,
      inputs: { staff: [6, "4 accountants and 2 admins", "client"], hrs: [2, "LBC estimate", "lbc"] } }),
    mkWf(acct("acct_intake"), { confidence: "Modeled", phase: "Build", start: 3,
      inputs: { sd: [400, "Janet's estimate; baseline due in January", "confirm"], od: [100, "Janet's estimate", "client"], rate: [28, "Admin pay plus taxes", "lbc"] } }),
    mkWf(acct("acct_missing"), { confidence: "Modeled", phase: "Build", start: 3,
      market: MK([
        A("Document requests in their client portal (vendor to confirm)", "sw", "most", "yes", "Already paid for", "Clients ignore the portal, so its requests go unread. We send reminders by email in Janet's voice and file what comes back."),
      ], ["connect", "process", "bundle"], "2026-11-20"),
      story: "Missing documents, like a December bank statement, are found weeks late and chased by hand, which drives 70-hour weeks from January to April. A checklist per client updates as files arrive, and reminders in the firm's own friendly voice do the chasing.",
      today: ["About 30 working days to a complete file", "The missing list lives in the accountants' heads", "70-hour weeks from January to April"],
      ai: ["About 9 working days to a complete file", "Reminders that list exactly what's missing", "Staff can pause reminders for any client"],
      inputs: { clients: [300, "Discovery call", "client"], chases: [4, "Janet's estimate", "confirm"], acc: [4, "Discovery call", "client"], peak: [10, "Target: 70-hour weeks down to 60", "lbc"] } }),
    mkWf(tplByKey("custom"), { title: "Client portal restructure", sub: "Upload slots for each required document.", confidence: "Idea", scope: "later", start: 11, model: "acct_portal",
      story: "Next season: upload slots for each required document in the portal, and a new-year message explaining why the portal is safer than email.",
      today: ["Clients mostly ignore the portal"], ai: ["Upload slots per required document"], steps: [["Required-document slots per client", "Portal vendor, to confirm"]], safe: [],
      inputs: { clients: [300, "Discovery call", "client", "Clients", "n"], adopt: [50, "LBC estimate", "lbc", "Clients who switch to the portal", "%"], mins: [60, "LBC estimate", "lbc", "Minutes saved per client a year", "min"], rate: [28, "Admin pay plus taxes", "lbc"] } }),
    mkWf(tplByKey("custom"), { title: "QuickBooks data extraction", sub: "Figures read from documents, checked, then entered.", confidence: "Idea", scope: "later", start: 12, model: "acct_qbo",
      story: "Next season: figures read from documents go into QuickBooks or the tax software, always checked by an accountant first.",
      today: ["Accountants key every figure"], ai: ["Figures extracted, then checked"], steps: [["Read documents", "LBC builds"], ["Send to QuickBooks Online", "QuickBooks API"]], safe: ["An accountant checks everything before it's used"],
      inputs: { docs: [6000, "LBC estimate", "lbc", "Documents keyed a year", "n"], min: [2, "LBC estimate", "lbc", "Minutes each", "min"], auto: [60, "LBC estimate", "lbc", "Share automated", "%"], rate: [60, "Accountant cost an hour", "lbc"] } }),
  ];
  jw[3].inputs = jw[3].inputs.filter(x => ["clients", "adopt", "mins", "rate"].includes(x.k));
  jw[4].inputs = jw[4].inputs.filter(x => ["docs", "min", "auto", "rate"].includes(x.k));
  jw[0].metrics = [M("Staff on approved AI tools", "", 0, 6, "up", { "2026-12": 6 })];
  jw[1].metrics = [M("Admin hours a week sorting email", "h", 22, 6, "down")];
  jw[2].metrics = [M("Chase emails and calls a week", "", 60, 20, "down"), M("Working days to a complete client file", "d", 30, 12, "down"), M("Accountant hours a week in tax season", "h", 70, 60, "down")];
  const janet = {
    id: "janet", name: "Janet's Accounting", industry: "Accounting firm", location: "Franklin", software: "QuickBooks Online; client portal (vendor to confirm)", pms: "QuickBooks",
    owner: "James", contact: "Janet (owner)", stage: "Build", health: "At risk", healthNote: "Email platform access still pending; tax season starts in January",
    next: { text: "Get admin access to the firm's email platform", owner: "James", due: "2026-12-10" },
    settings: { realize: 75, countTime: true, start: "2026-11" }, fees: { oneTime: 500, perAuto: 500 }, workflows: jw,
    facts: [
      { text: "4 accountants and 2 admins serving about 300 small-business clients", kind: "client", src: "Discovery call" },
      { text: "QuickBooks Online, plus a client portal that clients mostly ignore", kind: "client", src: "Discovery call" },
      { text: "Documents arrive by email as photos, PDFs and scans of paper", kind: "client", src: "Discovery call" },
      { text: "70-hour weeks from January to April", kind: "client", src: "Discovery call" },
      { text: "Some clients have been with the firm for 20 years, so reminders must sound friendly", kind: "client", src: "Discovery call" },
    ],
    items: [
      it("Email platform: Microsoft 365 or Google Workspace?", { wf: jw[1].id, verify: true, ask: true, owner: "James", due: "2026-12-10" }),
      it("Where client folders are stored", { wf: jw[1].id, ask: true, owner: "James" }),
      it("Client portal vendor and how it connects", { wf: jw[3].id, verify: true }),
      it("Required-document list for each type of client", { wf: jw[2].id, ask: true, owner: "Janet", due: "2026-12-19" }),
      it("Who approves the reminder wording?", { wf: jw[2].id, ask: true }),
      it("Are email sorting and reminders one automation or two?", { done: true, answer: "Two automations, $1,000 a month (see v2)" }),
      it("AI plan terms: training on data, seats, price", { wf: jw[0].id, verify: true }),
      it("Data-security duties for tax preparers, such as a written security plan", { verify: true, owner: "James" }),
    ],
    log: [
      { d: "2026-11-10", who: "James", kind: "version", text: "Saved v1: AI foundation and email intake" },
      { d: "2026-11-14", who: "James", kind: "status", text: "Stage changed from Proposal sent to Discovery" },
      { d: "2026-11-25", who: "James", kind: "version", text: "Saved v2: Team plan instead of Enterprise; reminders billed as their own automation" },
      { d: "2026-12-02", who: "James", kind: "status", text: "Secure AI foundation went live: 6 of 6 staff on the approved plan" },
      { d: "2026-12-09", who: "James", kind: "status", text: "Health changed from On track to At risk: email platform access still pending" },
    ], versions: [],
  };

  const clients = [sharp, tony, janet];
  clients.forEach(c => { c.updated = c.log[c.log.length - 1].d; });
  /* plan versions */
  const snap = c => JSON.stringify(planOf(c));
  sharp.versions = [{ v: 1, d: "2026-12-10", who: "You", note: "First draft from the Neo research and role-play", snap: snap(sharp) }];
  const t1 = clone(tony); const a1 = t1.workflows[0];
  a1.inputs.find(x => x.k === "jobs").v = 20; a1.inputs.find(x => x.k === "inc").v = 3;
  a1.steps.splice(2, 0, ["Prices filled in from the shop's price list", "Shop system"]); t1.workflows[1].start = 4;
  tony.versions = [{ v: 1, d: "2026-10-02", who: "James", note: "Pitch: repair approvals by text", snap: snap(t1) },
    { v: 2, d: "2026-10-28", who: "James", note: "Automatic prices dropped; extra jobs a week 20 to 16 from the baseline", snap: snap(tony) }];
  const j1 = clone(janet); j1.workflows[0].tool = 400; j1.workflows[2].billable = false;
  janet.versions = [{ v: 1, d: "2026-11-10", who: "James", note: "Proposal: AI foundation and email intake", snap: snap(j1) },
    { v: 2, d: "2026-11-25", who: "James", note: "Team plan instead of Enterprise; reminders billed as their own automation", snap: snap(janet) }];
  return { clients };
}
