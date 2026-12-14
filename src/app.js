/* Client Mind POC v2: calculations, views and events. */

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const uid = () => Math.random().toString(36).slice(2, 9);
const sgn = x => (x < 0 ? "−" : "");
const usd = x => sgn(Math.round(x)) + "$" + Math.round(Math.abs(x)).toLocaleString("en-US");
const est = x => { const a = Math.abs(x), v = a >= 10000 ? Math.round(a / 100) * 100 : a >= 1000 ? Math.round(a / 10) * 10 : Math.round(a); return (v === 0 ? "" : sgn(x)) + "$" + v.toLocaleString("en-US"); };
const hours = h => { const v = h >= 1000 ? Math.round(h / 10) * 10 : Math.round(h); return v.toLocaleString("en-US") + (v === 1 ? " hour" : " hours"); };
const plural = (n, a, b) => n + " " + (n === 1 ? a : (b || a + "s"));
const ym = s => { const [y, m] = s.split("-").map(Number); return y * 12 + m - 1; };
const ymStr = n => Math.floor(n / 12) + "-" + String((n % 12) + 1).padStart(2, "0");
const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MNL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const mShort = k => { const n = ym(k); return MN[n % 12] + " " + String(Math.floor(n / 12)).slice(2); };
const mLong = k => { const n = ym(k); return MNL[n % 12] + " " + Math.floor(n / 12); };
const monthOf = (c, m) => ymStr(ym(c.settings.start) + m - 1);
const planMonthLabel = (start, m) => (m > 0 ? mLong(ymStr(ym(start) + m - 1)) : "Not scheduled");
const curMonth = c => ym(TODAY.slice(0, 7)) - ym(c.settings.start) + 1;
const toUTC = d => { const [y, m, dd] = d.split("-").map(Number); return Date.UTC(y, m - 1, dd); };
const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
const dShort = d => { if (!d) return ""; const [y, m, dd] = d.split("-").map(Number); return MN[m - 1] + " " + dd + (y !== 2026 ? ", " + y : ""); };
const fmtIn = x => x.unit === "$" ? usd(x.v) : x.unit === "%" ? x.v + "%" : x.v + (UNIT[x.unit] ? " " + UNIT[x.unit] : "");

/* ---------- state ---------- */
/* Hosted (dist/index.html): CM_CONFIG is set by the build and data lives in Supabase (cloud.js).
   Offline demo (client-mind-poc.html): data lives in this browser's localStorage. */
const CFG = window.CM_CONFIG || null;
const CLOUD = CFG && window.supabase ? { sb: window.supabase.createClient(CFG.url, CFG.key), user: null, staff: null, ready: false, saved: {}, err: "", t: null, busy: false, again: false } : null;
const migrate = d => { (d.clients || []).forEach(c => c.workflows.forEach(w => { if (!w.market) w.market = MARKET[w.tpl] ? MARKET[w.tpl]() : { alts: [], edge: [], checked: "" }; })); return d; };
let S = null;
if (CLOUD) S = { clients: [] };
else {
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
  if (S && S.clients) migrate(S);
  if (!S || !Array.isArray(S.clients)) S = seed();
}
const UI = { sort: { k: "attention", dir: 1 }, filter: "all", q: "", edit: null, cmp: {}, flows: {}, timer: null, undo: null, savedAt: null, rt: null, lastRoute: "", drawer: false, ctlOpen: {}, goMoat: false, wake: null };
function save() {
  if (CLOUD) { cloudQueue(); return; }
  try { localStorage.setItem(KEY, JSON.stringify(S)); UI.savedAt = new Date(); } catch (e) { UI.savedAt = null; }
  showSaved();
}
const showSaved = () => { const el = $("#saved"); if (el) { el.textContent = savedText(); el.className = savedCls(); } };
const savedCls = () => CLOUD && CLOUD.err ? "shrink-0 whitespace-nowrap text-xs font-medium text-bad" : "hidden shrink-0 whitespace-nowrap text-xs text-faint lg:inline";
const savedText = () => CLOUD && CLOUD.err ? "Not saved, retrying" : CLOUD && (CLOUD.t || CLOUD.busy) ? "Saving…" : UI.savedAt ? "Saved " + UI.savedAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : CLOUD ? "All changes saved" : "Saved in this browser";
const later = f => { clearTimeout(UI.rt); UI.rt = setTimeout(f, 0); };
const client = id => S.clients.find(c => c.id === id);
const addLog = (c, kind, text) => c.log.push({ d: TODAY, who: ME, kind, text });
function commit(c, fn, opt) {
  opt = opt || {};
  if (opt.undo) UI.undo = JSON.stringify(S);
  fn();
  if (c) { c.updated = TODAY; if (opt.log) addLog(c, opt.log[0], opt.log[1]); }
  save();
  if (opt.toast) toast(opt.toast, !!opt.undo);
  if (opt.render !== false) later(render);
}

/* ---------- calculations ---------- */
function wfLines(w) {
  const f = MODELS[w.model]; if (!f) return [];
  const i = {}; w.inputs.forEach(x => { i[x.k] = +x.v || 0; });
  try { return f(i).map(l => Object.assign({}, l, { amt: isFinite(l.amt) ? l.amt : 0, hrs: isFinite(l.hrs) ? l.hrs : 0 })); } catch (e) { return []; }
}
function wfVal(w, R) {
  const L = wfLines(w);
  const s = t => L.filter(l => l.type === t).reduce((a, l) => a + l.amt, 0);
  return { lines: L, cash: s("cash") * R, time: s("time") * R, hrs: L.reduce((a, l) => a + (l.hrs || 0), 0) * R };
}
const planWs = c => c.workflows.filter(w => w.scope === "plan" && w.start > 0 && w.model !== "none");
const laterWs = c => c.workflows.filter(w => w.scope === "later");
const ramp = (w, m) => (m < w.start ? 0 : Math.min(1, (m - w.start + 1) / 2));
function series(c, ws, countTime) {
  const R = c.settings.realize / 100, vals = ws.map(w => [w, wfVal(w, R)]), out = [];
  for (let m = 0; m <= 36; m++) {
    let cash = 0, time = 0, tools = 0, lbc = m === 0 ? +c.fees.oneTime || 0 : 0;
    if (m > 0) vals.forEach(([w, v]) => {
      const r = ramp(w, m); cash += v.cash * r / 12; time += v.time * r / 12;
      if (m >= w.start) { tools += +w.tool || 0; if (w.billable) lbc += +c.fees.perAuto || 0; }
    });
    const benefit = cash + (countTime ? time : 0);
    out.push({ cash, time, tools, lbc, benefit, cost: tools + lbc, net: benefit - tools - lbc });
  }
  return out;
}
function payback(s) { let cum = 0, last = -1; s.forEach((x, i) => { cum += x.net; if (cum < 0) last = i; }); return cum < 0 ? null : last + 1; }
function summary(c, ws) {
  ws = ws || planWs(c);
  const ct = !!c.settings.countTime, s = series(c, ws, ct), cs = ct ? series(c, ws, false) : s;
  const y1 = s.slice(0, 13), t = k => y1.reduce((a, x) => a + x[k], 0);
  const R = c.settings.realize / 100, full = ws.map(w => wfVal(w, R));
  const net1 = t("net"), cost1 = t("cost");
  return {
    ws, s, ct, net1, cost1, cash1: t("cash"), time1: t("time"), tools1: t("tools"), lbc1: t("lbc"), benefit1: t("benefit"),
    net3: s.reduce((a, x) => a + x.net, 0), pb: payback(s),
    cashNet1: cs.slice(0, 13).reduce((a, x) => a + x.net, 0), cashPb: payback(cs),
    cashYr: full.reduce((a, v) => a + v.cash, 0), timeYr: full.reduce((a, v) => a + v.time, 0), hrsYr: full.reduce((a, v) => a + v.hrs, 0),
    ret: cost1 > 0 ? t("benefit") / cost1 : null,
    m1Cost: s[1] ? s[1].cost : 0,
    fullCost: ws.reduce((a, w) => a + (+w.tool || 0) + (w.billable ? +c.fees.perAuto || 0 : 0), 0),
    lastStart: ws.reduce((a, w) => Math.max(a, w.start), 0),
  };
}
const fullMRR = c => planWs(c).filter(w => w.billable).length * (+c.fees.perAuto || 0);
const signedMRR = c => ENGAGED.includes(c.stage) ? planWs(c).filter(w => w.billable && ["Build", "Pilot", "Live"].includes(w.phase)).length * (+c.fees.perAuto || 0) : 0;
function measuredByMonth(c) {
  const o = {};
  c.workflows.forEach(w => Object.entries(w.measured || {}).forEach(([k, x]) => {
    if (x == null || x.v === "" || x.v == null) return;
    o[k] = o[k] || { v: 0, partial: false, note: "" }; o[k].v += +x.v || 0;
    if (x.partial) { o[k].partial = true; o[k].note = x.note || ""; }
  }));
  return o;
}
function results(c) {
  const meas = measuredByMonth(c), s = summary(c).s; let mv = 0, pv = 0, months = 0, partial = null;
  Object.entries(meas).sort().forEach(([k, x]) => {
    const m = ym(k) - ym(c.settings.start) + 1;
    if (x.partial) { partial = { k, v: x.v, note: x.note }; return; }
    mv += x.v; pv += m >= 1 && m <= 36 ? s[m].benefit : 0; months++;
  });
  return { mv, pv, months, partial, ratio: months && pv > 0 ? mv / pv : null };
}
function metricState(m) {
  const ks = Object.keys(m.act || {}).filter(k => m.act[k] !== "" && m.act[k] != null).sort();
  if (!ks.length) return { lat: null };
  const lat = +m.act[ks[ks.length - 1]], on = m.better === "down" ? lat <= m.target : lat >= m.target;
  let p = m.base === m.target ? (on ? 1 : 0) : (lat - m.base) / (m.target - m.base);
  return { lat, on, p: Math.max(0, Math.min(1, p)), month: ks[ks.length - 1] };
}
function metricsSummary(ws) {
  let n = 0, on = 0, data = 0;
  ws.forEach(w => w.metrics.forEach(m => { n++; const st = metricState(m); if (st.lat !== null) { data++; if (st.on) on++; } }));
  return { n, on, data };
}
/* market check: how hard is this to get elsewhere? */
const mkt = w => w.market || (w.market = { alts: [], edge: [], checked: "" });
const pmsFill = (c, t) => String(t || "").replace(/\{pms\}/g, c.pms || "their software");
function moat(w) {
  const m = mkt(w);
  if (!m.alts.length && !m.checked) return { score: null, band: "Not checked", lines: [] };
  const lines = []; let sc = 100, top = null, own = null, op = 0;
  m.alts.forEach(a => { if (!top || COVER[a.covers][1] > COVER[top.covers][1]) top = a; });
  if (top) { sc -= COVER[top.covers][1]; lines.push([`${top.name || "An alternative"} ${COVER[top.covers][0].toLowerCase()}`, -COVER[top.covers][1]]); }
  m.alts.forEach(a => { const p = Math.round(OWNED[a.owned][1] * (a.covers === "part" ? 0.5 : 1)); if (p > op) { op = p; own = a; } });
  if (own) { sc -= op; lines.push([own.owned === "yes" ? "They already have it" : "They might already have it", -op]); }
  const e = Math.min(40, m.edge.length * 10); if (e) { sc += e; lines.push([`What LBC adds (${m.edge.length} of ${Object.keys(EDGE).length})`, e]); }
  sc = Math.max(0, Math.min(100, sc));
  return { score: sc, band: sc >= 80 ? "Strong" : sc >= 55 ? "Fair" : sc >= 35 ? "Thin" : "Exposed", lines, top, own };
}
const MOAT_TIP = { Strong: "Hard to get elsewhere. Lead with it.", Fair: "Products overlap. Lead with what we add.", Thin: "A product does most of this. Find out what they own before pitching it.", Exposed: "They can buy this, or already have it. Recommend the product; don't bill it as an automation.", "Not checked": "Look for products that already do this before the pitch." };
const dupRisk = w => mkt(w).alts.filter(a => a.owned !== "no" && a.covers !== "part");
const defaultTab = c => (PITCH.includes(c.stage) ? "proposal" : "delivery");
function attention(c) {
  const a = [], go = t => `#/c/${c.id}/${t}`;
  if (c.health !== "On track") a.push({ sev: c.health === "Off track" ? 3 : 2, text: c.health + (c.healthNote ? ": " + c.healthNote : ""), href: go("delivery") });
  if (c.next && c.next.due && c.next.due < TODAY) a.push({ sev: 2, text: `Next step ${plural(daysBetween(c.next.due, TODAY), "day")} overdue: ${c.next.text}`, href: go(defaultTab(c)) });
  const r = results(c);
  if (r.ratio !== null && r.ratio < 0.85) a.push({ sev: 2, text: `Measured value is ${Math.round(r.ratio * 100)}% of plan`, href: go("delivery") });
  c.workflows.filter(w => w.phase === "Live").forEach(w => w.metrics.forEach(m => { const st = metricState(m); if (st.lat !== null && !st.on && st.p < 0.5) a.push({ sev: 1, text: `${m.name} is behind target (${w.title})`, href: `#/c/${c.id}/w/${w.id}` }); }));
  const blocking = c.items.filter(i => { if (i.done || !i.verify) return false; const w = c.workflows.find(x => x.id === i.wf); return !w || (w.scope === "plan" && w.phase !== "Live"); });
  if (blocking.length) a.push({ sev: 1, text: `${plural(blocking.length, "item")} to verify before building`, href: go("items") });
  const dup = c.workflows.filter(w => w.scope === "plan" && w.phase !== "Live" && dupRisk(w).length);
  if (dup.length) a.push({ sev: dup.some(w => dupRisk(w).some(x => x.owned === "yes")) ? 2 : 1, text: `May already have a product for ${dup.map(w => w.title).join(", ")}`, href: `#/c/${c.id}/w/${dup[0].id}` });
  if (PITCH.includes(c.stage)) { const un = c.workflows.filter(w => w.scope === "plan" && !mkt(w).checked); if (un.length) a.push({ sev: 1, text: `${plural(un.length, "workflow")} not checked against existing products`, href: `#/c/${c.id}/w/${un[0].id}` }); }
  const ch = unsaved(c); if (ch.length) a.push({ sev: 1, text: `${plural(ch.length, "plan change")} not saved as a version`, href: go("history") });
  if (c.updated && daysBetween(c.updated, TODAY) >= 14) a.push({ sev: 1, text: `No activity for ${daysBetween(c.updated, TODAY)} days`, href: go(defaultTab(c)) });
  return a.sort((x, y) => y.sev - x.sev);
}

/* ---------- plan versions ---------- */
function planOf(c) {
  return {
    fees: clone(c.fees), settings: clone(c.settings),
    workflows: c.workflows.map(w => {
      const x = clone(w); delete x.measured; delete x.phase; delete x.notes; delete x.market;
      x.metrics = x.metrics.map(m => ({ id: m.id, name: m.name, unit: m.unit, base: m.base, target: m.target, better: m.better }));
      return x;
    }),
  };
}
const lastVersion = c => c.versions[c.versions.length - 1];
function diffPlans(a, b) {
  const rows = [], add = (area, what, was, now) => rows.push([area, what, String(was), String(now)]);
  if (+a.fees.oneTime !== +b.fees.oneTime) add("Fees", "One-time fee", usd(a.fees.oneTime), usd(b.fees.oneTime));
  if (+a.fees.perAuto !== +b.fees.perAuto) add("Fees", "Monthly fee per automation", usd(a.fees.perAuto), usd(b.fees.perAuto));
  if (+a.settings.realize !== +b.settings.realize) add("Assumptions", "Share of value realized", a.settings.realize + "%", b.settings.realize + "%");
  if (!!a.settings.countTime !== !!b.settings.countTime) add("Assumptions", "Freed time counted as money", a.settings.countTime ? "Yes" : "No", b.settings.countTime ? "Yes" : "No");
  if (a.settings.start !== b.settings.start) add("Assumptions", "Plan starts", mLong(a.settings.start), mLong(b.settings.start));
  const am = new Map(a.workflows.map(w => [w.id, w]));
  b.workflows.forEach(w => {
    const o = am.get(w.id);
    if (!o) { add(w.title, "Workflow", "None", "Added"); return; }
    am.delete(w.id);
    if (o.title !== w.title) add(w.title, "Name", o.title, w.title);
    if (o.scope !== w.scope) add(w.title, "Scope", SCOPE[o.scope], SCOPE[w.scope]);
    if (o.confidence !== w.confidence) add(w.title, "Confidence", o.confidence, w.confidence);
    if (+o.start !== +w.start) add(w.title, "Goes live", planMonthLabel(a.settings.start, o.start), planMonthLabel(b.settings.start, w.start));
    if (!!o.billable !== !!w.billable) add(w.title, "Billed as an LBC automation", o.billable ? "Yes" : "No", w.billable ? "Yes" : "No");
    if (+o.tool !== +w.tool) add(w.title, "Client tools a month", usd(o.tool), usd(w.tool));
    const txt = x => JSON.stringify([x.sub, x.story, x.today, x.ai, x.steps, x.safe]);
    if (txt(o) !== txt(w)) add(w.title, "Story and steps", "Edited", "Edited");
    const oi = new Map(o.inputs.map(x => [x.k, x]));
    w.inputs.forEach(x => { const p = oi.get(x.k); if (!p) add(w.title, x.label, "None", fmtIn(x)); else if (+p.v !== +x.v) add(w.title, x.label, fmtIn(p), fmtIn(x)); oi.delete(x.k); });
    oi.forEach(x => add(w.title, x.label, fmtIn(x), "Removed"));
    const om = new Map(o.metrics.map(m => [m.id, m]));
    w.metrics.forEach(m => { const p = om.get(m.id); if (!p) add(w.title, "Metric: " + m.name, "None", `${m.base} to ${m.target}`); else if (p.base !== m.base || p.target !== m.target) add(w.title, "Metric: " + m.name, `${p.base} to ${p.target}`, `${m.base} to ${m.target}`); om.delete(m.id); });
    om.forEach(m => add(w.title, "Metric: " + m.name, `${m.base} to ${m.target}`, "Removed"));
  });
  am.forEach(w => add(w.title, "Workflow", "Present", "Removed"));
  return rows;
}
function unsaved(c) { const v = lastVersion(c); return v ? diffPlans(JSON.parse(v.snap), planOf(c)) : []; }
const withPlan = (c, p) => Object.assign({}, c, p);

