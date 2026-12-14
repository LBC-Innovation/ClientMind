/* Client Mind hosted mode: staff sign-in and saving to Supabase.
   Only active when the build set window.CM_CONFIG (dist/index.html). Each client is one row in
   public.clients; RLS lets only people on public.staff read or write. Changes are saved per
   client about half a second after the last edit; if two people edit the same client at once,
   the last save wins for that client. */

function gate() {
  const box = inner => `<main class="grid min-h-screen place-items-center px-5"><div class="w-full max-w-sm">
    <div class="mb-8 flex items-center gap-3">${logo("h-10 w-auto")}<span class="leading-tight"><span class="block text-lg font-semibold tracking-tight">Client Mind</span><span class="block text-[10px] font-medium uppercase tracking-[0.22em] text-muted">LBC Innovation</span></span></div>
    <div class="card p-6">${inner}</div></div></main>`;
  if (CLOUD.user && CLOUD.err) return box(`<h1 class="text-lg font-semibold">${CLOUD.denied ? "No access yet" : "Couldn't load clients"}</h1>
    <p class="mt-2 text-sm text-muted">${esc(CLOUD.err)}</p>
    <div class="mt-5 flex gap-2">${CLOUD.denied ? "" : `<button class="btn btn-primary" data-act="cloudretry">Try again</button>`}<button class="btn" data-act="signout">Sign out</button></div>`);
  if (CLOUD.user || CLOUD.loading) return box(`<p class="text-sm text-muted" role="status">Loading clients…</p>`);
  return box(`<h1 class="text-lg font-semibold">Sign in</h1><p class="mt-1 text-sm text-muted">For LBC Innovation staff.</p>
    <form class="mt-5 space-y-3" data-form="signin">
      <label class="block"><span class="label">Email</span><input name="email" type="email" autocomplete="username" required class="field w-full" value="${esc(CLOUD.email || "")}" ${CLOUD.email ? "" : "autofocus"}></label>
      <label class="block"><span class="label">Password</span><input name="password" type="password" autocomplete="current-password" required class="field w-full"></label>
      ${CLOUD.signinErr ? `<p class="text-sm text-bad" role="alert">${esc(CLOUD.signinErr)}</p>` : ""}
      <button class="btn btn-primary w-full justify-center" ${CLOUD.signing ? "disabled" : ""}>${CLOUD.signing ? "Signing in…" : "Sign in"}</button>
    </form>`);
}

async function cloudBoot() {
  CLOUD.loading = true; render();
  const { data } = await CLOUD.sb.auth.getSession();
  CLOUD.loading = false;
  await cloudUser(data.session ? data.session.user : null);
  // Don't call Supabase inside this callback (it can deadlock the auth lock); defer instead.
  CLOUD.sb.auth.onAuthStateChange((ev, session) => {
    const u = session ? session.user : null;
    if ((u && u.id) === (CLOUD.user && CLOUD.user.id)) return;
    setTimeout(() => cloudUser(u), 0);
  });
}

async function cloudUser(u) {
  CLOUD.user = u; CLOUD.ready = false; CLOUD.err = ""; CLOUD.denied = false;
  S = { clients: [] }; CLOUD.saved = {};
  if (!u) { ME = "You"; render(); return; }
  render();
  const st = await CLOUD.sb.from("staff").select("email,name").maybeSingle();
  if (st.error) { CLOUD.err = "Supabase said: " + st.error.message; render(); return; }
  if (!st.data) { CLOUD.denied = true; CLOUD.err = `${u.email} isn't on the Client Mind staff list. Ask an admin to add it.`; render(); return; }
  CLOUD.staff = st.data; ME = st.data.name || u.email.split("@")[0];
  await cloudLoad();
}

async function cloudLoad() {
  CLOUD.err = "";
  const { data, error } = await CLOUD.sb.from("clients").select("id,data").order("id");
  if (error) { CLOUD.err = "Supabase said: " + error.message; render(); return; }
  S = migrate({ clients: data.map(r => r.data) });
  CLOUD.saved = Object.fromEntries(S.clients.map(c => [c.id, JSON.stringify(c)]));
  CLOUD.ready = true; UI.savedAt = null; UI.undo = null;
  render();
}

function cloudQueue() {
  if (!CLOUD.ready) return;
  clearTimeout(CLOUD.t); CLOUD.t = setTimeout(cloudPush, 600); showSaved();
}

async function cloudPush() {
  CLOUD.t = null;
  if (CLOUD.busy) { CLOUD.again = true; return; }
  CLOUD.busy = true; showSaved();
  const now = Object.fromEntries(S.clients.map(c => [c.id, JSON.stringify(c)]));
  const up = Object.keys(now).filter(id => CLOUD.saved[id] !== now[id]);
  const del = Object.keys(CLOUD.saved).filter(id => !(id in now));
  try {
    if (up.length) { const { error } = await CLOUD.sb.from("clients").upsert(up.map(id => ({ id, data: JSON.parse(now[id]) }))); if (error) throw error; }
    if (del.length) { const { error } = await CLOUD.sb.from("clients").delete().in("id", del); if (error) throw error; }
    up.forEach(id => { CLOUD.saved[id] = now[id]; }); del.forEach(id => { delete CLOUD.saved[id]; });
    CLOUD.err = ""; UI.savedAt = new Date();
  } catch (e) {
    CLOUD.err = e.message || "network error";
    clearTimeout(CLOUD.retry); CLOUD.retry = setTimeout(cloudPush, 5000);
  }
  CLOUD.busy = false; showSaved();
  if (CLOUD.again) { CLOUD.again = false; cloudPush(); }
}

const pending = () => CLOUD && CLOUD.ready && (CLOUD.t || CLOUD.busy || CLOUD.err);
window.addEventListener("beforeunload", e => { if (pending()) { e.preventDefault(); e.returnValue = ""; } });

Object.assign(ACT, {
  signout: async () => {
    if (pending() && !confirm("Some changes haven't saved yet. Sign out anyway?")) return;
    clearTimeout(CLOUD.t); clearTimeout(CLOUD.retry); CLOUD.t = null;
    await CLOUD.sb.auth.signOut(); await cloudUser(null); go("#/");
  },
  cloudretry: () => cloudUser(CLOUD.user),
  reset: () => toast("Reset is only in the offline demo"),
  samples: () => commit(null, () => { seed().clients.forEach(c => { if (!client(c.id)) S.clients.push(c); }); }, { undo: true, toast: "Sample clients added" }),
});

FORMS.signin = async (f, d) => {
  CLOUD.email = String(d.get("email")).trim(); CLOUD.signing = true; CLOUD.signinErr = ""; render();
  const { error } = await CLOUD.sb.auth.signInWithPassword({ email: CLOUD.email, password: String(d.get("password")) });
  CLOUD.signing = false;
  if (error) { CLOUD.signinErr = error.message === "Invalid login credentials" ? "That email and password don't match." : error.message; render(); const p = $("#app [name=password]"); if (p) p.focus(); }
  // On success, onAuthStateChange loads the data.
};