/* ---------- routing ---------- */
function route() {
  const h = location.hash.replace(/^#\/?/, "").split("/");
  if (h[0] === "present" && client(h[1])) return { present: true, c: client(h[1]), n: +h[2] || 0 };
  if (h[0] === "c" && client(h[1])) {
    const c = client(h[1]);
    if (h[2] === "w") { const w = c.workflows.find(x => x.id === h[3]); if (w) return { c, w, tab: "w" }; }
    const tab = ["proposal", "delivery", "history", "items"].includes(h[2]) ? h[2] : defaultTab(c);
    return { c, tab };
  }
  return { tab: "portfolio" };
}
const go = h => { location.hash = h; };
window.addEventListener("hashchange", () => {
  UI.edit = null; UI.drawer = false; render(); window.scrollTo(0, 0);
  if (UI.goMoat) { UI.goMoat = false; const x = $("#moat"); if (x) x.scrollIntoView({ block: "start" }); }
});

/* ---------- small components ---------- */
const HC = { "On track": "bg-good-bg text-good", "At risk": "bg-warn-bg text-warn", "Off track": "bg-bad-bg text-bad" };
const HD = { "On track": "bg-good", "At risk": "bg-warn", "Off track": "bg-bad" };
const healthChip = h => `<span class="chip ${HC[h]}"><span class="size-1.5 rounded-full ${HD[h]}"></span>${esc(h)}</span>`;
const PC = { Live: "bg-good-bg text-good", Build: "bg-sunken text-ink", Pilot: "bg-sunken text-ink", Discovery: "bg-sunken text-ink", Paused: "bg-warn-bg text-warn", "Not started": "border border-line text-muted" };
const phaseChip = p => `<span class="chip ${PC[p] || "bg-sunken text-muted"}">${esc(p)}</span>`;
const CC = { Modeled: "bg-sunken text-ink", Estimate: "bg-sunken text-muted", Idea: "border border-dashed border-line-strong text-muted" };
const confChip = x => `<span class="chip ${CC[x]}">${esc(x)}</span>`;
const KC = { client: "bg-sunken text-plum", public: "bg-sunken text-plum", measured: "bg-good-bg text-good", lbc: "bg-sunken text-muted", confirm: "bg-warn-bg text-warn" };
const kindChip = (k, pres) => pres
  ? `<span class="chip ${k === "confirm" ? "text-coral" : "text-night-muted"} border border-night-line">${esc(KIND[k][1])}</span>`
  : `<span class="chip ${KC[k] || KC.lbc}">${esc(KIND[k] ? KIND[k][0] : k)}</span>`;
const MC = { Strong: "bg-good-bg text-good", Fair: "bg-sunken text-ink", Thin: "bg-warn-bg text-warn", Exposed: "bg-bad-bg text-bad", "Not checked": "border border-dashed border-line-strong text-muted" };
const moatChip = r => `<span class="chip whitespace-nowrap ${MC[r.band]}" title="${esc(MOAT_TIP[r.band])}">${r.score === null ? "Not checked" : `<span class="num font-semibold">${r.score}</span> ${r.band}`}</span>`;
const opt = (v, cur, label) => `<option value="${esc(v)}" ${String(v) === String(cur) ? "selected" : ""}>${esc(label ?? v)}</option>`;
function monthSelect(c, val, attrs, short) {
  let o = opt(0, val, short ? "Not set" : "Not scheduled");
  for (let m = 1; m <= 24; m++) o += opt(m, val, (short ? mShort : mLong)(monthOf(c, m)));
  return `<select class="field${short ? " text-sm" : ""}" ${attrs}>${o}</select>`;
}
function logo(size) {
  return `<img src="__LBC_MARK__" alt="" class="${size || "h-9 w-auto"}">`;
}
const stat = (label, value, note, extra) => `<div class="min-w-0 ${extra || ""}"><dt class="text-xs font-medium text-muted">${label}</dt><dd class="num mt-1 text-xl font-semibold tracking-tight">${value}</dd>${note ? `<dd class="mt-0.5 text-xs text-muted">${note}</dd>` : ""}</div>`;
const empty = t => `<p class="py-6 text-sm text-muted">${t}</p>`;

/* ---------- process timeline ---------- */
function layF(src, c) {
  const pms = c.pms || "the practice software";
  const steps = src.map(s => s.map(v => (typeof v === "string" ? v.replaceAll("{pms}", pms) : v)));
  const th = {}; let end = 0;
  steps.forEach((s, k) => { const pe = th[s[4]] ?? 0; s.ws = pe; s.s = pe + s[5]; s.e = s.s + s[3] / 60; s.same = k > 0 && steps[k - 1][4] === s[4]; th[s[4]] = s.e; end = Math.max(end, s.e); });
  return { steps, end };
}
function race(F, c, dark, id) {
  const T = layF(F.T, c), A = layF(F.A, c), g = T.steps[F.mile[0]].e - A.steps[F.mile[1]].e;
  UI.flows[id] = { F, T, A };
  const pc = h => (h / F.axis * 100).toFixed(3) + "%";
  const lane = (P, ai, mi) => P.steps.map((s, k) => {
    const blk = ai ? (s[6] ? (dark ? "border-[1.5px] border-rose" : "border-[1.5px] border-accent") : "bg-brand") : (dark ? "bg-night-muted/70" : "bg-faint");
    const wait = dark ? "border-night-line" : "border-line-strong";
    const lab = s[7] || (s[3] < 1 ? Math.round(s[3] * 60) + " sec" : s[3] + " min");
    const right = s.e / F.axis > 0.8;
    return `<div class="grid grid-cols-1 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] border-b ${dark ? "border-night-line" : "border-line"}">
      <div class="min-w-0 pt-1.5 sm:py-1.5 sm:pr-4"><div class="truncate text-[0.875rem] leading-[1.35]">${esc(s[0])}</div><div class="truncate text-[0.75rem] leading-[1.35] ${dark ? "text-night-muted" : "text-muted"}">${esc(s[1])}, ${esc(s[2])}</div></div>
      <div class="rt relative h-[2.8rem]">
        ${s[5] > 0 ? `<div class="absolute top-[1.4rem] border-t border-dashed ${wait}" style="left:${pc(s.ws)};width:${pc(s.s - s.ws)}"></div>` : ""}
        ${s.same ? `<div class="absolute -top-[1.4rem] hidden h-[2.8rem] border-l border-dashed sm:block ${wait}" style="left:${pc(s.ws)}"></div>` : ""}
        <div class="rb absolute top-[1rem] h-[0.8rem] rounded-sm transition-opacity ${blk}" data-s="${s.s}" style="left:${pc(s.s)};width:max(5px,${pc(s.e - s.s)})"></div>
        ${k === mi ? `<div class="absolute top-[0.87rem] size-[1.07rem] -translate-x-1/2 rounded-full border-2 ${dark ? "border-night bg-rose" : "border-card bg-accent"}" style="left:${pc(s.e)}" role="img" aria-label="Same event in both lanes"></div>` : ""}
        <div class="num absolute top-[0.8rem] whitespace-nowrap text-[0.75rem] ${dark ? "text-night-muted" : "text-muted"}" style="${right ? `right:calc(100% - ${pc(s.s)} + 0.5rem)` : `left:calc(${pc(s.e)} + 0.67rem)`}">${esc(lab)}</div>
      </div></div>`;
  }).join("");
  const head = (t, extra) => `<div class="mb-1 mt-5 flex items-baseline justify-between gap-4"><div class="text-sm font-semibold">${t}</div>${extra || ""}</div>`;
  const ticks = `<div class="grid grid-cols-1 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]"><div class="order-2 pt-2 text-[0.75rem] sm:order-none ${dark ? "text-night-muted" : "text-muted"}">Bars are work; dashes are waiting. Outlined steps are built by LBC or need a person's approval. A dot marks the same event in both lanes.</div><div class="relative h-6">${F.ticks.map((t, i) => `<span class="num absolute top-2 text-[0.75rem] ${dark ? "text-night-muted" : "text-muted"}" style="left:${pc(t[0])};transform:translateX(${i === F.ticks.length - 1 ? "-100%" : i ? "-50%" : "0"})">${esc(t[1])}</span>`).join("")}</div></div>`;
  return `<div data-race="${id}">
    <div class="flex flex-wrap items-center gap-3"><span class="num text-sm ${dark ? "text-night-muted" : "text-muted"}" id="${id}-clock">${esc(F.clock(T.end))}</span><span class="flex-1"></span>
      <button class="btn btn-sm ${dark ? "border-night-line bg-night-2 text-night-ink hover:bg-night-line" : ""}" data-act="run" data-id="${id}">${esc(F.run)}</button></div>
    ${head("Today")}
    <div class="relative">${lane(T, false, F.mile[0])}<div id="${id}-ph1" class="pointer-events-none absolute inset-y-0 hidden w-px ${dark ? "bg-night-ink" : "bg-ink"}"></div></div>
    ${head(esc(F.aiTitle), `<div id="${id}-stamp" class="text-gradient text-base font-semibold tracking-tight">${esc(F.stamp(g))}</div>`)}
    <div class="relative">${lane(A, true, F.mile[1])}<div id="${id}-ph2" class="pointer-events-none absolute inset-y-0 hidden w-px ${dark ? "bg-night-ink" : "bg-ink"}"></div></div>
    ${ticks}</div>`;
}
function stopRun() { if (UI.timer) { clearInterval(UI.timer); UI.timer = null; } }
function runFlow(id) {
  stopRun();
  const fl = UI.flows[id], root = document.querySelector(`[data-race="${id}"]`); if (!fl || !root) return;
  const { F, T } = fl, blocks = [...root.querySelectorAll(".rb")], ph = [$(`#${id}-ph1`), $(`#${id}-ph2`)], stamp = $(`#${id}-stamp`), clock = $(`#${id}-clock`);
  blocks.forEach(b => { b.style.opacity = 0.18; }); stamp.style.visibility = "hidden";
  ph.forEach(p => p.classList.remove("hidden"));
  const t0 = performance.now(), dur = 7000, lim = Math.min(T.end * 1.02, F.axis);
  UI.timer = setInterval(() => {
    const f = Math.min((performance.now() - t0) / dur, 1), x = f * lim;
    const tr = root.querySelector(".rt"); if (tr) ph.forEach(p => { p.style.left = (tr.offsetLeft + tr.offsetWidth * x / F.axis).toFixed(1) + "px"; });
    clock.textContent = F.clock(Math.min(x, T.end));
    blocks.forEach(b => { if (+b.dataset.s <= x) b.style.opacity = 1; });
    if (f >= 1) { stopRun(); stamp.style.visibility = "visible"; ph.forEach(p => p.classList.add("hidden")); }
  }, 40);
}

/* ---------- roadmap ---------- */
function gantt(c, ws, dark) {
  if (!ws.length) return empty("Nothing scheduled yet.");
  const N = 12, cols = `grid-template-columns:minmax(9rem,15rem) repeat(${N},minmax(0,1fr))`;
  const line = dark ? "border-night-line" : "border-line", mut = dark ? "text-night-muted" : "text-muted";
  // Between sm and md, label every other month so the names aren't clipped to one letter.
  const months = [...Array(N)].map((_, i) => { const k = monthOf(c, i + 1), n = ym(k); return `<div class="num overflow-hidden whitespace-nowrap border-l ${line} px-1 pb-1 text-[0.75rem] ${mut} ${i % 2 ? "max-md:text-transparent" : ""}" aria-label="${mLong(k)}">${MN[n % 12]}</div>`; }).join("");
  const bars = (w, h, top) => {
    const later = w.scope !== "plan", st = w.start;
    if (!(st >= 1 && st <= N)) return `<div class="absolute ${top} text-xs ${mut}">${st > N ? "Starts " + esc(mLong(monthOf(c, st))) : "Not scheduled"}</div>`;
    let b = "";
    if (st >= 2) b += `<div class="absolute ${top} ${h} rounded-sm border ${dark ? "border-rose" : "border-accent"}" style="left:${(st - 2) / N * 100}%;width:${100 / N}%" aria-label="LBC setup"></div>`;
    return b + `<div class="absolute ${top} ${h} rounded-sm ${later ? (dark ? "bg-night-muted/40" : "bg-line-strong") : "bg-brand"}" style="left:${(st - 1) / N * 100}%;right:0" aria-label="Live"></div>`;
  };
  const rows = ws.map(w => {
    const later = w.scope !== "plan";
    return `<div class="contents"><div class="truncate border-t ${line} py-2 pr-3 text-[0.875rem] ${later ? mut : ""}">${esc(w.title)}${later ? " (later)" : ""}</div><div class="relative h-[2.27rem] border-t ${line}" style="grid-column:span ${N}">${[...Array(N - 1)].map((_, i) => `<div class="absolute inset-y-0 border-l ${line}" style="left:${(i + 1) / N * 100}%"></div>`).join("")}${bars(w, "h-[0.8rem]", "top-[0.73rem]")}</div></div>`;
  }).join("");
  // Phones: one row per workflow with a full-width bar under its name.
  const when = w => { const st = w.start; if (!(st >= 1)) return "Not scheduled"; return (st >= 2 ? `Setup ${mShort(monthOf(c, st - 1))}, live ` : "Live ") + mShort(monthOf(c, st)); };
  const list = `<ul class="space-y-4 sm:hidden">${ws.map(w => `<li><div class="flex items-baseline justify-between gap-3 text-[0.875rem]"><span class="min-w-0 ${w.scope !== "plan" ? mut : "font-medium"}">${esc(w.title)}${w.scope !== "plan" ? " (later)" : ""}</span><span class="num shrink-0 text-xs ${mut}">${when(w)}</span></div><div class="relative mt-1.5 h-3 rounded-sm ${dark ? "bg-night-line/60" : "bg-sunken"}">${w.start >= 1 && w.start <= N ? bars(w, "h-3", "top-0") : ""}</div></li>`).join("")}
    <li class="num flex justify-between text-[0.75rem] ${mut}"><span>${mShort(monthOf(c, 1))}</span><span>${mShort(monthOf(c, Math.round(N / 2) + 1))}</span><span>${mShort(monthOf(c, N))}</span></li></ul>`;
  const y0 = Math.floor(ym(monthOf(c, 1)) / 12), y1 = Math.floor(ym(monthOf(c, N)) / 12);
  return `${list}<div class="hidden sm:grid" style="${cols}"><div class="num pb-1 text-[0.75rem] ${mut}">${y0 === y1 ? y0 : y0 + " to " + y1}</div>${months}${rows}</div>
  <div class="mt-2 flex gap-5 text-xs ${mut}"><span class="flex items-center gap-1.5"><span class="h-2.5 w-5 rounded-sm border ${dark ? "border-rose" : "border-accent"}"></span>LBC setup</span><span class="flex items-center gap-1.5"><span class="bg-brand h-2.5 w-5 rounded-sm"></span>Live</span></div>`;
}

/* ---------- delivery chart ---------- */
function niceStep(v) { if (v <= 0) return 500; const e = Math.pow(10, Math.floor(Math.log10(v))), f = v / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e; }
const kfmt = v => v >= 1000 ? "$" + (v / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "k" : "$" + v;
function chartSvg(c, W, dark) {
  // Type and height follow the page scale (bigger on 4K and in Present on a TV) and the chart's width.
  const k = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 15) / 15;
  const fs = Math.round((W >= 1600 && !dark ? 14 : 11) * k);
  const H = Math.round(Math.max(200, Math.min(W * 0.32, 420 * k * (dark && W >= 1600 ? 1.4 : 1))));
  const pl = Math.round(fs * 4 + 8), pr = 8, pt = Math.round(fs * 2), pb = Math.round(fs * 2.4), cur = curMonth(c), N = Math.min(18, Math.max(12, cur + 3));
  const s = summary(c).s, meas = measuredByMonth(c);
  const pts = [...Array(N)].map((_, i) => { const m = i + 1, k = monthOf(c, m); return { m, k, p: s[m] ? s[m].benefit : 0, me: meas[k] }; });
  const mx = Math.max(1, ...pts.map(p => Math.max(p.p, p.me ? p.me.v : 0)));
  const step = niceStep(mx / 4), top = step * Math.ceil(mx / step);
  const ink = dark ? "#f4edef" : "#2e2129", acc = dark ? "#ec7186" : "#c2445d", ln = dark ? "#33262f" : "#e8ddd6", mu = dark ? "#a08e99" : "#786470";
  const cw = (W - pl - pr) / N, x = i => pl + (i + 0.5) * cw, y = v => H - pb - v / top * (H - pb - pt), bw = Math.min(34 * k, cw * 0.5);
  const every = Math.max(1, Math.ceil(fs * 2.6 / cw)), showVal = cw >= fs * 3.2;
  let g = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Planned and measured value per month" class="block">
    <defs><pattern id="hatch-${dark ? "d" : "l"}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.5" height="6" fill="${ink}" opacity=".55"/></pattern></defs>`;
  for (let v = 0; v <= top + 0.1; v += step) g += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="${ln}"/><text x="${pl - 8}" y="${y(v) + fs * 0.35}" text-anchor="end" font-size="${fs}" fill="${mu}" font-family="inherit">${kfmt(v)}</text>`;
  if (cur >= 1 && cur <= N) g += `<line x1="${x(cur - 1) + cw / 2}" x2="${x(cur - 1) + cw / 2}" y1="${pt - 8}" y2="${H - pb}" stroke="${mu}" stroke-dasharray="2 3"/><text x="${x(cur - 1) + cw / 2 - 4}" y="${pt - fs * 0.8}" text-anchor="end" font-size="${fs}" fill="${mu}">Today</text>`;
  pts.forEach((p, i) => {
    if (p.me) {
      const h = H - pb - y(p.me.v);
      g += `<rect x="${x(i) - bw / 2}" y="${y(p.me.v)}" width="${bw}" height="${Math.max(0, h)}" rx="3" fill="${p.me.partial ? `url(#hatch-${dark ? "d" : "l"})` : ink}" ${p.me.partial ? `stroke="${ink}" stroke-opacity=".5"` : ""}><title>${mLong(p.k)}: measured ${usd(p.me.v)}${p.me.partial ? " (" + esc(p.me.note || "part month") + ")" : ""}</title></rect>`;
      if (showVal) g += `<text x="${x(i)}" y="${y(p.me.v) - 6}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="${ink}">${kfmt(Math.round(p.me.v / 100) * 100)}${p.me.partial ? "*" : ""}</text>`;
    }
    if (i % every === 0) g += `<text x="${x(i)}" y="${H - fs * 0.7}" text-anchor="middle" font-size="${fs}" fill="${mu}">${MN[ym(p.k) % 12]}</text>`;
  });
  g += `<polyline fill="none" stroke="${acc}" stroke-width="2" stroke-dasharray="6 4" points="${pts.map((p, i) => x(i).toFixed(1) + "," + y(p.p).toFixed(1)).join(" ")}"/>`;
  pts.forEach((p, i) => { g += `<circle cx="${x(i)}" cy="${y(p.p)}" r="2.5" fill="${acc}"><title>${mLong(p.k)}: plan ${usd(p.p)}</title></circle>`; });
  return g + "</svg>";
}
function drawCharts() { $$("[data-chart]").forEach(el => { const c = client(el.dataset.c); if (c) el.innerHTML = chartSvg(c, Math.max(200, el.clientWidth), el.dataset.dark === "1"); }); }
window.addEventListener("resize", () => { clearTimeout(UI.rz); UI.rz = setTimeout(drawCharts, 120); });

/* ---------- app shell ---------- */
function render() {
  stopRun();
  const a = document.activeElement, key = a && a.dataset ? a.dataset.key : null;
  let sel = null; try { sel = a && a.type === "text" ? a.selectionStart : null; } catch (e) { sel = null; }
  if (CLOUD && !CLOUD.ready) { $("#app").innerHTML = gate(); document.title = "Client Mind"; const f = $("#app [autofocus]"); if (f) f.focus(); return; }
  const r = route(), y = window.scrollY;
  UI.flows = {}; UI.wide = matchMedia("(min-width: 768px)").matches;
  // Present scales its type with the screen (CO-04); the class must be set before charts measure.
  document.documentElement.classList.toggle("is-present", !!r.present);
  if (!r.present) { document.documentElement.classList.toggle("cm-idle", false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  wake(!!r.present);
  $("#app").innerHTML = r.present ? present(r.c, r.n) : shell(r);
  document.title = (r.c ? r.c.name + " | " : "") + "Client Mind";
  drawCharts();
  // Some fields appear twice (one copy per screen size); focus the copy that's showing.
  if (key) { const el = [...document.querySelectorAll(`[data-key="${CSS.escape(key)}"]`)].find(x => x.offsetParent !== null); if (el) { el.focus({ preventScroll: true }); try { if (sel != null && el.setSelectionRange) el.setSelectionRange(sel, sel); } catch (e) { /* not a text field */ } } }
  window.scrollTo(0, y);
}
function shell(r) {
  let main = "";
  if (r.tab === "portfolio") main = portfolio();
  else if (r.tab === "proposal") main = proposal(r.c);
  else if (r.tab === "delivery") main = delivery(r.c);
  else if (r.tab === "history") main = history(r.c);
  else if (r.tab === "items") main = items(r.c);
  else if (r.tab === "w") main = workflowPage(r.c, r.w);
  // Below lg the sidebar is a slide-out menu opened from the top bar (CO-01).
  const drawer = UI.drawer ? `<div class="fixed inset-0 z-40 lg:hidden" id="drawer"><div class="absolute inset-0 bg-ink/30 backdrop-blur-sm" data-act="drawer"></div>${sidebar(r, true)}</div>` : "";
  const short = { history: "History", items: "Items" };
  const tabs = r.c ? `<nav class="flex gap-1.5 overflow-x-auto border-b border-line px-4 py-2 sm:gap-2 sm:px-6 md:hidden" aria-label="Client sections">${TABS.map(([k, l]) => `<a class="inline-flex min-h-[44px] flex-1 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3 text-sm sm:flex-none sm:px-4 ${r.tab === k ? "bg-ink font-medium text-white" : "border border-line bg-card text-muted"}" href="#/c/${r.c.id}/${k}" ${r.tab === k ? 'aria-current="page"' : ""}>${short[k] ? `<span class="sm:hidden">${short[k]}</span><span class="max-sm:hidden">${l}</span>` : l}</a>`).join("")}</nav>` : "";
  return `<div class="flex min-h-screen">${sidebar(r)}<div class="min-w-0 flex-1">${topbar(r)}${tabs}<main class="mx-auto w-full max-w-[min(110rem,1800px)] px-4 pb-20 pt-6 sm:px-6 sm:pt-8 xl:px-10">${main}</main></div></div>${drawer}`;
}
const TABS = [["proposal", "Proposal"], ["delivery", "Delivery"], ["history", "Plan history"], ["items", "Open items"]];
function sidebar(r, drawer) {
  const c = r.c, name = t => `<span class="${drawer ? "line-clamp-2" : "truncate"}">${t}</span>`;
  let nav = "";
  if (!c) {
    nav = `<a class="navlink navlink-on" href="#/" aria-current="page">Clients<span class="num text-xs text-muted">${S.clients.length}</span></a>
      <div class="px-3 pb-1 pt-5 text-xs font-medium text-faint">Recently updated</div>` +
      S.clients.slice().sort((a, b) => (b.updated || "").localeCompare(a.updated || "")).map(x => `<a class="navlink" href="#/c/${x.id}">${name(esc(x.name))}<span class="flex shrink-0 items-center gap-1.5">${drawer ? `<span class="text-xs text-faint">${esc(x.health)}</span>` : `<span class="sr-only">${esc(x.health)}</span>`}<span class="size-1.5 rounded-full ${HD[x.health]}" aria-hidden="true"></span></span></a>`).join("");
  } else {
    const ch = unsaved(c).length, open = c.items.filter(i => !i.done).length;
    // In the slide-out menu, Stage and Health live here instead of the top bar (CO-16).
    const status = drawer ? `<div class="mb-4 grid grid-cols-2 gap-2 px-3 md:hidden"><label class="block"><span class="label">Stage</span><select class="field w-full" data-ch="stage" data-key="dr-stage">${STAGES.map(s => opt(s, c.stage)).join("")}</select></label><label class="block"><span class="label">Health</span><select class="field w-full" data-ch="health" data-key="dr-health">${HEALTH.map(s => opt(s, c.health)).join("")}</select></label></div>` : "";
    nav = `<a class="navlink mb-3" href="#/">← All clients</a>
      <div class="mb-3 px-3"><div class="text-[15px] font-semibold leading-snug tracking-tight">${esc(c.name)}</div><div class="mt-1 text-xs text-muted">${esc(c.stage)}, owned by ${esc(c.owner)}</div></div>${status}` +
      TABS.map(([k, l]) => `<a class="navlink ${r.tab === k ? "navlink-on" : ""}" href="#/c/${c.id}/${k}" ${r.tab === k ? 'aria-current="page"' : ""}><span>${l}</span>${k === "history" && ch ? `<span class="chip bg-warn-bg text-warn">${ch}<span class="${drawer ? "" : "sr-only"}"> unsaved</span></span>` : k === "items" && open ? `<span class="num text-xs text-muted">${open}</span>` : ""}</a>`).join("") +
      `<div class="px-3 pb-1 pt-5 text-xs font-medium text-faint">Workflows</div>` +
      c.workflows.map(w => {
        const tag = w.phase === "Live" ? `<span class="shrink-0 whitespace-nowrap text-xs text-good">Live</span>` : w.scope === "later" ? `<span class="shrink-0 whitespace-nowrap text-xs text-faint">Later</span>` : w.scope === "out" ? `<span class="shrink-0 whitespace-nowrap text-xs text-faint">Out</span>` : w.start ? `<span class="num shrink-0 whitespace-nowrap text-xs text-faint">${mShort(monthOf(c, w.start))}</span>` : "";
        return `<a class="navlink ${r.w === w ? "navlink-on" : ""}" href="#/c/${c.id}/w/${w.id}">${name(esc(w.title))}${tag}</a>`;
      }).join("") +
      `<button class="navlink text-accent hover:text-accent" data-act="addwf">+ Add workflow</button>`;
  }
  const cls = drawer
    ? `absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-card px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] shadow-xl`
    : `sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-card/70 px-3 py-5 lg:flex`;
  return `<aside class="${cls}" ${drawer ? 'role="dialog" aria-modal="true" aria-label="Menu"' : ""}>
    <div class="mb-6 flex items-center justify-between gap-2"><a href="#/" class="flex items-center gap-2 px-2" aria-label="Client Mind home">${logo()}<span class="leading-tight"><span class="block text-sm font-semibold tracking-tight">Client Mind</span><span class="block text-[10px] font-medium uppercase tracking-[0.22em] text-muted">LBC Innovation</span></span></a>${drawer ? `<button class="btn btn-ghost size-[44px] p-0 text-lg" data-act="drawer" aria-label="Close menu">✕</button>` : ""}</div>
    <nav class="-mx-1 flex-1 space-y-0.5 overflow-y-auto px-1" aria-label="Main">${nav}</nav>
    <div class="space-y-0.5 border-t border-line pt-3 text-xs">
      <button class="navlink py-1.5 text-xs" data-act="export">Export data</button>
      <label class="navlink cursor-pointer py-1.5 text-xs">Import data<input type="file" accept="application/json" class="sr-only" data-ch="import"></label>
      ${CLOUD ? `<button class="navlink py-1.5 text-xs" data-act="signout"><span class="truncate">Sign out</span><span class="truncate text-faint">${esc(CLOUD.user ? CLOUD.user.email : "")}</span></button>` : `<button class="navlink py-1.5 text-xs" data-act="reset">Reset sample data</button>`}
    </div></aside>`;
}
function topbar(r) {
  const c = r.c, crumbs = [["Clients", "#/"]];
  if (c) {
    crumbs.push([c.name, `#/c/${c.id}`]);
    if (r.tab === "w") crumbs.push(["Workflows", null], [r.w.title, null]);
    else crumbs.push([TABS.find(t => t[0] === r.tab)[1], null]);
  }
  // Below lg only the last two crumbs; below md only the client's name (CO-16).
  const L = crumbs.length;
  const bc = crumbs.map((x, i) => {
    const hide = !c ? "" : i === 1 ? (i >= L - 2 ? "" : "md:hidden lg:inline") : i >= L - 2 ? "hidden md:inline" : "hidden lg:inline";
    const sep = i ? `<span class="text-faint ${i === L - 1 ? "hidden md:inline" : "hidden lg:inline"}" aria-hidden="true">/</span>` : "";
    const el = i === L - 1 ? `<span class="truncate font-medium text-ink ${hide}" aria-current="page">${esc(x[0])}</span>` : x[1] ? `<a class="truncate hover:text-ink pointer-coarse:py-3 ${hide} ${c && i === 1 ? "max-md:font-medium max-md:text-ink" : ""}" href="${x[1]}">${esc(x[0])}</a>` : `<span class="truncate ${hide}">${esc(x[0])}</span>`;
    return sep + el;
  }).join("");
  const ctl = c ? `<label class="hidden items-center gap-1.5 text-xs text-muted md:flex">Stage<select class="field py-1" data-ch="stage" data-key="top-stage">${STAGES.map(s => opt(s, c.stage)).join("")}</select></label>
      <label class="hidden items-center gap-1.5 text-xs text-muted md:flex">Health<select class="field py-1" data-ch="health" data-key="top-health">${HEALTH.map(s => opt(s, c.health)).join("")}</select></label>
      <a class="btn btn-primary shrink-0" href="#/present/${c.id}/${r.tab === "w" ? presentIndex(c, r.w) : 0}"><span aria-hidden="true">▶</span>Present</a>` :
    `<button class="btn btn-primary shrink-0" data-act="newclient">New client</button>`;
  return `<header class="sticky top-0 z-20 flex min-h-14 flex-nowrap items-center gap-x-3 border-b border-line bg-bg/85 py-1.5 pl-[max(0.75rem,env(safe-area-inset-left))] pr-4 backdrop-blur sm:pr-6 lg:gap-x-4 lg:px-6 xl:px-10">
    <button class="btn btn-ghost size-[44px] shrink-0 p-0 text-xl lg:hidden" data-act="drawer" aria-label="Open menu" aria-expanded="${!!UI.drawer}">☰</button>
    <nav class="flex min-w-0 items-center gap-2 text-sm text-muted" aria-label="Breadcrumb">${bc}</nav><span class="flex-1"></span>
    <span id="saved" class="${savedCls()}" aria-live="polite">${savedText()}</span>${ctl}</header>`;
}

/* ---------- portfolio ---------- */
const sevDot = (sev, extra) => `<span class="size-2 shrink-0 rounded-full ${extra || ""} ${sev >= 3 ? "bg-bad" : sev === 2 ? "bg-warn" : "bg-line-strong"}" aria-hidden="true"></span>`;
function attGroups(att) { const m = new Map(); att.forEach(x => { if (!m.has(x.c.id)) m.set(x.c.id, { c: x.c, items: [] }); m.get(x.c.id).items.push(x); }); return [...m.values()]; }
function portfolio() {
  const cs = S.clients, eng = cs.filter(c => ENGAGED.includes(c.stage)), pit = cs.filter(c => PITCH.includes(c.stage));
  const signed = cs.reduce((a, c) => a + signedMRR(c), 0), full = eng.reduce((a, c) => a + fullMRR(c), 0), pipe = pit.reduce((a, c) => a + fullMRR(c), 0);
  const att = cs.flatMap(c => attention(c).map(x => Object.assign({ c }, x))).sort((a, b) => b.sev - a.sev);
  const groups = { all: () => true, pitch: c => PITCH.includes(c.stage), delivery: c => ENGAGED.includes(c.stage), paused: c => c.stage === "Paused" };
  const q = UI.q.trim().toLowerCase();
  let rows = cs.filter(groups[UI.filter] || groups.all).filter(c => !q || (c.name + " " + c.industry + " " + c.owner).toLowerCase().includes(q));
  const sev = c => attention(c).reduce((a, x) => a + x.sev * 10, 0);
  const keys = { attention: c => -sev(c), name: c => c.name.toLowerCase(), stage: c => STAGES.indexOf(c.stage), health: c => -HEALTH.indexOf(c.health), mrr: c => -(ENGAGED.includes(c.stage) ? signedMRR(c) : fullMRR(c)), updated: c => -(toUTC(c.updated || "2000-01-01")) };
  const kf = keys[UI.sort.k] || keys.attention;
  rows.sort((a, b) => { const x = kf(a), y = kf(b); return (x < y ? -1 : x > y ? 1 : 0) * UI.sort.dir; });
  const th = (k, l, cls) => `<th class="th ${cls || ""}" aria-sort="${UI.sort.k === k ? (UI.sort.dir > 0 ? "ascending" : "descending") : "none"}"><button class="inline-flex items-center gap-1 hover:text-ink pointer-coarse:-my-2 pointer-coarse:py-3" data-act="sort" data-k="${k}">${l}${UI.sort.k === k ? (UI.sort.dir > 0 ? " ↑" : " ↓") : ""}</button></th>`;
  const chip = (k, l, n) => `<button class="chip px-3 py-1 text-sm pointer-coarse:min-h-[44px] pointer-coarse:px-4 ${UI.filter === k ? "bg-ink text-white" : "border border-line bg-card text-muted hover:text-ink"}" data-act="filter" data-k="${k}" aria-pressed="${UI.filter === k}">${l}<span class="num opacity-70">${n}</span></button>`;
  const tr = c => {
    const s = summary(c), r = results(c), engd = ENGAGED.includes(c.stage), od = c.next && c.next.due && c.next.due < TODAY;
    const res = engd ? (r.months ? `<div class="num font-medium">${est(r.mv)}</div><div class="text-xs ${r.ratio >= 1 ? "text-good" : r.ratio >= 0.85 ? "text-muted" : "text-bad"}">${Math.round(r.ratio * 100)}% of the ${est(r.pv)} planned</div>` : `<span class="text-xs text-muted">Nothing measured yet</span>`) : `<span class="text-xs text-faint">Not started</span>`;
    return `<tr class="group cursor-pointer transition-colors hover:bg-sunken/60" data-act="openrow" data-href="#/c/${c.id}">
      <td class="td max-md:order-first"><a class="font-medium group-hover:text-accent focus-visible:outline-2 focus-visible:outline-accent" href="#/c/${c.id}">${esc(c.name)}</a><div class="text-xs text-muted">${esc(c.industry)}${c.location ? ", " + esc(c.location) : ""}</div></td>
      <td class="td text-sm max-md:hidden">${esc(c.stage)}</td>
      <td class="td max-md:order-first max-md:flex max-md:flex-wrap max-md:items-center max-md:justify-end max-md:gap-1"><span class="text-xs text-muted md:hidden">${esc(c.stage)} · </span>${healthChip(c.health)}</td>
      <td class="td full max-w-[22rem] text-sm" data-l="Next step"><div>${esc(c.next ? c.next.text : "")}</div><div class="mt-0.5 text-xs ${od ? "font-medium text-bad" : "text-muted"}">${c.next && c.next.due ? (od ? "Overdue, was due " : "Due ") + dShort(c.next.due) : "No due date"}${c.next && c.next.owner ? ", " + esc(c.next.owner) : ""}</div></td>
      <td class="td hidden text-sm 2xl:table-cell"><div class="num">${est(s.cashYr)} profit</div><div class="num text-xs text-muted">${hours(s.hrsYr)}</div></td>
      <td class="td text-sm" data-l="Results to date">${res}</td>
      <td class="td text-right text-sm" data-l="LBC a month"><div class="num font-medium">${usd(engd ? signedMRR(c) : fullMRR(c))}</div><div class="text-xs text-muted">${engd ? (signedMRR(c) < fullMRR(c) ? `${usd(fullMRR(c))} at full rollout` : "signed") : "proposed"}</div></td>
      <td class="td hidden text-xs text-muted xl:table-cell">${dShort(c.updated)}</td></tr>`;
  };
  return `<div class="flex flex-wrap items-end justify-between gap-4"><div><div class="eyebrow">Portfolio</div><h1 class="mt-2 text-3xl font-semibold tracking-tight">Clients</h1></div>
    <dl class="grid w-full grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-x-10 lg:w-auto">${stat("Signed LBC revenue", usd(signed) + "<span class=\"text-sm font-normal text-muted\"> a month</span>", `${plural(eng.length, "engagement")}; ${usd(full)} at full rollout`)}${stat("Pipeline", usd(pipe) + "<span class=\"text-sm font-normal text-muted\"> a month</span>", `${plural(pit.length, "client")} being pitched`)}${stat("Needs attention", String(new Set(att.filter(a => a.sev >= 2).map(a => a.c.id)).size), "clients with an urgent item")}</dl></div>
  <section class="card mt-8 p-5" aria-labelledby="att-h"><div class="flex items-baseline justify-between"><h2 id="att-h" class="h-section">Needs attention</h2><span class="text-xs text-muted">Most urgent first</span></div>
    ${att.length ? `<ul class="mt-3 hidden divide-y divide-line sm:block">${att.slice(0, 8).map(x => `<li class="group -mx-2 flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 text-sm transition-colors hover:bg-sunken/60" data-act="openrow" data-href="${x.href}">${sevDot(x.sev)}<span class="w-44 shrink-0 truncate font-medium group-hover:text-accent">${esc(x.c.name)}</span><span class="min-w-0 flex-1 text-muted">${esc(x.text)}</span><a class="link shrink-0 text-xs pointer-coarse:sr-only" href="${x.href}">Open</a></li>`).join("")}</ul>
    <ul class="mt-2 divide-y divide-line sm:hidden">${attGroups(att).map(g => `<li class="py-2"><div class="flex cursor-pointer items-start gap-3 py-1.5" data-act="openrow" data-href="${g.items[0].href}">${sevDot(g.items[0].sev, "mt-1.5")}<span class="min-w-0 flex-1"><span class="block text-sm font-semibold">${esc(g.c.name)}${g.items.length > 1 ? ` <span class="font-normal text-muted">· ${g.items.length}</span>` : ""}</span><span class="block text-sm text-muted">${esc(g.items[0].text)}</span></span></div>
      ${g.items.length > 1 ? `<details class="ml-5"><summary class="flex min-h-[44px] cursor-pointer items-center text-xs font-medium text-accent">${plural(g.items.length - 1, "more item")}</summary><ul class="pb-1">${g.items.slice(1).map(x => `<li class="flex cursor-pointer items-start gap-3 py-2 text-sm text-muted" data-act="openrow" data-href="${x.href}">${sevDot(x.sev, "mt-1.5")}<span class="min-w-0 flex-1">${esc(x.text)}</span></li>`).join("")}</ul></details>` : ""}</li>`).join("")}</ul>` : empty("Nothing needs attention.")}</section>
  <section class="mt-8" aria-labelledby="cl-h"><div class="flex flex-wrap items-center gap-2"><h2 id="cl-h" class="sr-only">All clients</h2>
    ${chip("all", "All", cs.length)}${chip("pitch", "Pitching", pit.length)}${chip("delivery", "In delivery", eng.length)}${chip("paused", "Paused", cs.filter(groups.paused).length)}
    <span class="hidden flex-1 sm:block"></span><input class="field w-full sm:w-64 max-sm:order-first" type="search" placeholder="Search clients" aria-label="Search clients" data-in="q" data-key="q" value="${esc(UI.q)}"></div>
    <div class="card mt-3 overflow-x-auto"><table class="rtable w-full"><thead><tr>${th("name", "Client")}${th("stage", "Stage")}${th("health", "Health")}<th class="th">Next step</th><th class="th hidden 2xl:table-cell">Plan value a year</th><th class="th">Results to date</th>${th("mrr", "LBC a month", "text-right")}${th("updated", "Updated", "hidden xl:table-cell")}</tr></thead>
    <tbody>${rows.map(tr).join("") || `<tr><td class="td text-sm text-muted" colspan="8">${cs.length ? "No clients match." : `No clients yet. Add one with New client${CLOUD ? `, or <button class="font-medium text-accent hover:underline" data-act="samples">load the three sample clients</button>` : ""}.`}</td></tr>`}</tbody></table></div></section>`;
}

/* ---------- proposal ---------- */
function headline(c, s, big) {
  const n = s.ws.length;
  if (!n) return { h: "Nothing in the plan yet", sub: "Add a workflow, or move one into the plan, to see what it's worth." };
  const first = s.ws.slice().sort((a, b) => a.start - b.start)[0];
  const g = t => `<span class="text-gradient">${t}</span>`;
  const h = s.net1 >= 0 ? `${g(est(s.net1))} net in the first year` : `The first year costs ${g(est(-s.net1))} more than it returns`;
  const pb = s.pb === null ? "It doesn't pay back within three years." : s.pb <= 1 ? "It pays for itself in the first month." : `It pays back in ${mLong(monthOf(c, s.pb))}, month ${s.pb}.`;
  return { h, sub: `${n === 1 ? "One workflow" : plural(n, "workflow")} in the plan, starting with ${esc(first.title)} in ${mLong(monthOf(c, first.start))}. ${pb}`, big };
}
function breakdown(c, s, dark) {
  const mut = dark ? "text-night-muted" : "text-muted", line = dark ? "border-night-line" : "border-line";
  const term = (sign, label, v, note, faded) => `<div class="min-w-0 ${faded ? "opacity-45" : ""}"><div class="text-xs ${mut}">${sign ? `<span class="num mr-1">${sign}</span>` : ""}${label}</div><div class="num mt-1 text-xl font-semibold tracking-tight">${v}</div>${note ? `<div class="mt-0.5 text-xs ${mut}">${note}</div>` : ""}</div>`;
  const parts = [
    term("", "Added profit", est(s.cash1), "first 12 months"),
    term("+", "Freed staff time", est(s.time1), s.ct ? "counted at staff cost" : "not counted", !s.ct),
    term("−", "Your tools", est(s.tools1), "subscriptions you own"),
    term("−", "LBC fees", est(s.lbc1), `${usd(c.fees.oneTime)} once, ${usd(c.fees.perAuto)} a month per automation`),
    `<div class="col-span-2 min-w-0 border-t ${line} pt-4 md:col-span-1 md:border-l md:border-t-0 md:pl-6 md:pt-0"><div class="text-xs ${mut}">= Net in year one</div><div class="num mt-1 text-3xl font-semibold tracking-tight md:text-xl ${s.net1 < 0 ? (dark ? "text-coral" : "text-bad") : ""}">${est(s.net1)}</div></div>`,
  ];
  const foot = s.ct
    ? (s.timeYr > 0 ? `Cash alone, without counting freed time: ${est(s.cashNet1)} in year one${s.cashPb === null ? ", and it doesn't pay back in cash within three years" : s.cashPb > 12 ? `, paying back in cash in month ${s.cashPb}` : ""}.` : "")
    : (s.timeYr > 0 ? `Also frees about ${hours(s.hrsYr)} of staff time a year once live, worth about ${est(s.timeYr)}, which isn't counted above.` : "");
  return `<div class="grid grid-cols-2 gap-6 md:grid-cols-5">${parts.join("")}</div>${foot ? `<p class="mt-4 border-t ${line} pt-3 text-sm ${mut}">${foot}</p>` : ""}`;
}
function proposal(c) {
  const s = summary(c), H = headline(c, s), R = c.settings.realize / 100;
  const groups = [["plan", "In the plan"], ["later", "Later, if the first phase works"], ["out", "Not in the plan"]];
  const wrow = w => {
    const v = wfVal(w, R), none = w.model === "none", cost = (+w.tool || 0) + (w.billable ? +c.fees.perAuto || 0 : 0);
    return `<tr><td class="td full min-w-48"><a class="font-medium hover:text-accent pointer-coarse:-my-2 pointer-coarse:inline-block pointer-coarse:py-2" href="#/c/${c.id}/w/${w.id}">${esc(w.title)}</a> <span class="ml-1 align-middle">${confChip(w.confidence)}</span><div class="max-w-md text-xs text-muted">${esc(w.sub)}</div></td>
      <td class="td" data-l="Moat"><a href="#/c/${c.id}/w/${w.id}" data-act="gomoat" class="-my-2 inline-flex min-h-[44px] items-center md:min-h-0" aria-label="Moat ${esc(moat(w).band)}: ${esc(MOAT_TIP[moat(w).band])} Open the market check">${moatChip(moat(w))}</a></td>
      <td class="td" data-l="Goes live">${monthSelect(c, w.start, `data-ch="wf" data-f="start" data-w="${w.id}" data-key="ps-${w.id}" aria-label="Goes live: ${esc(w.title)}"`, true)}</td>
      <td class="td num text-right text-sm" data-l="Added profit">${none ? "—" : est(v.cash)}<div class="text-xs text-muted 2xl:hidden">${none ? "" : hours(v.hrs)}</div></td>
      <td class="td num hidden text-right text-sm 2xl:table-cell">${none ? "—" : hours(v.hrs).replace(" hours", "").replace(" hour", "")}${!none && v.time ? `<div class="text-xs text-muted">${est(v.time)}</div>` : ""}</td>
      <td class="td num text-right text-sm" data-l="Cost a month">${usd(cost)}<div class="text-xs text-muted">${w.billable ? "incl. LBC" : "tools only"}</div></td>
      <td class="td" data-l="Scope"><select class="field max-md:w-full md:max-xl:max-w-36" data-ch="wf" data-f="scope" data-w="${w.id}" data-key="sc-${w.id}" aria-label="Scope: ${esc(w.title)}">${Object.entries(SCOPE).map(([k, l]) => opt(k, w.scope, l)).join("")}</select></td></tr>`;
  };
  const table = groups.map(([k, l]) => { const ws = c.workflows.filter(w => w.scope === k); return ws.length ? `<tr class="group-row bg-sunken/60"><td colspan="7" class="px-3 py-1.5 text-xs font-semibold text-muted">${l}</td></tr>${ws.map(wrow).join("")}` : ""; }).join("");
  const fact = (f, i) => `<li class="flex flex-wrap items-start gap-x-3 gap-y-1 py-2.5"><span class="min-w-48 flex-1 text-sm">${esc(f.text)}</span><span class="flex shrink-0 items-center gap-2">${kindChip(f.kind)}<span class="hidden text-xs text-muted lg:inline">${esc(f.src)}</span><button class="btn btn-ghost btn-sm text-muted" data-act="delfact" data-i="${i}" aria-label="Remove fact">Remove</button></span></li>`;
  return `<div class="grid gap-8 min-[1400px]:grid-cols-[minmax(0,1fr)_19rem]">
  <div class="min-w-0">
    <div class="eyebrow">Proposal for ${esc(c.name)}</div>
    <h1 class="mt-3 max-w-4xl text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl">${H.h}</h1>
    <p class="mt-3 max-w-3xl text-base text-muted sm:text-lg">${H.sub}</p>
    <section class="card mt-8 p-5 sm:p-6" aria-label="Year-one breakdown">${breakdown(c, s)}</section>
    <dl class="mt-6 grid grid-cols-2 gap-6 md:grid-cols-4">
      ${stat("Three-year net", est(s.net3), s.ct ? "counting freed time" : "cash only")}
      ${stat("Return on spend", s.ret === null ? "—" : `$${s.ret.toFixed(2)}`, "back for every $1 in year one")}
      ${stat("Staff time freed", hours(s.hrsYr).replace(" hours", ""), "hours a year once live")}
      ${stat("Monthly cost", usd(s.m1Cost), s.fullCost !== s.m1Cost ? `in month 1, rising to ${usd(s.fullCost)}` : "your tools plus LBC")}
    </dl>
    <section class="mt-10"><div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><h2 class="h-section">Workflows</h2><span class="text-xs text-muted">Yearly values once live, at ${c.settings.realize}% realized</span></div>
      <p class="mt-1 text-xs text-muted">Moat: how hard this is to get from a product they could buy or already own. Tap a score to see the market check.</p>
      <div class="card mt-3 overflow-x-auto"><table class="rtable w-full"><thead><tr><th class="th">Workflow</th><th class="th">Moat</th><th class="th">Goes live</th><th class="th text-right">Added profit<span class="block font-normal 2xl:hidden">and hours</span></th><th class="th hidden text-right 2xl:table-cell">Staff hours</th><th class="th text-right">Cost a month</th><th class="th">Scope</th></tr></thead><tbody>${table || `<tr><td class="td text-sm text-muted" colspan="7">No workflows yet.</td></tr>`}</tbody></table></div></section>
    <section class="mt-10"><h2 class="h-section">Roadmap</h2><div class="card mt-3 p-5">${gantt(c, c.workflows.filter(w => w.scope !== "out" && w.model !== "none").sort((a, b) => (a.scope === "plan" ? 0 : 1) - (b.scope === "plan" ? 0 : 1) || a.start - b.start))}</div></section>
    <section class="mt-10"><h2 class="h-section">What we've learned about ${esc(c.name)}</h2>
      <div class="card mt-3 px-5 py-2"><ul class="divide-y divide-line">${c.facts.map(fact).join("") || `<li>${empty("Nothing recorded yet. Start with their website and reviews.")}</li>`}</ul>
      <form class="flex flex-wrap gap-2 border-t border-line py-3" data-form="fact"><input class="field w-full min-w-0 sm:w-auto sm:min-w-64 sm:flex-1" name="text" placeholder="Something specific you learned" aria-label="Fact" required>
        <select class="field" name="kind" aria-label="Where it came from">${["public", "client", "confirm"].map(k => opt(k, "public", KIND[k][0])).join("")}</select>
        <input class="field min-w-0 flex-1 sm:w-44 sm:flex-none" name="src" placeholder="Source" aria-label="Source"><button class="btn">Add</button></form></div></section>
  </div>
  <aside class="grid content-start gap-4 lg:grid-cols-2 min-[1400px]:block min-[1400px]:self-start min-[1400px]:tall:sticky min-[1400px]:tall:top-20"><section class="card p-5" aria-labelledby="as-h">
    <h2 id="as-h" class="h-section">Assumptions</h2><p class="mt-1 text-xs text-muted">For the team. Present mode shows the result, not these controls.</p>
    <label class="mt-5 block"><span class="label flex justify-between">Share of value realized <span class="num text-ink" id="realize-v">${c.settings.realize}%</span></span><input type="range" min="30" max="100" step="5" value="${c.settings.realize}" class="w-full accent-accent" data-in="realize" data-ch="realize" data-key="realize"></label>
    <p class="mt-1 text-xs text-muted">How much of the modeled value turns up in practice. Unproven; check it against delivered clients.</p>
    <label class="mt-5 flex cursor-pointer items-start gap-2 text-sm"><input type="checkbox" class="mt-0.5 shrink-0 accent-accent" data-ch="countTime" data-key="countTime" ${c.settings.countTime ? "checked" : ""}><span>Count freed staff time as money<span class="block text-xs text-muted">Valued at what each hour costs the client.</span></span></label>
    <label class="mt-5 block"><span class="label">Plan starts</span><input type="month" class="field w-full" value="${c.settings.start}" data-ch="planStart" data-key="planStart"></label>
    <div class="mt-5 grid grid-cols-2 gap-3"><label><span class="label">LBC one-time fee</span><input type="number" inputmode="numeric" enterkeyhint="done" min="0" step="50" class="field num w-full" value="${c.fees.oneTime}" data-ch="fee" data-f="oneTime" data-key="fee1"></label>
      <label><span class="label">Per automation a month</span><input type="number" inputmode="numeric" enterkeyhint="done" min="0" step="50" class="field num w-full" value="${c.fees.perAuto}" data-ch="fee" data-f="perAuto" data-key="fee2"></label></div>
  </section>${pitchRisks(c)}</aside></div>`;
}
function pitchRisks(c) {
  const ws = c.workflows.filter(w => w.scope !== "out" && w.model !== "none");
  const risky = ws.map(w => ({ w, r: moat(w), d: dupRisk(w) })).filter(x => x.d.length || x.r.band === "Thin" || x.r.band === "Exposed");
  const un = ws.filter(w => w.scope === "plan" && !mkt(w).checked).length;
  return `<section class="card p-5 min-[1400px]:mt-4" aria-labelledby="pr-h"><h2 id="pr-h" class="h-section">Before the pitch</h2>
    <p class="mt-1 text-xs text-muted">Products that already do some of this, and what to say if they bring one up.</p>
    ${risky.length ? `<ul class="mt-4 space-y-4">${risky.map(({ w, r, d }) => { const a = d[0] || r.top; return `<li><div class="flex items-start justify-between gap-2"><a class="text-sm font-medium hover:text-accent" href="#/c/${c.id}/w/${w.id}">${esc(w.title)}</a>${moatChip(r)}</div>
      ${a ? `<p class="mt-1 text-xs text-muted">${a.owned === "yes" ? "They have" : a.owned === "maybe" ? "They might have" : "They could buy"} ${esc(a.name)}</p>${a.reply ? `<p class="mt-1.5 border-l-2 border-rose/60 pl-2.5 text-xs">${esc(pmsFill(c, a.reply))}</p>` : ""}` : ""}</li>`; }).join("")}</ul>` : `<p class="mt-4 text-sm text-muted">Nothing in the plan overlaps a product they might own.</p>`}
    ${un ? `<p class="mt-4 rounded-xl bg-sunken px-3 py-2 text-xs text-muted">${plural(un, "workflow")} in the plan not yet checked for this client.</p>` : ""}</section>`;
}

/* ---------- workflow ---------- */
function workflowPage(c, w) {
  const R = c.settings.realize / 100, v = wfVal(w, R), none = w.model === "none";
  const cost = (+w.tool || 0) + (w.billable ? +c.fees.perAuto || 0 : 0), net = v.cash + (c.settings.countTime ? v.time : 0) - cost * 12;
  const wi = c.items.filter(i => i.wf === w.id && !i.done);
  if (UI.edit === w.id) return editor(c, w);
  // Below md the settings fold away; they start open while the workflow isn't scheduled (CO-09).
  const wide = matchMedia("(min-width: 768px)").matches, ctlOpen = wide || (UI.ctlOpen[w.id] ?? !w.start);
  const ctl = `<details class="mt-6 rounded-2xl border border-line bg-card/70" data-ctl="${w.id}" ${ctlOpen ? "open" : ""}><summary class="flex min-h-[44px] cursor-pointer items-center justify-between px-4 text-sm font-medium md:hidden">Plan settings<span class="text-xs font-normal text-muted">${esc(SCOPE[w.scope])}, ${w.start ? esc(mShort(monthOf(c, w.start))) : "not scheduled"}</span></summary><div class="grid grid-cols-2 items-end gap-4 p-4 max-md:pt-1 sm:flex sm:flex-wrap">
    <label><span class="label">Scope</span><select class="field w-full" data-ch="wf" data-f="scope" data-w="${w.id}" data-key="w-scope">${Object.entries(SCOPE).map(([k, l]) => opt(k, w.scope, l)).join("")}</select></label>
    <label><span class="label">Confidence</span><select class="field w-full" data-ch="wf" data-f="confidence" data-w="${w.id}" data-key="w-conf">${CONF.map(x => opt(x, w.confidence)).join("")}</select></label>
    <label><span class="label">Delivery phase</span><select class="field w-full" data-ch="wf" data-f="phase" data-w="${w.id}" data-key="w-phase">${PHASES.map(x => opt(x, w.phase)).join("")}</select></label>
    <label><span class="label">Goes live</span>${monthSelect(c, w.start, `data-ch="wf" data-f="start" data-w="${w.id}" data-key="w-start"`).replace('class="field"', 'class="field w-full"')}</label>
    <label><span class="label">Client tools a month</span><span class="flex items-center gap-1"><span class="text-sm text-muted">$</span><input type="number" inputmode="decimal" enterkeyhint="done" min="0" step="1" class="field num w-full min-w-0 sm:w-24" value="${w.tool}" data-ch="wf" data-f="tool" data-w="${w.id}" data-key="w-tool"></span></label>
    <label class="col-span-2 flex cursor-pointer items-center gap-2 pb-2 text-sm"><input type="checkbox" class="shrink-0 accent-accent" data-ch="wf" data-f="billable" data-w="${w.id}" data-key="w-bill" ${w.billable ? "checked" : ""}>Billed as an LBC automation</label>
    <span class="hidden flex-1 sm:block"></span><button class="btn col-span-2" data-act="edit" data-w="${w.id}">Edit story and steps</button></div></details>`;
  const list = (t, xs, cls) => xs.length ? `<div><h3 class="text-sm font-semibold">${t}</h3><ul class="mt-2 space-y-2">${xs.map(x => `<li class="flex gap-2 text-sm ${cls || ""}"><span class="mt-2 size-1.5 shrink-0 rounded-full ${cls ? "bg-faint" : "bg-rose"}"></span><span>${esc(x)}</span></li>`).join("")}</ul></div>` : "";
  const inputs = none ? "" : `<section class="mt-10"><div class="flex items-baseline justify-between gap-4"><h2 class="h-section">Assumptions</h2><span class="text-xs text-muted">Every number behind this workflow. Change one and the plan recalculates.</span></div>
    <div class="mt-3 grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">${w.inputs.map((x, i) => `<div class="card p-4"><label class="block"><span class="label">${esc(x.label)}</span>
      <span class="flex items-center gap-2">${x.unit === "$" ? `<span class="text-sm text-muted">$</span>` : ""}<input type="number" inputmode="decimal" enterkeyhint="done" step="any" min="0" ${x.max !== undefined ? `max="${x.max}"` : ""} class="field num w-32 min-w-0" value="${x.v}" data-ch="in" data-w="${w.id}" data-i="${i}" data-key="in-${w.id}-${x.k}">${UNIT[x.unit] ? `<span class="text-sm text-muted">${UNIT[x.unit]}</span>` : ""}</span></label>
      <div class="mt-2 flex flex-wrap items-center gap-2"><select class="field max-w-full py-0.5 text-xs" data-ch="kind" data-w="${w.id}" data-i="${i}" data-key="kd-${w.id}-${x.k}" aria-label="Source type">${Object.keys(KIND).map(k => opt(k, x.kind, KIND[k][0])).join("")}</select>
      <input class="field min-w-32 flex-1 py-0.5 text-xs" value="${esc(x.src)}" placeholder="Where this number comes from" data-ch="src" data-w="${w.id}" data-i="${i}" data-key="sr-${w.id}-${x.k}" aria-label="Source"></div></div>`).join("")}</div></section>`;
  const months = (() => { const st = Math.max(1, w.start || 1), cur = curMonth(c), endM = Math.max(st + 1, cur), from = Math.max(st, endM - 7); return [...Array(endM - from + 1)].map((_, i) => monthOf(c, from + i)); })();
  const mrow = (m, mi) => `<tr><td class="td full text-sm">${esc(m.name)}${m.unit ? ` <span class="text-xs text-muted">(${esc(UNIT[m.unit] || m.unit)})</span>` : ""}<div class="text-xs text-muted">${m.better === "down" ? "Lower is better" : "Higher is better"}</div></td><td class="td num text-right text-sm" data-l="Baseline">${m.base}</td><td class="td num text-right text-sm" data-l="Target">${m.target}</td>
    ${months.map(k => { const val = m.act[k], st = val != null && val !== "" ? (m.better === "down" ? +val <= m.target : +val >= m.target) : null; return `<td class="td text-right" data-l="${mShort(k)}"><span class="inline-flex items-center gap-1 max-md:flex">${st ? `<span class="text-xs text-good" role="img" aria-label="On target">✓</span>` : ""}<input type="number" inputmode="decimal" enterkeyhint="done" step="any" class="field num w-20 min-w-0 text-right max-md:w-full ${st ? "border-good/50" : ""}" value="${val ?? ""}" placeholder="–" aria-label="${esc(m.name)}, ${mLong(k)}" data-ch="metric" data-w="${w.id}" data-i="${mi}" data-k="${k}" data-key="m-${m.id}-${k}"></span></td>`; }).join("")}
    <td class="td full max-md:text-right"><button class="btn btn-ghost btn-sm text-muted" data-act="delmetric" data-w="${w.id}" data-i="${mi}" aria-label="Remove metric">Remove</button></td></tr>`;
  const delivery = `<section class="mt-10"><div class="flex items-baseline justify-between gap-4"><h2 class="h-section">Delivery: baseline, target and results</h2><button class="btn btn-sm shrink-0" data-act="addmetric" data-w="${w.id}">Add metric</button></div>
    <div class="card mt-3 overflow-x-auto"><table class="rtable w-full"><thead><tr><th class="th">Metric</th><th class="th text-right">Baseline</th><th class="th text-right">Target</th>${months.map(k => `<th class="th text-right">${mShort(k)}</th>`).join("")}<th class="th"></th></tr></thead>
    <tbody>${w.metrics.map(mrow).join("") || `<tr><td class="td text-sm text-muted" colspan="${months.length + 4}">No metrics yet. Add the baseline you'll measure against before go-live.</td></tr>`}
    <tr class="bg-sunken/50"><td class="td full text-sm font-medium" colspan="3">Measured value<div class="text-xs font-normal text-muted">Same basis as the plan: added profit${c.settings.countTime ? " plus freed time" : ""}</div></td>${months.map(k => { const x = w.measured[k] || {}; return `<td class="td text-right" data-l="${mShort(k)}"><input type="number" inputmode="decimal" enterkeyhint="done" min="0" step="any" class="field num w-24 min-w-0 text-right max-md:w-full" value="${x.v ?? ""}" placeholder="–" aria-label="Measured value, ${mLong(k)}" data-ch="meas" data-w="${w.id}" data-k="${k}" data-key="ms-${w.id}-${k}"><label class="mt-1 flex cursor-pointer items-center justify-end gap-1 text-[11px] text-muted max-md:justify-start pointer-coarse:min-h-[44px] pointer-coarse:text-xs"><input type="checkbox" class="accent-accent" data-ch="partial" data-w="${w.id}" data-k="${k}" data-key="pt-${w.id}-${k}" ${x.partial ? "checked" : ""}>Part month</label></td>`; }).join("")}<td class="td empty-md"></td></tr></tbody></table></div>
    <label class="mt-4 block"><span class="label">Team notes (never shown to the client)</span><textarea class="field min-h-20 w-full" data-ch="wf" data-f="notes" data-w="${w.id}" data-key="w-notes" placeholder="How the measured value is worked out, who to ask, what's blocking">${esc(w.notes || "")}</textarea></label></section>`;
  return `<div class="eyebrow">${esc(SCOPE[w.scope])}, ${esc(w.confidence.toLowerCase())}</div>
  <h1 class="mt-3 max-w-5xl text-3xl font-semibold tracking-tight sm:text-4xl">${esc(w.title)}</h1><p class="mt-2 max-w-3xl text-base text-muted sm:text-lg">${esc(w.sub)}</p>
  ${none ? "" : `<dl class="mt-5 grid grid-cols-2 gap-4 rounded-2xl border border-line bg-card p-4 sm:grid-cols-4 xl:hidden">${stat("Added profit", est(v.cash), "a year")}${stat("Hours freed", hours(v.hrs).replace(" hours", "").replace(" hour", ""), "a year")}${stat("Cost a month", usd(cost))}${stat("Net a year", `<span class="${net < 0 ? "text-bad" : ""}">${est(net)}</span>`, `<a class="link" href="#vc" data-act="tovc">Details</a>`)}</dl>`}
  ${ctl}
  <div class="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
    <div class="min-w-0 space-y-8">
      ${w.story ? `<p class="max-w-3xl text-[17px] leading-relaxed">${esc(w.story)}</p>` : ""}
      ${w.flow && FLOWS[w.flow] ? `<section class="card p-5">${race(FLOWS[w.flow], c, false, "f-" + w.id)}</section>` : ""}
      ${w.today.length || w.ai.length ? `<div class="grid gap-8 md:grid-cols-2">${list("Today", w.today, "text-muted")}${list("With AI", w.ai)}</div>` : ""}
      ${w.steps.length ? `<section><h3 class="text-sm font-semibold">How it works, and who provides each part</h3><ol class="mt-2 divide-y divide-line rounded-2xl border border-line bg-card">${w.steps.map((s, i) => `<li class="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 text-sm"><span class="num w-5 text-xs font-semibold text-accent">${String(i + 1).padStart(2, "0")}</span><span class="min-w-0 flex-1">${esc(s[0])}</span><span class="text-xs text-muted">${esc(s[1])}</span></li>`).join("")}</ol></section>` : ""}
      ${w.safe.length ? `<section><h3 class="text-sm font-semibold">Safeguards</h3><ul class="mt-2 grid gap-2 md:grid-cols-2">${w.safe.map(x => `<li class="rounded-xl border border-line bg-card px-4 py-3 text-sm">${esc(x)}</li>`).join("")}</ul></section>` : ""}
      ${moatSection(c, w)}
    </div>
    <aside class="space-y-4 xl:self-start xl:midtall:sticky xl:midtall:top-20">
      ${none ? `<div class="card p-5 text-sm text-muted">No value model yet. Explore it with the client first.</div>` : `<section class="card scroll-mt-24 p-5" id="vc" aria-labelledby="vc-h"><h2 id="vc-h" class="text-xs font-medium text-muted">A year once live, at ${c.settings.realize}% realized</h2>
        <dl class="mt-3 space-y-3">${stat("Added profit", est(v.cash))}${stat("Staff time freed", hours(v.hrs), v.time ? `worth about ${est(v.time)}` : "")}${stat("Cost a month", usd(cost), w.billable ? `${usd(w.tool)} tools + ${usd(c.fees.perAuto)} LBC` : "tools only")}</dl>
        <div class="mt-4 border-t border-line pt-3"><div class="text-xs text-muted">Net a year at full run${c.settings.countTime ? ", counting freed time" : ", cash only"}</div><div class="num mt-1 text-2xl font-semibold tracking-tight ${net < 0 ? "text-bad" : ""}">${est(net)}</div></div>
        <ul class="mt-4 space-y-2 border-t border-line pt-3">${v.lines.map(l => `<li class="flex justify-between gap-3 text-xs"><span class="text-muted">${esc(l.label)}${l.note ? `<span class="block text-faint">${esc(l.note)}</span>` : ""}</span><span class="num shrink-0 font-medium">${l.type === "time" ? hours(l.hrs * R) : est(l.amt * R)}</span></li>`).join("")}</ul></section>`}
      ${(() => { const r = moat(w); return `<button type="button" data-act="tomoat" class="card block w-full p-5 text-left hover:border-line-strong"><div class="flex items-center justify-between gap-2"><h2 class="text-xs font-medium text-muted">Moat</h2>${moatChip(r)}</div><p class="mt-2 text-xs text-muted">${esc(MOAT_TIP[r.band])}</p></button>`; })()}
      <section class="card p-5"><div class="flex items-baseline justify-between"><h2 class="text-xs font-medium text-muted">Open items</h2><a class="link text-xs" href="#/c/${c.id}/items">All</a></div>
        ${wi.length ? `<ul class="mt-2 space-y-2">${wi.map(i => `<li class="text-sm">${esc(i.text)}${i.verify ? ` <span class="chip bg-warn-bg text-warn">Verify</span>` : ""}</li>`).join("")}</ul>` : `<p class="mt-2 text-sm text-muted">None for this workflow.</p>`}</section>
    </aside></div>
  ${inputs}${delivery}`;
}
function moatSection(c, w) {
  const m = mkt(w), r = moat(w), ring = { Strong: "text-good", Fair: "text-ink", Thin: "text-warn", Exposed: "text-bad", "Not checked": "text-faint" }[r.band];
  const sel = (i, f, map, cur, lab) => `<select class="field py-1 text-xs" data-ch="alt" data-w="${w.id}" data-i="${i}" data-f="${f}" data-key="al-${m.alts[i].id}-${f}" aria-label="${lab}">${Object.entries(map).map(([k, v]) => opt(k, cur, Array.isArray(v) ? v[0] : v)).join("")}</select>`;
  const alt = (a, i) => `<li class="px-4 py-4">
    <div class="flex flex-wrap items-center gap-2"><input class="field w-full min-w-0 font-medium sm:w-auto sm:min-w-56 sm:flex-1" value="${esc(a.name)}" placeholder="Product, feature or do-it-yourself option" data-ch="alt" data-w="${w.id}" data-i="${i}" data-f="name" data-key="al-${a.id}-name" aria-label="Alternative">
      ${sel(i, "type", ATYPE, a.type, "Type")}${sel(i, "covers", COVER, a.covers, "How much of the workflow it covers")}${sel(i, "owned", OWNED, a.owned, "Does the client have it?")}</div>
    <div class="mt-2 grid gap-2 md:grid-cols-[12rem_minmax(0,1fr)]"><input class="field py-1 text-xs" value="${esc(a.cost)}" placeholder="What it costs" data-ch="alt" data-w="${w.id}" data-i="${i}" data-f="cost" data-key="al-${a.id}-cost" aria-label="Cost">
      <textarea rows="2" class="field py-1 text-xs" placeholder="If they say they already have this, we say..." data-ch="alt" data-w="${w.id}" data-i="${i}" data-f="reply" data-key="al-${a.id}-reply" aria-label="Our answer">${esc(a.reply)}</textarea></div>
    <div class="mt-2 flex justify-end gap-1">${a.owned === "maybe" ? `<button class="btn btn-ghost btn-sm" data-act="askalt" data-w="${w.id}" data-i="${i}">Ask the client</button>` : ""}<button class="btn btn-ghost btn-sm text-muted" data-act="delalt" data-w="${w.id}" data-i="${i}">Remove</button></div></li>`;
  return `<section id="moat" class="scroll-mt-24"><div class="flex flex-wrap items-baseline justify-between gap-2"><h2 class="h-section">Could they get this elsewhere?</h2><span class="text-xs text-muted">For the team. Never shown in Present.</span></div>
    <div class="card mt-3 overflow-hidden">
      <div class="grid gap-6 p-5 md:grid-cols-[15rem_minmax(0,1fr)]">
        <div><div class="text-xs font-medium text-muted">Moat score</div>
          <div class="mt-1 flex items-baseline gap-2"><span class="num text-4xl font-semibold tracking-tight ${ring}">${r.score === null ? "—" : r.score}</span>${r.score === null ? "" : `<span class="text-sm text-muted">/ 100</span>`}<span class="ml-1">${moatChip(r)}</span></div>
          <p class="mt-2 text-xs text-muted">${esc(MOAT_TIP[r.band])}</p>
          ${r.lines.length ? `<ul class="mt-3 space-y-1 border-t border-line pt-3 text-xs"><li class="flex justify-between gap-2"><span class="text-muted">Start</span><span class="num">100</span></li>${r.lines.map(l => `<li class="flex justify-between gap-2"><span class="min-w-0 text-muted">${esc(l[0])}</span><span class="num shrink-0 ${l[1] < 0 ? "text-bad" : "text-good"}">${l[1] > 0 ? "+" : "−"}${Math.abs(l[1])}</span></li>`).join("")}</ul>` : r.score !== null ? `<p class="mt-3 border-t border-line pt-3 text-xs text-muted">Checked; nothing found that does this.</p>` : ""}
          <div class="mt-4 flex flex-wrap items-center gap-2 text-xs">${m.checked ? `<span class="text-muted">Checked for ${esc(c.name)} ${dShort(m.checked)}</span>` : `<span class="text-warn">Template guess, not checked for ${esc(c.name)}</span>`}<button class="btn btn-sm" data-act="checkedalt" data-w="${w.id}">${m.checked ? "Checked again today" : "Mark as checked"}</button></div></div>
        <fieldset><legend class="text-xs font-medium text-muted">What LBC adds that a product doesn't</legend>
          <div class="mt-2 grid gap-2 sm:grid-cols-2">${Object.entries(EDGE).map(([k, l]) => `<label class="flex items-start gap-2 rounded-xl border px-3 py-2 text-sm ${m.edge.includes(k) ? "border-accent/40 bg-accent/5" : "border-line"}"><input type="checkbox" class="mt-0.5 accent-accent" data-ch="edge" data-w="${w.id}" data-e="${k}" data-key="ed-${w.id}-${k}" ${m.edge.includes(k) ? "checked" : ""}>${esc(l)}</label>`).join("")}</div>
          <p class="mt-3 text-xs text-muted">Score: start at 100, take off the best alternative's coverage (all 70, most 50, part 25), take off up to 20 if they have it or might, then add 10 for each thing we add, up to 40.</p></fieldset>
      </div>
      <div class="flex items-center justify-between border-t border-line bg-sunken/50 px-4 py-2"><h3 class="text-xs font-semibold text-muted">${m.alts.length ? `Products and options that overlap (${m.alts.length})` : "No overlapping products recorded"}</h3><button class="btn btn-sm" data-act="addalt" data-w="${w.id}">Add one</button></div>
      ${m.alts.length ? `<ul class="divide-y divide-line">${m.alts.map(alt).join("")}</ul>` : ""}
    </div></section>`;
}
function editor(c, w) {
  const ta = (n, l, v, h) => `<label class="block"><span class="label">${l}</span><textarea class="field min-h-28 w-full" name="${n}" ${h ? `placeholder="${h}"` : ""}>${esc(v)}</textarea></label>`;
  return `<div class="eyebrow">Editing</div><h1 class="mt-3 text-3xl font-semibold tracking-tight">${esc(w.title)}</h1>
  <form class="mt-6 max-w-4xl space-y-5" data-form="story" data-w="${w.id}">
    <div class="grid gap-4 md:grid-cols-2"><label><span class="label">Name</span><input class="field w-full" name="title" value="${esc(w.title)}" required></label><label><span class="label">One-line summary</span><input class="field w-full" name="sub" value="${esc(w.sub)}"></label></div>
    ${ta("story", "Story, in the client's own terms", w.story)}
    <div class="grid gap-4 md:grid-cols-2">${ta("today", "Today (one per line)", w.today.join("\n"))}${ta("ai", "With AI (one per line)", w.ai.join("\n"))}</div>
    ${ta("steps", "How it works: step | who provides it (one per line)", w.steps.map(s => s.join(" | ")).join("\n"), "Owner gets a text | Texting add-on")}
    ${ta("safe", "Safeguards (one per line)", w.safe.join("\n"))}
    <div class="flex gap-2"><button class="btn btn-primary">Save changes</button><button type="button" class="btn" data-act="canceledit">Cancel</button><span class="flex-1"></span><button type="button" class="btn text-bad" data-act="delwf" data-w="${w.id}">Remove workflow</button></div>
  </form>`;
}

/* ---------- delivery ---------- */
function delivery(c) {
  const ws = planWs(c), r = results(c), ms = metricsSummary(ws), live = ws.filter(w => w.phase === "Live").length, R = c.settings.realize / 100;
  const g = t => `<span class="text-gradient">${t}</span>`;
  const h = r.ratio !== null ? `Measured value is ${g(Math.round(r.ratio * 100) + "% of plan")} so far` : live ? "Live, with nothing measured yet" : ws.length ? "Nothing live yet" : "Nothing in the plan yet";
  const sub = [`${live} of ${plural(ws.length, "workflow")} live.`, ms.data ? `${ms.on} of ${plural(ms.n, "metric")} on target.` : ms.n ? "Baselines recorded; no results yet." : "No metrics yet.", r.partial ? `${mLong(r.partial.k)} so far: ${est(r.partial.v)} (${esc(r.partial.note || "part month")}).` : ""].join(" ");
  const wrow = w => {
    const m = w.metrics[0], st = m ? metricState(m) : null, sm = metricsSummary([w]), v = wfVal(w, R);
    return `<tr><td class="td max-md:self-center"><a class="font-medium hover:text-accent pointer-coarse:-my-2 pointer-coarse:inline-block pointer-coarse:py-2" href="#/c/${c.id}/w/${w.id}">${esc(w.title)}</a></td>
      <td class="td"><select class="field py-1 max-md:w-full" data-ch="wf" data-f="phase" data-w="${w.id}" data-key="dp-${w.id}" aria-label="Phase: ${esc(w.title)}">${PHASES.map(x => opt(x, w.phase)).join("")}</select></td>
      <td class="td num text-sm" data-l="Goes live">${w.start ? mShort(monthOf(c, w.start)) : "—"}</td>
      <td class="td text-sm" data-l="On target">${sm.n ? (sm.data ? `${sm.on} of ${sm.n}` : `0 of ${sm.n} measured`) : `<span class="text-muted">None set</span>`}</td>
      <td class="td full text-sm" data-l="Key metric">${m ? `${esc(m.name)}<div class="mt-1 flex items-center gap-2 text-xs text-muted"><span class="num">${m.base} → ${st.lat !== null ? `<b class="font-semibold text-ink">${st.lat}</b>` : "–"} → ${m.target}</span>${st.lat !== null ? `<span class="h-1.5 w-20 overflow-hidden rounded-full bg-line"><span class="bg-brand block h-full" style="width:${Math.round(st.p * 100)}%"></span></span>` : ""}</div>` : "—"}</td>
      <td class="td num text-right text-sm" data-l="Plan a month">${est((v.cash + (c.settings.countTime ? v.time : 0)) / 12)}</td></tr>`;
  };
  return `<div class="eyebrow">Delivery</div><h1 class="mt-3 max-w-4xl text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl">${h}</h1><p class="mt-3 max-w-3xl text-base text-muted sm:text-lg">${sub}</p>
  <dl class="mt-8 grid grid-cols-2 gap-6 md:grid-cols-4">${stat("Measured to date", est(r.mv), r.months ? `${plural(r.months, "full month")}` : "no full months yet")}${stat("Plan for the same months", est(r.pv), "before costs")}${stat("Signed LBC revenue", usd(signedMRR(c)), `a month; ${usd(fullMRR(c))} at full rollout`)}${stat("Metrics on target", ms.n ? `${ms.on} of ${ms.n}` : "—", ms.data < ms.n ? `${ms.n - ms.data} without results yet` : "")}</dl>
  <div class="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
    <section class="card min-w-0 p-5"><div class="flex flex-wrap items-baseline justify-between gap-3"><h2 class="h-section">Value per month</h2><div class="flex gap-4 text-xs text-muted"><span class="flex items-center gap-1.5"><span class="inline-block w-5 border-t-2 border-dashed border-accent"></span>Plan</span><span class="flex items-center gap-1.5"><span class="size-2.5 rounded-sm bg-ink"></span>Measured</span><span class="flex items-center gap-1.5"><span class="bg-hatch size-2.5 rounded-sm text-ink/60"></span>Part month</span></div></div>
      <p class="mt-1 text-xs text-muted">Both before tool and LBC costs, on the same basis: added profit${c.settings.countTime ? " plus freed time" : ""}.</p><div class="mt-3" data-chart="delivery" data-c="${c.id}"></div></section>
    <section class="card space-y-4 p-5"><h2 class="h-section">Next step</h2>
      <label class="block"><span class="label">What happens next</span><textarea class="field min-h-20 w-full" data-ch="next" data-f="text" data-key="nx-t">${esc(c.next.text)}</textarea></label>
      <div class="grid grid-cols-2 gap-3"><label><span class="label">Owner</span><input class="field w-full" value="${esc(c.next.owner)}" data-ch="next" data-f="owner" data-key="nx-o"></label><label><span class="label">Due</span><input type="date" class="field w-full" value="${esc(c.next.due)}" data-ch="next" data-f="due" data-key="nx-d"></label></div>
      <label class="block"><span class="label">Health note</span><input class="field w-full" value="${esc(c.healthNote)}" placeholder="Why it's at risk, if it is" data-ch="healthNote" data-key="hn"></label></section>
  </div>
  <section class="mt-10"><h2 class="h-section">Workflows in the plan</h2><div class="card mt-3 overflow-x-auto"><table class="rtable w-full"><thead><tr><th class="th">Workflow</th><th class="th">Phase</th><th class="th">Goes live</th><th class="th">On target</th><th class="th">Key metric</th><th class="th text-right">Plan a month</th></tr></thead><tbody>${ws.map(wrow).join("") || `<tr><td class="td text-sm text-muted" colspan="6">Nothing in the plan yet.</td></tr>`}</tbody></table></div></section>
  <section class="mt-10"><div class="flex items-baseline justify-between"><h2 class="h-section">Recent changes</h2><a class="link text-xs" href="#/c/${c.id}/history">Full plan history</a></div>${logList(c.log.slice(-6).reverse())}</section>`;
}
const LK = { version: "bg-sunken text-accent", status: "bg-sunken text-ink", milestone: "bg-good-bg text-good", decision: "bg-sunken text-plum", note: "border border-line text-muted", change: "border border-line text-muted" };
const logList = L => L.length ? `<ol class="card mt-3 divide-y divide-line">${L.map(l => `<li class="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 px-4 py-3 text-sm sm:grid-cols-[6rem_6.5rem_minmax(0,1fr)] sm:px-5"><span class="num text-xs text-muted">${dShort(l.d)}</span><span class="max-sm:justify-self-end"><span class="chip ${LK[l.kind] || LK.note}">${esc(l.kind[0].toUpperCase() + l.kind.slice(1))}</span></span><span class="max-sm:col-span-2">${esc(l.text)} <span class="text-xs text-muted">${esc(l.who)}</span></span></li>`).join("")}</ol>` : empty("Nothing logged yet.");

/* ---------- plan history ---------- */
function diffTable(rows) {
  if (!rows.length) return `<p class="px-5 py-4 text-sm text-muted">No differences.</p>`;
  return `<table class="w-full max-md:hidden"><thead><tr><th class="th">Area</th><th class="th">What</th><th class="th">Was</th><th class="th">Now</th></tr></thead><tbody>${rows.map(r => `<tr><td class="td text-sm font-medium">${esc(r[0])}</td><td class="td text-sm">${esc(r[1])}</td><td class="td num text-sm text-muted line-through decoration-line-strong">${esc(r[2])}</td><td class="td num text-sm">${esc(r[3])}</td></tr>`).join("")}</tbody></table>
  <ul class="divide-y divide-line md:hidden">${rows.map(r => `<li class="px-4 py-3 text-sm"><span class="font-medium">${esc(r[0])}</span> <span class="text-muted">· ${esc(r[1])}:</span> <span class="num text-muted line-through decoration-line-strong">${esc(r[2])}</span> → <span class="num">${esc(r[3])}</span></li>`).join("")}</ul>`;
}
function history(c) {
  const v = lastVersion(c), ch = unsaved(c), cur = summary(c);
  const opts = c.versions.map(x => [String(x.v), `v${x.v}, ${dShort(x.d)}`]).concat([["cur", "Current plan"]]);
  const cmp = UI.cmp[c.id] || { a: c.versions.length > 1 ? String(c.versions[c.versions.length - 2].v) : (v ? String(v.v) : "cur"), b: "cur" };
  const planFor = k => k === "cur" ? planOf(c) : JSON.parse((c.versions.find(x => String(x.v) === k) || v).snap);
  const pa = planFor(cmp.a), pb = planFor(cmp.b), sa = summary(withPlan(c, pa)), sb = summary(withPlan(c, pb));
  return `<div class="eyebrow">Plan history</div><h1 class="mt-3 max-w-5xl text-3xl font-semibold tracking-tight sm:text-4xl">${v ? `On version ${v.v}` : "No saved versions"}${ch.length ? `, with ${plural(ch.length, "unsaved change")}` : ""}</h1>
  <p class="mt-3 max-w-3xl text-base text-muted sm:text-lg">Save a version whenever the plan changes for a reason: a baseline comes in, the client changes scope, a price is confirmed. Year one is now ${usd(cur.net1)} net.</p>
  <section class="mt-8"><div class="flex flex-wrap items-center justify-between gap-2"><h2 class="h-section">Changes since ${v ? "v" + v.v : "the start"}</h2>${ch.length ? `<button class="btn btn-primary" data-act="saveversion">Save as v${(v ? v.v : 0) + 1}</button>` : ""}</div><div class="card mt-3 overflow-x-auto">${diffTable(ch)}</div></section>
  <section class="mt-10"><h2 class="h-section">Versions</h2><div class="card mt-3 overflow-x-auto"><table class="rtable w-full"><thead><tr><th class="th">Version</th><th class="th">Saved</th><th class="th">Why</th><th class="th text-right">Year-one net</th><th class="th text-right">Three-year net</th><th class="th"></th></tr></thead><tbody>
    ${c.versions.slice().reverse().map(x => { const sx = summary(withPlan(c, JSON.parse(x.snap))); return `<tr><td class="td num full text-sm font-medium">v${x.v}<span class="font-normal text-muted md:hidden"> · ${dShort(x.d)} · ${esc(x.who)}</span></td><td class="td text-sm max-md:hidden">${dShort(x.d)}<div class="text-xs text-muted">${esc(x.who)}</div></td><td class="td full max-w-lg text-sm">${esc(x.note)}</td><td class="td num text-right text-sm" data-l="Year-one net">${usd(sx.net1)}</td><td class="td num text-right text-sm" data-l="Three-year net">${usd(sx.net3)}</td><td class="td full text-right"><button class="btn btn-sm max-md:w-full" data-act="restore" data-v="${x.v}">Restore as current plan</button></td></tr>`; }).join("")}
    <tr class="bg-sunken/50"><td class="td text-sm font-medium max-md:col-span-2">Current<span class="font-normal text-muted md:hidden"> · ${ch.length ? "Unsaved" : "Same as v" + (v ? v.v : 0)}</span></td><td class="td text-sm text-muted max-md:hidden">${ch.length ? "Unsaved" : "Same as v" + (v ? v.v : 0)}</td><td class="td empty-md"></td><td class="td num text-right text-sm font-medium" data-l="Year-one net">${usd(cur.net1)}</td><td class="td num text-right text-sm font-medium" data-l="Three-year net">${usd(cur.net3)}</td><td class="td empty-md"></td></tr></tbody></table></div></section>
  <section class="mt-10"><h2 class="h-section">Compare</h2><div class="card mt-3"><div class="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 text-sm sm:px-5">
    <select class="field min-w-0 max-sm:flex-1" data-ch="cmp" data-f="a" data-key="cmpa" aria-label="Compare from">${opts.map(o => opt(o[0], cmp.a, o[1])).join("")}</select><span class="text-muted">to</span>
    <select class="field min-w-0 max-sm:flex-1" data-ch="cmp" data-f="b" data-key="cmpb" aria-label="Compare to">${opts.map(o => opt(o[0], cmp.b, o[1])).join("")}</select>
    <span class="hidden flex-1 sm:block"></span><span class="num text-muted max-sm:w-full">Year-one net ${usd(sa.net1)} → <b class="font-semibold text-ink">${usd(sb.net1)}</b> (${sb.net1 - sa.net1 >= 0 ? "+" : ""}${usd(sb.net1 - sa.net1)})</span></div>
    <div class="overflow-x-auto">${diffTable(diffPlans(pa, pb))}</div></div></section>
  <section class="mt-10"><h2 class="h-section">Change log</h2>
    <form class="mt-3 flex flex-wrap gap-2" data-form="log"><input class="field w-full min-w-0 sm:w-auto sm:min-w-64 sm:flex-1" name="text" placeholder="A note, decision or milestone" aria-label="Log entry" required><select class="field" name="kind" aria-label="Type">${["note", "decision", "milestone"].map(k => opt(k, "note", k[0].toUpperCase() + k.slice(1))).join("")}</select><button class="btn">Add</button></form>
    ${logList(c.log.slice().reverse())}</section>`;
}

/* ---------- open items ---------- */
function items(c) {
  const open = c.items.filter(i => !i.done), done = c.items.filter(i => i.done);
  // Below md each item is a card: question, answer, then workflow/owner/due, then the flags (CO-06).
  const row = i => `<tr class="${i.done ? "opacity-60" : ""}"><td class="td w-8 max-md:order-last max-md:col-span-2 max-md:w-auto"><label class="-m-2 flex cursor-pointer items-center gap-2 p-2 text-xs text-muted md:inline-flex"><input type="checkbox" class="accent-accent md:mt-2" data-ch="item" data-f="done" data-id="${i.id}" data-key="id-${i.id}" ${i.done ? "checked" : ""} aria-label="Settled"><span class="md:hidden">Settled</span></label></td>
    <td class="td full min-w-72 max-xl:min-w-52 max-md:min-w-0"><input class="field w-full ${i.done ? "line-through" : ""}" value="${esc(i.text)}" data-ch="item" data-f="text" data-id="${i.id}" data-key="it-${i.id}" aria-label="Question">
      <input class="field mt-2 w-full text-xs" value="${esc(i.answer)}" placeholder="Answer or decision" data-ch="item" data-f="answer" data-id="${i.id}" data-key="ia-${i.id}" aria-label="Answer">
      <div class="mt-2 hidden gap-2 md:max-xl:flex"><input class="field w-28 min-w-0 text-xs" value="${esc(i.owner)}" placeholder="Owner" data-ch="item" data-f="owner" data-id="${i.id}" data-key="io-${i.id}" aria-label="Owner"><input type="date" class="field min-w-0 text-xs ${i.due && i.due < TODAY && !i.done ? "border-bad text-bad" : ""}" value="${esc(i.due)}" data-ch="item" data-f="due" data-id="${i.id}" data-key="iu-${i.id}" aria-label="Due"></div></td>
    <td class="td full" data-l="Workflow"><select class="field max-w-48 max-xl:max-w-36 max-md:w-full max-md:max-w-none" data-ch="item" data-f="wf" data-id="${i.id}" data-key="iw-${i.id}" aria-label="Workflow">${opt("", i.wf || "", "Whole engagement")}${c.workflows.map(w => opt(w.id, i.wf || "", w.title)).join("")}</select></td>
    <td class="td md:max-xl:hidden" data-l="Owner"><input class="field w-28 max-md:w-full" value="${esc(i.owner)}" placeholder="Owner" data-ch="item" data-f="owner" data-id="${i.id}" data-key="io-${i.id}" aria-label="Owner"></td>
    <td class="td md:max-xl:hidden" data-l="Due"><input type="date" class="field max-md:w-full ${i.due && i.due < TODAY && !i.done ? "border-bad text-bad" : ""}" value="${esc(i.due)}" data-ch="item" data-f="due" data-id="${i.id}" data-key="iu-${i.id}" aria-label="Due"></td>
    <td class="td full"><label class="flex cursor-pointer items-center gap-1.5 text-xs pointer-coarse:min-h-[44px]"><input type="checkbox" class="accent-accent" data-ch="item" data-f="verify" data-id="${i.id}" data-key="iv-${i.id}" ${i.verify ? "checked" : ""}>Verify before building</label>
      <label class="mt-1.5 flex cursor-pointer items-center gap-1.5 text-xs pointer-coarse:min-h-[44px]"><input type="checkbox" class="accent-accent" data-ch="item" data-f="ask" data-id="${i.id}" data-key="ik-${i.id}" ${i.ask ? "checked" : ""}>Ask the client</label></td>
    <td class="td max-md:order-last max-md:text-right"><button class="btn btn-ghost btn-sm text-muted" data-act="delitem" data-id="${i.id}" aria-label="Delete item">Delete</button></td></tr>`;
  const head = `<thead><tr><th class="th"></th><th class="th">Question<span class="font-normal xl:hidden max-md:hidden">, owner and due</span></th><th class="th">Workflow</th><th class="th md:max-xl:hidden">Owner</th><th class="th md:max-xl:hidden">Due</th><th class="th">Flags</th><th class="th"></th></tr></thead>`;
  return `<div class="eyebrow">Open items</div><h1 class="mt-3 max-w-5xl text-3xl font-semibold tracking-tight sm:text-4xl">${open.length ? `${plural(open.length, "open question")}` : "Nothing open"}</h1>
  <p class="mt-3 max-w-3xl text-base text-muted sm:text-lg">${open.filter(i => i.verify).length} must be verified before we build or quote. Items marked "Ask the client" appear in Present mode as what we need from them.</p>
  <form class="mt-8 flex flex-wrap items-center gap-2" data-form="item"><input class="field w-full min-w-0 sm:w-auto sm:min-w-72 sm:flex-1" name="text" placeholder="A question to settle" aria-label="New question" required><select class="field min-w-0 max-sm:flex-1" name="wf" aria-label="Workflow">${opt("", "", "Whole engagement")}${c.workflows.map(w => opt(w.id, "", w.title)).join("")}</select><label class="flex cursor-pointer items-center gap-1.5 text-sm pointer-coarse:min-h-[44px]"><input type="checkbox" name="verify" class="accent-accent">Verify</label><button class="btn btn-primary">Add</button></form>
  <section class="mt-6"><div class="card overflow-x-auto"><table class="rtable w-full">${head}<tbody>${open.map(row).join("") || `<tr><td class="td text-sm text-muted" colspan="7">Nothing open.</td></tr>`}</tbody></table></div></section>
  ${done.length ? `<section class="mt-10"><h2 class="h-section">Settled</h2><div class="card mt-3 overflow-x-auto"><table class="rtable w-full">${head}<tbody>${done.map(row).join("")}</tbody></table></div></section>` : ""}`;
}

/* ---------- present mode (client-safe) ---------- */
function slides(c) {
  const out = [{ t: "summary" }];
  if (results(c).months || results(c).partial) out.push({ t: "results" });
  planWs(c).sort((a, b) => a.start - b.start).forEach(w => out.push({ t: "wf", w }));
  out.push({ t: "next" });
  return out;
}
const presentIndex = (c, w) => Math.max(0, slides(c).findIndex(s => s.w === w));
function present(c, n) {
  const sl = slides(c), i = Math.max(0, Math.min(n, sl.length - 1)), cur = sl[i], s = summary(c), R = c.settings.realize / 100;
  const mut = "text-night-muted";
  let body = "";
  if (cur.t === "summary") {
    const H = headline(c, s);
    const facts = c.facts.filter(f => f.kind !== "confirm");
    body = `<div class="eyebrow text-rose">Prepared for ${esc(c.name)}</div><h1 class="mt-4 max-w-5xl text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.05] tracking-tight lg:mt-5">${H.h}</h1><p class="mt-4 max-w-4xl text-lg sm:text-xl ${mut}">${H.sub}</p>
      <div class="mt-8 rounded-3xl border border-night-line bg-night-2 p-5 sm:p-8 lg:mt-6 lg:p-6">${breakdown(c, s, true)}</div>
      <div class="mt-10 grid gap-10 lg:mt-6 lg:grid-cols-2"><div class="lg:order-2"><h2 class="text-lg font-semibold">When each part goes live</h2><div class="mt-4">${gantt(c, s.ws.slice().sort((a, b) => a.start - b.start), true)}</div></div><div><h2 class="text-lg font-semibold">What we heard</h2><ul class="mt-4 space-y-3">${facts.map(f => `<li class="flex gap-3"><span class="mt-2.5 size-1.5 shrink-0 rounded-full bg-rose"></span><span>${esc(f.text)}</span></li>`).join("") || `<li class="${mut}">Nothing yet.</li>`}</ul></div></div>`;
  } else if (cur.t === "results") {
    const r = results(c), ws = planWs(c).filter(w => w.metrics.length);
    body = `<div class="eyebrow text-rose">Results so far</div><h1 class="mt-4 text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.05] tracking-tight">${r.ratio !== null ? `<span class="text-gradient">${est(r.mv)}</span> measured, against ${est(r.pv)} planned` : "First results are in"}</h1>
      <p class="mt-4 max-w-3xl text-lg sm:text-xl ${mut}">${r.months ? `Across ${plural(r.months, "full month")}, before tool and LBC costs.` : ""}${r.partial ? ` ${mLong(r.partial.k)} so far: ${est(r.partial.v)}.` : ""}</p>
      <div class="mt-8 rounded-3xl border border-night-line bg-night-2 p-4 sm:p-6"><div data-chart="delivery" data-c="${c.id}" data-dark="1"></div></div>
      <div class="mt-10 grid gap-6 md:grid-cols-2">${ws.flatMap(w => w.metrics.map(m => { const st = metricState(m); return `<div class="rounded-2xl border border-night-line p-5"><div class="text-sm ${mut}">${esc(m.name)}</div><div class="num mt-2 text-3xl font-semibold">${st.lat !== null ? st.lat : "–"}<span class="text-base font-normal ${mut}">${m.unit === "%" ? "%" : m.unit ? " " + esc(UNIT[m.unit] || m.unit) : ""}</span></div><div class="mt-1 text-sm ${mut}">from ${m.base}, target ${m.target}${st.on ? ", target met" : ""}</div></div>`; })).join("")}</div>`;
  } else if (cur.t === "wf") {
    const w = cur.w, v = wfVal(w, R), cost = (+w.tool || 0) + (w.billable ? +c.fees.perAuto || 0 : 0), k = planWs(c).sort((a, b) => a.start - b.start).indexOf(w) + 1;
    const stats = `<dl class="grid grid-cols-1 gap-5 rounded-3xl border border-night-line p-5 sm:grid-cols-3 sm:p-6 lg:grid-cols-1 lg:self-start">${[["Added profit a year", est(v.cash)], ["Staff time freed", hours(v.hrs).replace(" hours", "") + `<span class="text-base font-normal ${mut}"> hrs a year</span>`], ["Cost a month", usd(cost)]].map(([l, x]) => `<div class="min-w-0"><dt class="text-sm ${mut}">${l}</dt><dd class="num mt-1 text-3xl font-semibold">${x}</dd></div>`).join("")}</dl>`;
    const rot = w.flow && FLOWS[w.flow] && !sessionStorage.getItem("cm-rot") ? (sessionStorage.setItem("cm-rot", "1"), `<p class="mt-4 hidden items-center gap-2 rounded-full border border-night-line px-4 py-2 text-sm ${mut} pointer-coarse:portrait:flex"><span aria-hidden="true">↻</span>Turn sideways for the full timeline</p>`) : "";
    body = `<div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(14rem,18rem)] lg:gap-12"><div class="min-w-0"><div class="eyebrow text-rose">${String(k).padStart(2, "0")}</div><h1 class="mt-3 text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight">${esc(w.title)}</h1><p class="mt-4 max-w-4xl text-lg leading-relaxed sm:text-xl ${mut}">${esc(w.story || w.sub)}</p></div>${stats}</div>
      ${w.flow && FLOWS[w.flow] ? `${rot}<div class="mt-8 rounded-3xl border border-night-line bg-night-2 p-4 sm:p-6">${race(FLOWS[w.flow], c, true, "p-" + w.id)}</div>` : ""}
      <div class="mt-10 grid gap-10 md:grid-cols-2"><div><h2 class="text-sm font-semibold uppercase tracking-[0.14em] ${mut}">Today</h2><ul class="mt-3 space-y-2">${w.today.map(x => `<li class="${mut}">${esc(x)}</li>`).join("")}</ul></div><div><h2 class="text-sm font-semibold uppercase tracking-[0.14em] text-rose">With AI</h2><ul class="mt-3 space-y-2">${w.ai.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div></div>
      ${w.steps.length ? `<details class="mt-10" open><summary class="flex min-h-[44px] cursor-pointer items-center text-lg font-semibold">How it works</summary><ol class="mt-3 divide-y divide-night-line rounded-2xl border border-night-line">${w.steps.map((x, j) => `<li class="flex flex-wrap items-baseline gap-x-5 gap-y-1 px-5 py-3"><span class="num text-sm font-semibold text-rose">${String(j + 1).padStart(2, "0")}</span><span class="flex-1">${esc(x[0])}</span><span class="text-sm ${mut}">${esc(x[1])}</span></li>`).join("")}</ol></details>` : ""}
      ${w.safe.length ? `<details class="mt-8"><summary class="flex min-h-[44px] cursor-pointer items-center text-lg font-semibold">Safeguards</summary><ul class="mt-3 grid gap-3 md:grid-cols-2">${w.safe.map(x => `<li class="rounded-2xl border border-night-line px-5 py-3">${esc(x)}</li>`).join("")}</ul></details>` : ""}
      ${w.inputs.length ? `<details class="mt-8"><summary class="flex min-h-[44px] cursor-pointer items-center text-sm ${mut} hover:text-night-ink">The numbers behind this</summary><table class="mt-3 w-full text-sm"><tbody>${w.inputs.map(x => `<tr class="border-b border-night-line"><td class="py-2 pr-4">${esc(x.label)}</td><td class="num py-2 pr-4 text-right">${esc(fmtIn(x))}</td><td class="py-2 text-right">${kindChip(x.kind, true)}</td></tr>`).join("")}</tbody></table></details>` : ""}`;
  } else {
    const lat = laterWs(c).filter(w => w.model !== "none"), asks = c.items.filter(x => x.ask && !x.done);
    body = `<div class="eyebrow text-rose">Getting started</div><h1 class="mt-4 text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight">What it takes</h1>
      <dl class="mt-8 grid gap-6 rounded-3xl border border-night-line bg-night-2 p-5 sm:p-8 md:grid-cols-3">${[["To start", usd(c.fees.oneTime), "one-time, per project"], ["Month 1", usd(s.m1Cost), "your tools plus LBC"], ["Once everything is live", usd(s.fullCost) + `<span class="text-base font-normal ${mut}"> a month</span>`, s.lastStart ? "from " + mLong(monthOf(c, s.lastStart)) : ""]].map(([l, x, nn]) => `<div><dt class="text-sm ${mut}">${l}</dt><dd class="num mt-1 text-3xl font-semibold">${x}</dd><dd class="mt-1 text-sm ${mut}">${nn}</dd></div>`).join("")}</dl>
      <p class="mt-4 text-sm ${mut}">Tools and AI subscriptions are in your name and paid by you. LBC charges ${usd(c.fees.perAuto)} a month for each automation we run and look after.</p>
      <div class="mt-10 grid gap-10 lg:grid-cols-2"><div><h2 class="text-lg font-semibold">What we need from you</h2><ul class="mt-4 space-y-3">${asks.map(x => `<li class="flex gap-3"><span class="mt-2.5 size-1.5 shrink-0 rounded-full bg-rose"></span><span>${esc(x.text)}</span></li>`).join("") || `<li class="${mut}">Nothing outstanding.</li>`}</ul></div>
      <div><h2 class="text-lg font-semibold">Possible later</h2>${lat.length ? `<ul class="mt-4 divide-y divide-night-line">${lat.map(w => { const v = wfVal(w, R); return `<li class="flex items-baseline justify-between gap-4 py-3"><span>${esc(w.title)}<span class="block text-sm ${mut}">${esc(w.sub)}</span></span><span class="num shrink-0 text-sm ${mut}">${v.cash ? est(v.cash) + " a year" : hours(v.hrs) + " a year"}</span></li>`; }).join("")}</ul><p class="mt-3 text-sm ${mut}">Rough estimates, not in the numbers above.</p>` : `<p class="mt-4 ${mut}">Nothing else planned yet.</p>`}</div></div>`;
  }
  const exit = `#/c/${c.id}/${cur.t === "wf" ? "w/" + cur.w.id : defaultTab(c)}`, nb = "border-night-line bg-night-2 text-night-ink hover:bg-night-line";
  const hint = !sessionStorage.getItem("cm-keys");
  return `<div class="min-h-screen bg-night text-night-ink" data-present>
    <header class="p-chrome sticky top-0 z-20 flex items-center gap-3 border-b border-night-line bg-night/90 pb-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur short:static sm:gap-4 sm:px-8 sm:py-4 short:py-2">
      <span class="flex items-center gap-2">${logo("h-8 w-auto sm:h-10")}<span class="hidden text-xs font-medium uppercase tracking-[0.3em] text-night-ink sm:inline">Innovation</span></span>
      <span class="flex-1"></span>
      <nav class="hidden items-center sm:flex" aria-label="Slides">${sl.map((x, j) => `<a href="#/present/${c.id}/${j}" class="group flex items-center px-1 py-5 -my-5" aria-label="Slide ${j + 1}" ${j === i ? 'aria-current="true"' : ""}><span class="block h-1.5 rounded-full ${j === i ? "bg-brand w-8" : "w-4 bg-night-line group-hover:bg-night-muted"}"></span></a>`).join("")}</nav>
      <span class="num whitespace-nowrap text-sm text-night-muted">${i + 1} / ${sl.length}</span>
      <button class="btn btn-sm hidden ${nb} pointer-fine:inline-flex" data-act="fullscreen" aria-pressed="${!!document.fullscreenElement}" title="Full screen (F)">${document.fullscreenElement ? "Exit full screen" : "Full screen"}</button>
      <a class="btn btn-sm ${nb} pointer-coarse:min-w-[44px]" href="${exit}">Exit</a></header>
    <main class="mx-auto max-w-6xl px-5 pb-32 pt-8 text-lg sm:px-8 sm:pt-14 lg:pt-7 short:pb-24 short:pt-6">${body}</main>
    <nav class="p-chrome fixed inset-x-0 bottom-0 flex items-center justify-between gap-3 border-t border-night-line bg-night/90 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-3 backdrop-blur sm:px-8 sm:pt-4 short:left-auto short:right-[max(0.75rem,env(safe-area-inset-right))] short:bottom-[max(0.75rem,env(safe-area-inset-bottom))] short:border-0 short:bg-transparent short:p-0 short:backdrop-blur-none" aria-label="Slide navigation">
      ${i > 0 ? `<a class="btn ${nb} pointer-coarse:px-5" href="#/present/${c.id}/${i - 1}">← Back</a>` : "<span></span>"}
      <span class="text-center text-xs text-night-muted short:hidden">${hint ? `<span class="pointer-coarse:hidden">Arrow keys move between slides; F for full screen; Esc exits</span>` : ""}<span class="pointer-fine:hidden">Swipe or tap the arrows</span></span>
      ${i < sl.length - 1 ? `<a class="btn border-transparent bg-night-ink text-night hover:bg-white pointer-coarse:px-5" href="#/present/${c.id}/${i + 1}">Next →</a>` : "<span></span>"}</nav></div>`;
}

/* Present helpers: swipe, full screen, keep the screen awake, hide the controls when idle. */
const P = { x: 0, y: 0, ok: false, idle: null };
document.addEventListener("pointerdown", e => {
  const r = route(); if (!r.present || e.pointerType === "mouse") { P.ok = false; return; }
  P.ok = !e.target.closest("[data-race], details, button, a, input, select, textarea"); P.x = e.clientX; P.y = e.clientY;
});
document.addEventListener("pointerup", e => {
  if (!P.ok) return; P.ok = false;
  const r = route(); if (!r.present) return;
  const dx = e.clientX - P.x, dy = e.clientY - P.y, n = slides(r.c).length;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(`#/present/${r.c.id}/${dx < 0 ? Math.min(n - 1, r.n + 1) : Math.max(0, r.n - 1)}`);
});
function toggleFull() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => toast("Full screen isn't available here"));
}
document.addEventListener("fullscreenchange", () => { idleReset(); if (route().present) render(); });
function idleReset() {
  document.documentElement.classList.remove("cm-idle"); clearTimeout(P.idle);
  if (document.fullscreenElement && route().present) P.idle = setTimeout(() => document.documentElement.classList.add("cm-idle"), 3000);
}
["pointermove", "keydown", "pointerdown"].forEach(t => document.addEventListener(t, idleReset, { passive: true }));
async function wake(on) {
  try {
    if (on && !UI.wake && navigator.wakeLock && document.visibilityState === "visible") { UI.wake = await navigator.wakeLock.request("screen"); UI.wake.addEventListener("release", () => { UI.wake = null; }); }
    if (!on && UI.wake) { const w = UI.wake; UI.wake = null; await w.release(); }
  } catch (e) { UI.wake = null; }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && route().present) wake(true); });

/* ---------- modals and toasts ---------- */
function modal(title, inner) {
  $("#modal").innerHTML = `<div class="fixed inset-0 z-40 flex items-end justify-center bg-ink/30 backdrop-blur-sm sm:items-center sm:p-4" data-act="closemodal"><div class="card flex max-h-[90dvh] w-full max-w-lg flex-col overflow-y-auto rounded-b-none p-5 pb-0 shadow-xl shadow-ink/10 sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl sm:p-6 sm:pb-0" role="dialog" aria-modal="true" aria-labelledby="mh"><h2 id="mh" class="text-lg font-semibold tracking-tight">${title}</h2>${inner}</div></div>`;
  setTimeout(() => { const f = $("#modal input, #modal textarea, #modal select"); if (f) f.focus(); }, 0);
}
const closeModal = () => { $("#modal").innerHTML = ""; };
const mfoot = (label, cls) => `<div class="sticky bottom-0 -mx-5 mt-6 flex justify-end gap-2 border-t border-line bg-card px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:px-6 sm:pb-6"><button type="button" class="btn" data-act="closemodal">Cancel</button><button class="btn ${cls || "btn-primary"}">${label}</button></div>`;
function toast(msg, undo) {
  clearTimeout(UI.tt);
  const t = $("#toast"), pres = !!route().present;
  t.classList.toggle("max-sm:bottom-[calc(6rem+env(safe-area-inset-bottom))]", pres); t.classList.toggle("sm:bottom-28", pres);
  t.innerHTML = `<div class="pointer-events-auto flex max-w-[calc(100vw-2rem)] items-center gap-4 rounded-2xl bg-ink px-5 py-2.5 text-sm text-white shadow-lg sm:rounded-full" role="status">${esc(msg)}${undo ? `<button class="-my-2 shrink-0 px-3 py-2 font-semibold text-rose hover:text-coral pointer-coarse:min-h-[44px]" data-act="undo">Undo</button>` : ""}</div>`;
  UI.tt = setTimeout(() => { $("#toast").innerHTML = ""; if (undo) UI.undo = null; }, 7000);
}

/* ---------- events ---------- */
const ctx = () => { const r = route(); return r; };
const wfOf = (c, id) => c.workflows.find(w => w.id === id);
const ACT = {
  closemodal: (el, e) => { if (e.target === el || el.tagName === "BUTTON") closeModal(); },
  openrow: (el, e) => { if (e.target.closest("a, button, input, select, textarea, label")) return; if (getSelection().toString()) return; go(el.dataset.href); },
  sort: el => { const k = el.dataset.k; UI.sort = { k, dir: UI.sort.k === k ? -UI.sort.dir : 1 }; render(); },
  filter: el => { UI.filter = el.dataset.k; render(); },
  run: el => runFlow(el.dataset.id),
  drawer: () => { UI.drawer = !UI.drawer; render(); if (UI.drawer) { const f = $("#drawer a, #drawer button"); if (f) f.focus(); } else { const b = $('[data-act="drawer"]'); if (b) b.focus(); } },
  gomoat: () => { UI.goMoat = true; },
  tovc: (el, e) => { e.preventDefault(); const x = $("#vc"); if (x) x.scrollIntoView({ behavior: "smooth", block: "start" }); },
  fullscreen: () => toggleFull(),
  undo: () => { if (UI.undo) { S = JSON.parse(UI.undo); UI.undo = null; save(); $("#toast").innerHTML = ""; render(); } },
  export: () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: "application/json" })); a.download = `client-mind-${TODAY}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); },
  reset: () => commit(null, () => { S = seed(); }, { undo: true, toast: "Sample data restored" }),
  newclient: () => modal("New client", `<form class="mt-4 space-y-4" data-form="newclient">
    <label class="block"><span class="label">Business name</span><input class="field w-full" name="name" required placeholder="Riverside Dental"></label>
    <div class="grid grid-cols-2 gap-3"><label><span class="label">Start from</span><select class="field w-full" name="tpl">${Object.entries(TPL_NAMES).map(([k, l]) => opt(k, "vet", l + (k === "blank" ? "" : " workflows"))).join("")}</select></label>
    <label><span class="label">Stage</span><select class="field w-full" name="stage">${STAGES.slice(0, 3).map(s => opt(s, "Prospect")).join("")}</select></label></div>
    <div class="grid grid-cols-2 gap-3"><label><span class="label">Industry</span><input class="field w-full" name="industry" placeholder="Dental practice"></label><label><span class="label">Location</span><input class="field w-full" name="location" placeholder="Columbus, GA"></label></div>
    <label class="block"><span class="label">Main software</span><input class="field w-full" name="software" placeholder="What they run the business on"></label>
    <p class="text-xs text-muted">Templates start with generic copy and LBC estimates. Replace them with what you learn about this client.</p>${mfoot("Create client")}</form>`),
  addwf: () => { const r = ctx(); modal("Add workflow", `<form class="mt-4 space-y-4" data-form="addwf"><label class="block"><span class="label">Start from</span><select class="field w-full" name="tpl">${opt("custom", "", "Blank workflow")}${Object.entries(TPL).map(([k, a]) => `<optgroup label="${esc(TPL_NAMES[k])}">${a.map(t => opt(t.key, "", t.title)).join("")}</optgroup>`).join("")}</select></label>
    <label class="block"><span class="label">Name (optional)</span><input class="field w-full" name="title" placeholder="Keep the template's name"></label>${mfoot("Add workflow")}</form>`); void r; },
  edit: el => { UI.edit = el.dataset.w; render(); window.scrollTo(0, 0); },
  canceledit: () => { UI.edit = null; render(); },
  delwf: el => { const { c } = ctx(), w = wfOf(c, el.dataset.w); UI.edit = null; commit(c, () => { c.workflows = c.workflows.filter(x => x !== w); }, { undo: true, log: ["change", `Removed workflow: ${w.title}`], toast: `Removed ${w.title}`, render: false }); go(`#/c/${c.id}/proposal`); },
  delfact: el => { const { c } = ctx(); commit(c, () => { c.facts.splice(+el.dataset.i, 1); }, { undo: true, toast: "Fact removed" }); },
  delitem: el => { const { c } = ctx(); commit(c, () => { c.items = c.items.filter(i => i.id !== el.dataset.id); }, { undo: true, toast: "Item deleted" }); },
  delmetric: el => { const { c } = ctx(), w = wfOf(c, el.dataset.w), m = w.metrics[+el.dataset.i]; commit(c, () => { w.metrics.splice(+el.dataset.i, 1); }, { undo: true, log: ["change", `Removed metric from ${w.title}: ${m.name}`], toast: "Metric removed" }); },
  addmetric: el => modal("Add metric", `<form class="mt-4 space-y-4" data-form="metric" data-w="${el.dataset.w}"><label class="block"><span class="label">What you'll measure</span><input class="field w-full" name="name" required placeholder="Minutes from text to approval"></label>
    <div class="grid grid-cols-3 gap-3"><label><span class="label">Baseline</span><input class="field num w-full" type="number" step="any" name="base" required></label><label><span class="label">Target</span><input class="field num w-full" type="number" step="any" name="target" required></label><label><span class="label">Unit</span><select class="field w-full" name="unit">${[["", "Count"], ["%", "%"], ["min", "Minutes"], ["h", "Hours"], ["d", "Days"]].map(u => opt(u[0], "", u[1])).join("")}</select></label></div>
    <label class="block"><span class="label">Better when it goes</span><select class="field w-full" name="better">${opt("down", "down", "Down")}${opt("up", "down", "Up")}</select></label>${mfoot("Add metric")}</form>`),
  tomoat: () => { const x = $("#moat"); if (x) x.scrollIntoView({ behavior: "smooth", block: "start" }); },
  addalt: el => { const { c } = ctx(), w = wfOf(c, el.dataset.w); commit(c, () => { mkt(w).alts.push(A("", "product", "most", "maybe", "", "")); }); setTimeout(() => { const x = $$(`[data-ch=alt][data-w="${w.id}"][data-f=name]`).pop(); if (x) x.focus(); }, 30); },
  delalt: el => { const { c } = ctx(), w = wfOf(c, el.dataset.w); commit(c, () => { mkt(w).alts.splice(+el.dataset.i, 1); }, { undo: true, toast: "Alternative removed" }); },
  checkedalt: el => { const { c } = ctx(), w = wfOf(c, el.dataset.w); commit(c, () => { mkt(w).checked = TODAY; }, { log: ["note", `Checked ${w.title} against existing products: ${moat(w).score === null ? "nothing found" : "moat " + moat(w).score}`], toast: "Marked as checked today" }); },
  askalt: el => { const { c } = ctx(), w = wfOf(c, el.dataset.w), a = mkt(w).alts[+el.dataset.i]; commit(c, () => { c.items.push({ id: uid(), text: `Do you already use ${(a.name || "a product for this").replace(/\s*\(.*\)\s*$/, "")}, or anything like it?`, wf: w.id, verify: true, ask: true, done: false, answer: "", owner: "", due: "" }); }, { toast: "Added to open items as a question for the client" }); },
  saveversion: () => { const { c } = ctx(), v = lastVersion(c), ch = unsaved(c); modal(`Save plan version ${(v ? v.v : 0) + 1}`, `<form class="mt-4" data-form="version"><div class="max-h-56 overflow-y-auto rounded-xl border border-line">${diffTable(ch)}</div>
    <label class="mt-4 block"><span class="label">What changed, and why</span><textarea class="field min-h-24 w-full" name="note" required placeholder="Baseline came in lower than the owner's guess"></textarea></label>${mfoot("Save version")}</form>`); },
  restore: el => { const { c } = ctx(), v = c.versions.find(x => String(x.v) === el.dataset.v), p = JSON.parse(v.snap);
    commit(c, () => { const keep = new Map(c.workflows.map(w => [w.id, w])); c.fees = p.fees; c.settings = p.settings;
      c.workflows = p.workflows.map(w => { const o = keep.get(w.id) || {}; const acts = new Map((o.metrics || []).map(m => [m.id, m.act])); return Object.assign(w, { market: o.market || w.market || { alts: [], edge: [], checked: "" }, phase: o.phase || "Not started", measured: o.measured || {}, notes: o.notes || "", metrics: w.metrics.map(m => Object.assign(m, { act: acts.get(m.id) || {} })) }); });
    }, { undo: true, log: ["change", `Restored the plan from v${v.v}`], toast: `Plan restored from v${v.v}` }); },
};
const CH = {
  stage: el => { const { c } = ctx(), o = c.stage; commit(c, () => { c.stage = el.value; }, { log: ["status", `Stage changed from ${o} to ${el.value}`] }); },
  health: el => { const { c } = ctx(), o = c.health; commit(c, () => { c.health = el.value; }, { log: ["status", `Health changed from ${o} to ${el.value}`] }); },
  healthNote: el => { const { c } = ctx(); commit(c, () => { c.healthNote = el.value; }, { render: false }); },
  next: el => { const { c } = ctx(); commit(c, () => { c.next[el.dataset.f] = el.value; }); },
  realize: el => { const { c } = ctx(); commit(c, () => { c.settings.realize = +el.value; }); },
  countTime: el => { const { c } = ctx(); commit(c, () => { c.settings.countTime = el.checked; }); },
  planStart: el => { const { c } = ctx(); if (!/^\d{4}-\d{2}$/.test(el.value)) { el.value = c.settings.start; return; } commit(c, () => { c.settings.start = el.value; }); },
  fee: el => { const { c } = ctx(); commit(c, () => { c.fees[el.dataset.f] = Math.max(0, +el.value || 0); }); },
  wf: el => {
    const { c } = ctx(), w = wfOf(c, el.dataset.w), f = el.dataset.f, o = w[f];
    let val = el.type === "checkbox" ? el.checked : el.value;
    if (f === "start") val = +val; if (f === "tool") val = Math.max(0, +val || 0);
    const lg = f === "phase" ? ["status", `${w.title}: phase changed from ${o} to ${val}`] : f === "scope" ? ["change", `${w.title} moved from ${SCOPE[o]} to ${SCOPE[val]}`] : null;
    commit(c, () => { w[f] = val; }, { log: lg, render: f !== "notes" });
  },
  in: el => {
    const { c } = ctx(), w = wfOf(c, el.dataset.w), x = w.inputs[+el.dataset.i];
    let v = el.value === "" ? NaN : +el.value;
    if (!isFinite(v)) { el.value = x.v; toast("Enter a number"); return; }
    v = Math.max(0, x.max !== undefined ? Math.min(x.max, v) : v);
    commit(c, () => { x.v = v; });
  },
  alt: el => { const { c } = ctx(), w = wfOf(c, el.dataset.w); commit(c, () => { mkt(w).alts[+el.dataset.i][el.dataset.f] = el.value; }, { render: el.tagName === "SELECT" || el.dataset.f === "name" }); },
  edge: el => { const { c } = ctx(), w = wfOf(c, el.dataset.w), m = mkt(w), k = el.dataset.e; commit(c, () => { m.edge = el.checked ? [...new Set([...m.edge, k])] : m.edge.filter(x => x !== k); }); },
  kind: el => { const { c } = ctx(), w = wfOf(c, el.dataset.w); commit(c, () => { w.inputs[+el.dataset.i].kind = el.value; }); },
  src: el => { const { c } = ctx(), w = wfOf(c, el.dataset.w); commit(c, () => { w.inputs[+el.dataset.i].src = el.value; }, { render: false }); },
  metric: el => { const { c } = ctx(), w = wfOf(c, el.dataset.w), m = w.metrics[+el.dataset.i]; commit(c, () => { if (el.value === "") delete m.act[el.dataset.k]; else m.act[el.dataset.k] = +el.value; }); },
  meas: el => { const { c } = ctx(), w = wfOf(c, el.dataset.w), k = el.dataset.k; commit(c, () => { if (el.value === "") delete w.measured[k]; else w.measured[k] = Object.assign(w.measured[k] || {}, { v: Math.max(0, +el.value) }); }); },
  partial: el => { const { c } = ctx(), w = wfOf(c, el.dataset.w), k = el.dataset.k; if (!w.measured[k]) { el.checked = false; toast("Enter the measured value first"); return; } commit(c, () => { w.measured[k].partial = el.checked; if (el.checked && !w.measured[k].note) w.measured[k].note = "part month"; }); },
  cmp: el => { const { c } = ctx(); const cur = UI.cmp[c.id] || { a: c.versions.length > 1 ? String(c.versions[c.versions.length - 2].v) : "cur", b: "cur" }; cur[el.dataset.f] = el.value; UI.cmp[c.id] = cur; render(); },
  item: el => {
    const { c } = ctx(), i = c.items.find(x => x.id === el.dataset.id), f = el.dataset.f, val = el.type === "checkbox" ? el.checked : el.value;
    const lg = f === "done" ? ["decision", val ? `Settled: ${i.text}${i.answer ? " (" + i.answer + ")" : ""}` : `Reopened: ${i.text}`] : null;
    commit(c, () => { i[f] = f === "wf" ? (val || null) : val; }, { log: lg, render: ["done", "verify", "wf", "due"].includes(f) });
  },
  import: el => {
    const f = el.files && el.files[0]; if (!f) return;
    f.text().then(t => { const d = JSON.parse(t); if (!d || !Array.isArray(d.clients)) throw new Error("bad"); migrate(d);
      if (CLOUD) { commit(null, () => { d.clients.forEach(c => { const i = S.clients.findIndex(x => x.id === c.id); if (i >= 0) S.clients[i] = c; else S.clients.push(c); }); }, { undo: true, toast: `Imported ${plural(d.clients.length, "client")}` }); }
      else commit(null, () => { S = d; }, { undo: true, toast: "Data imported" });
      go("#/"); }).catch(() => toast("That file isn't Client Mind data"));
  },
};
const FORMS = {
  newclient: (f, d) => {
    const name = d.get("name").trim(); if (!name) return;
    const tpl = d.get("tpl"), id = (name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "client") + "-" + uid().slice(0, 3);
    const nm = ymStr(ym(TODAY.slice(0, 7)) + 1);
    const c = { id, name, industry: d.get("industry").trim() || TPL_NAMES[tpl], location: d.get("location").trim(), software: d.get("software").trim() || "Not recorded yet", pms: d.get("software").trim(),
      owner: ME, contact: "", stage: d.get("stage"), health: "On track", healthNote: "", next: { text: "Research the business and book a discovery call", owner: ME, due: "" },
      settings: { realize: 70, countTime: false, start: nm }, fees: { oneTime: 500, perAuto: 500 }, workflows: (TPL[tpl] || []).map(t => mkWf(t)),
      facts: [], items: [], log: [{ d: TODAY, who: ME, kind: "status", text: "Client created" }], versions: [], updated: TODAY };
    c.versions = [{ v: 1, d: TODAY, who: ME, note: "Starting point from the " + TPL_NAMES[tpl].toLowerCase() + " template", snap: JSON.stringify(planOf(c)) }];
    S.clients.push(c); save(); closeModal(); go(`#/c/${id}/proposal`);
  },
  addwf: (f, d) => { const { c } = ctx(), w = mkWf(tplByKey(d.get("tpl"))), t = d.get("title").trim(); if (t) w.title = t; closeModal(); commit(c, () => { c.workflows.push(w); }, { log: ["change", `Added workflow: ${w.title}`], render: false }); go(`#/c/${c.id}/w/${w.id}`); },
  version: (f, d) => { const { c } = ctx(), note = d.get("note").trim(); if (!note) return; const v = (lastVersion(c) ? lastVersion(c).v : 0) + 1; closeModal(); commit(c, () => { c.versions.push({ v, d: TODAY, who: ME, note, snap: JSON.stringify(planOf(c)) }); }, { log: ["version", `Saved v${v}: ${note}`], toast: `Saved as v${v}` }); },
  metric: (f, d) => { const { c } = ctx(), w = wfOf(c, f.dataset.w), m = M(d.get("name").trim(), d.get("unit"), +d.get("base"), +d.get("target"), d.get("better")); closeModal(); commit(c, () => { w.metrics.push(m); }, { log: ["change", `Added metric to ${w.title}: ${m.name}`] }); },
  story: (f, d) => { const { c } = ctx(), w = wfOf(c, f.dataset.w), lines = n => d.get(n).split("\n").map(s => s.trim()).filter(Boolean);
    UI.edit = null; commit(c, () => { w.title = d.get("title").trim() || w.title; w.sub = d.get("sub").trim(); w.story = d.get("story").trim(); w.today = lines("today"); w.ai = lines("ai"); w.safe = lines("safe"); w.steps = lines("steps").map(l => { const p = l.split("|"); return [p[0].trim(), (p[1] || "").trim()]; }); }, { log: ["change", `Edited the story and steps: ${w.title}`], toast: "Changes saved" }); },
  fact: (f, d) => { const { c } = ctx(), t = d.get("text").trim(); if (!t) return; commit(c, () => { c.facts.push({ text: t, kind: d.get("kind"), src: d.get("src").trim() }); }); },
  log: (f, d) => { const { c } = ctx(), t = d.get("text").trim(); if (!t) return; commit(c, () => { addLog(c, d.get("kind"), t); }); },
  item: (f, d) => { const { c } = ctx(), t = d.get("text").trim(); if (!t) return; commit(c, () => { c.items.push({ id: uid(), text: t, wf: d.get("wf") || null, verify: !!d.get("verify"), ask: false, done: false, answer: "", owner: "", due: "" }); }); },
};
document.addEventListener("click", e => { const el = e.target.closest("[data-act]"); if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el, e); });
document.addEventListener("change", e => { const el = e.target.closest("[data-ch]"); if (el && CH[el.dataset.ch]) CH[el.dataset.ch](el, e); });
document.addEventListener("input", e => {
  const el = e.target;
  if (el.dataset.in === "q") { UI.q = el.value; later(render); }
  if (el.dataset.in === "realize") { const o = $("#realize-v"); if (o) o.textContent = el.value + "%"; }
});
document.addEventListener("toggle", e => { const d = e.target; if (d.dataset && d.dataset.ctl) UI.ctlOpen[d.dataset.ctl] = d.open; }, true);
// Scrolling over a focused number field shouldn't change its value (CO-19).
document.addEventListener("wheel", e => { const a = document.activeElement; if (a && a.type === "number" && e.target === a) a.blur(); }, { passive: true });
window.addEventListener("resize", () => { if (UI.wide !== undefined && UI.wide !== matchMedia("(min-width: 768px)").matches && !document.activeElement.matches("input, select, textarea")) later(render); });
document.addEventListener("submit", e => { const f = e.target.closest("[data-form]"); if (!f) return; e.preventDefault(); if (FORMS[f.dataset.form]) FORMS[f.dataset.form](f, new FormData(f)); });
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && $("#modal").innerHTML) { closeModal(); return; }
  if (e.key === "Escape" && UI.drawer) { ACT.drawer(); return; }
  const r = route();
  if (r.present && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
    const n = slides(r.c).length;
    if (["ArrowRight", "ArrowLeft", "PageDown", "PageUp"].includes(e.key)) sessionStorage.setItem("cm-keys", "1");
    if ((e.key === "f" || e.key === "F") && !e.metaKey && !e.ctrlKey && !e.altKey) { toggleFull(); return; }
    if (e.key === "Escape" && document.fullscreenElement) return;
    if (e.key === "ArrowRight" || e.key === "PageDown") go(`#/present/${r.c.id}/${Math.min(n - 1, r.n + 1)}`);
    if (e.key === "ArrowLeft" || e.key === "PageUp") go(`#/present/${r.c.id}/${Math.max(0, r.n - 1)}`);
    if (e.key === "Escape") go(`#/c/${r.c.id}/${defaultTab(r.c)}`);
  }
  if (e.key === "Tab" && ($("#modal").innerHTML || UI.drawer)) {
    const sc = $("#modal").innerHTML ? "#modal" : "#drawer", f = $$(`${sc} a, ${sc} button, ${sc} input, ${sc} select, ${sc} textarea`).filter(x => x.offsetParent !== null), first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});
if (CLOUD) cloudBoot(); else { save(); render(); }
