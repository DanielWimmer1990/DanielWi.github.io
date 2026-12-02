/* PADELZONE Mängeldokumentation – Single-Page-App (Vanilla JS + Supabase) */
(() => {
  "use strict";
  const CFG = window.PZ_CONFIG;
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const BUCKET = "maengel-fotos";
  const $app = document.getElementById("app");

  const TAG = 86400000;
  const geplantDate = (m) => (m.geplant_fuer ? new Date(m.geplant_fuer + "T00:00:00") : null);
  const istGeplant = (m) => m.status !== "erledigt" && !!m.geplant_fuer && geplantDate(m) > new Date();
  const startOf = (m) => { const g = geplantDate(m), c = new Date(m.created_at); return g && g > c ? g : c; };
  const tageOffen = (m) => Math.floor((Date.now() - startOf(m)) / TAG);
  const istUeber = (m) => m.status !== "erledigt" && !istGeplant(m) && tageOffen(m) > (S.cfg?.ueberfaellig_tage ?? 7);
  const fmtTag = (d) => new Date(d + "T00:00:00").toLocaleDateString("de-AT", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
  const fmtDauer = (ms) => {
    const hStd = ms / 3600000, d = ms / TAG;
    if (d < 1) return "unter 1 Tag";
    const t = d < 10 ? Math.round(d * 10) / 10 : Math.round(d);
    return String(t).replace(".", ",") + (t === 1 ? " Tag" : " Tage");
  };
  const STATUS = { offen: "Offen", in_bearbeitung: "In Bearbeitung", erledigt: "Erledigt" };
  const PRIO = { 1: "dringend", 2: "wichtig", 3: "nachrangig" };

  const S = { session: null, me: null, standorte: [], profiles: [], list: [], urlCache: new Map(), recovery: false,
    filter: load("pz_filter2", { scope: "alle", status: "aktiv", standort: "", prio: "", ma: "", zeit: "", ueber: "", q: "" }) };

  // ---------- Helpers ----------
  function load(k, d) { try { const v = localStorage.getItem(k); return v ? { ...d, ...JSON.parse(v) } : d; } catch { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  function lget(k) { try { return localStorage.getItem(k); } catch { return null; } }
  function lset(k, v) { try { localStorage.setItem(k, v); } catch {} }
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const qs = (sel, el = document) => el.querySelector(sel);
  const qsa = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const fmtDate = (d) => new Date(d).toLocaleString("de-AT", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const fmtDay = (d) => new Date(d).toLocaleDateString("de-AT", { day: "2-digit", month: "2-digit", year: "2-digit" });
  const initials = (n) => (n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join("");
  const isAdmin = () => S.me?.role === "admin" && S.me?.aktiv;
  const shortStandort = (n) => (n || "").replace(/^Padelzone\s+/i, "");
  const nameOf = (id) => S.profiles.find((p) => p.id === id)?.full_name || "Unbekannt";
  const canEdit = (m) => isAdmin() || m.created_by === S.me?.id;
  const canStatus = (m) => canEdit(m) || m.zugewiesen_an === S.me?.id;
  const aktiveMA = () => S.profiles.filter((p) => p.aktiv).sort((x, y) => x.full_name.localeCompare(y.full_name, "de"));
  const maOptions = (sel) => `<option value="">– niemand –</option>` + aktiveMA().map((p) => `<option value="${p.id}" ${p.id === sel ? "selected" : ""}>${h(p.full_name)}${p.id === S.me?.id ? " (ich)" : ""}</option>`).join("");

  let toastT;
  function toast(msg, err = false) {
    const t = document.getElementById("toast");
    t.textContent = msg; t.className = "show" + (err ? " err" : "");
    clearTimeout(toastT); toastT = setTimeout(() => (t.className = ""), err ? 4500 : 2600);
  }
  function fail(e) { console.error(e); toast(e?.message || String(e), true); }

  const I = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
    alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    pin: '<path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
    filter: '<path d="M3 6h18M7 12h10M10 18h4"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/>',
    clip: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/>',
  };
  const ic = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

  // ---------- Layout ----------
  function shell({ title, sub = "PADELZONE Mängel", back = null, actions = "", body, nav = true }) {
    const r = location.hash || "#/";
    const act = (p) => (p === "#/" ? r === "#/" || r === "" : r.startsWith(p)) ? "active" : "";
    $app.innerHTML = `
      <header class="topbar">
        ${back ? `<a class="icon-btn" href="${back}" aria-label="Zurück">${ic("back")}</a>` : ""}
        <div class="title">${sub === "PADELZONE Mängel" ? `<img class="logo-sm" src="icons/logo.png" alt="padelzone">` : `<div class="sub">${h(sub)}</div>`}<h1>${h(title)}</h1></div>
        ${actions}
      </header>
      <main id="main">${body}</main>
      ${nav ? `<nav class="bottomnav">
        <a href="#/neu" class="nav-new ${act("#/neu")}">${ic("plus")}Neuer Mangel</a>
        <a href="#/" data-home class="${act("#/")} ${S.ueberN ? "alarm" : ""}" id="navmaengel">${ic("list")}Mängel<span class="nav-badge ${S.badge ? "" : "hidden"}" id="navbadge">${S.badge || ""}</span></a>
        <a href="#/profil" class="${act("#/profil") || act("#/admin") || act("#/auswertung")}">${ic("user")}Profil</a>
      </nav>` : ""}`;
    window.scrollTo(0, 0);
    const home = qs("[data-home]");
    if (home) home.onclick = (e) => {
      Object.assign(S.filter, { status: "aktiv", prio: "", ueber: "", standort: "", ma: "", zeit: "", scope: "alle", q: "" });
      save("pz_filter2", S.filter);
      if (!location.hash || location.hash === "#/") { e.preventDefault(); listView(); }
    };
  }
  const loading = () => `<div class="loading"><div class="spinner"></div></div>`;

  function sheet(html, onMount) {
    const bg = document.createElement("div");
    bg.className = "sheet-bg";
    bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.addEventListener("click", (e) => { if (e.target === bg) close(); });
    qsa("[data-close]", bg).forEach((b) => b.addEventListener("click", close));
    onMount?.(bg, close);
    return close;
  }

  function lightbox(src) {
    const d = document.createElement("div");
    d.className = "lightbox";
    d.innerHTML = `<button class="icon-btn" aria-label="Schließen">${ic("x")}</button><img src="${h(src)}" alt="Foto">`;
    d.addEventListener("click", () => d.remove());
    document.body.appendChild(d);
  }

  // ---------- Data ----------
  async function loadMe() {
    const { data, error } = await sb.from("profiles").select("*").eq("id", S.session.user.id).maybeSingle();
    if (error) throw error;
    S.me = data;
  }
  async function loadBase() {
    const [st, pr, cf] = await Promise.all([
      sb.from("standorte").select("*").order("name"),
      sb.from("profiles").select("id, full_name, email, role, aktiv, alle_sehen, benachrichtigen, mail_zuweisung, created_at").order("full_name"),
      sb.from("einstellungen").select("*").eq("id", 1).maybeSingle(),
    ]);
    if (cf.data) S.cfg = cf.data;
    if (st.error) throw st.error;
    if (pr.error) throw pr.error;
    S.standorte = st.data; S.profiles = pr.data;
  }
  async function signedUrls(paths) {
    const need = paths.filter((p) => { const c = S.urlCache.get(p); return !c || c.exp < Date.now(); });
    if (need.length) {
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(need, 3600);
      if (!error) data.forEach((d) => d.signedUrl && S.urlCache.set(d.path, { url: d.signedUrl, exp: Date.now() + 3500e3 }));
    }
    return paths.map((p) => S.urlCache.get(p)?.url || "");
  }

  async function compress(file) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      const max = 1600, sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
      return blob || file;
    } catch { return file; }
  }
  async function uploadPhotos(mangelId, files) {
    for (const f of files) {
      const blob = await compress(f);
      const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
      const path = `${mangelId}/${crypto.randomUUID()}.${ext}`;
      const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || "image/jpeg" });
      if (up.error) throw up.error;
      const ins = await sb.from("fotos").insert({ mangel_id: mangelId, path });
      if (ins.error) throw ins.error;
    }
  }

  // ---------- Auth screens ----------
  function authView(mode = "login", msg = "") {
    const titles = { login: "Anmelden", register: "Registrieren", forgot: "Passwort vergessen" };
    $app.innerHTML = `
      <div class="auth">
        <div class="hero">
          <img class="logo big" src="icons/logo.png" alt="padelzone">
          <div class="hero-sub">Mängeldokumentation</div>
        </div>
        <div class="panel"><div class="panel-inner">
          <h2 style="margin:0 0 16px;font-size:20px;font-weight:800">${titles[mode]}</h2>
          ${msg ? `<div class="alert info" style="margin-bottom:14px">${h(msg)}</div>` : ""}
          <form id="authForm" autocomplete="on">
            ${mode === "register" ? `<div class="field"><label for="fn">Vor- und Nachname</label><input class="input" id="fn" name="name" required autocomplete="name"></div>` : ""}
            <div class="field"><label for="em">E-Mail</label><input class="input" id="em" type="email" name="email" required autocomplete="username" inputmode="email"></div>
            ${mode !== "forgot" ? `<div class="field"><label for="pw">Passwort</label><input class="input" id="pw" type="password" name="password" required minlength="8" autocomplete="${mode === "login" ? "current-password" : "new-password"}">${mode === "register" ? `<div class="hint">Mindestens 8 Zeichen</div>` : ""}</div>` : ""}
            ${mode === "register" ? `<div class="field"><label for="pw2">Passwort wiederholen</label><input class="input" id="pw2" type="password" name="password2" required minlength="8" autocomplete="new-password"></div>` : ""}
            <button class="btn block" type="submit">${mode === "login" ? "Einloggen" : mode === "register" ? "Registrieren" : "Link senden"}</button>
          </form>
          <div class="center" style="margin-top:14px;display:flex;flex-direction:column;gap:2px">
            ${mode !== "login" ? `<button class="linkbtn" data-mode="login">Zurück zum Login</button>` : `
              <button class="linkbtn" data-mode="forgot">Passwort vergessen?</button>
              <button class="linkbtn" data-mode="register">Noch kein Zugang? Jetzt registrieren</button>`}
          </div>
        </div></div>
      </div>`;
    qsa("[data-mode]").forEach((b) => b.addEventListener("click", () => authView(b.dataset.mode)));
    qs("#authForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = new FormData(e.target), btn = qs("button[type=submit]", e.target);
      btn.disabled = true;
      try {
        const email = String(f.get("email")).trim();
        if (mode === "login") {
          const { error } = await sb.auth.signInWithPassword({ email, password: f.get("password") });
          if (error) throw new Error(error.message === "Invalid login credentials" ? "E-Mail oder Passwort falsch" : error.message);
        } else if (mode === "register") {
          if (String(f.get("password")).length < 8) throw new Error("Das Passwort muss mindestens 8 Zeichen haben");
          if (f.get("password") !== f.get("password2")) throw new Error("Die Passwörter stimmen nicht überein");
          const { data, error } = await sb.auth.signUp({ email, password: f.get("password"),
            options: { data: { full_name: String(f.get("name")).trim() }, emailRedirectTo: location.href.split("#")[0] } });
          if (error) throw new Error(/already registered/i.test(error.message) ? "Diese E-Mail-Adresse ist bereits registriert" : error.message);
          if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error("Diese E-Mail-Adresse ist bereits registriert");
          if (!data.session) {
            const intern = /@padelzone\.at$/i.test(email);
            authView("login", `Fast geschafft! Wir haben dir eine E-Mail an ${email} geschickt. Klicke auf den Link darin, um deine Registrierung abzuschließen.` +
              (intern ? " Danach kannst du dich sofort einloggen." : " Danach schaltet ein Admin deinen Zugang frei."));
          }
        } else {
          const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] });
          if (error) throw error;
          authView("login", "Falls ein Konto existiert, wurde ein Link zum Zurücksetzen verschickt.");
        }
      } catch (err) { fail(err); } finally { btn.disabled = false; }
    });
  }

  function pendingView() {
    $app.innerHTML = `
      <div class="auth"><div class="hero"><img class="logo big" src="icons/logo.png" alt="padelzone">
        <h1>Fast <em>geschafft</em></h1><p>Hallo ${h(S.me?.full_name)}, dein Zugang wurde angelegt und muss noch von einem Admin freigeschaltet werden.</p></div>
        <div class="panel"><div class="panel-inner">
          <div class="alert info" style="margin-bottom:16px">${ic("lock")} Sobald du freigeschaltet bist, kannst du Mängel erfassen.</div>
          <div class="btn-row"><button class="btn dark" id="chk">${ic("refresh")} Erneut prüfen</button><button class="btn ghost" id="lo">Abmelden</button></div>
        </div></div></div>`;
    qs("#chk").onclick = () => boot();
    qs("#lo").onclick = () => sb.auth.signOut();
  }

  function recoveryView() {
    sheet(`<h3>Neues Passwort festlegen</h3>
      <form id="rf"><div class="field"><label>Neues Passwort</label><input class="input" type="password" name="pw" minlength="8" required autocomplete="new-password"></div>
      <button class="btn block">Speichern</button></form>`, (el, close) => {
      qs("#rf", el).onsubmit = async (e) => {
        e.preventDefault();
        const { error } = await sb.auth.updateUser({ password: new FormData(e.target).get("pw") });
        if (error) return fail(error);
        S.recovery = false; close(); toast("Passwort geändert");
      };
    });
  }

  // ---------- List ----------
  async function listView() {
    const F = S.filter;
    const othersVisible = isAdmin() || S.me.alle_sehen;
    shell({
      title: "Mängelübersicht",
      actions: `        <button class="icon-btn" id="rel" aria-label="Aktualisieren">${ic("refresh")}</button>`,
      body: loading(),
    });
    qs("#rel").onclick = () => { S.list = []; listView(); };

    try {
      const { data, error } = await sb.from("maengel")
        .select("*, standorte(name), fotos(path, created_at)")
        .order("created_at", { ascending: false }).limit(1000);
      if (error) throw error;
      S.list = data;
      setBadge(data.filter(meinOffen).length);
      setUeber(data.filter(relevantUeber).length);
      setTimeout(ensurePush, 1200);
    } catch (e) { fail(e); qs("#main").innerHTML = `<div class="empty"><b>Laden fehlgeschlagen</b>${h(e.message)}</div>`; return; }

    const anyOthers = S.list.some((m) => m.created_by !== S.me.id);
    const anyMine = S.list.some((m) => m.zugewiesen_an === S.me.id);
    const showScope = othersVisible || anyOthers || anyMine;
    if (!showScope) F.scope = "alle";

    const render = () => {
      if (!["aktiv", "offen", "in_bearbeitung", "erledigt", "geplant"].includes(F.status)) F.status = "aktiv";
      save("pz_filter2", F);
      const archiv = F.status === "erledigt", planView = F.status === "geplant";
      const q = F.q.trim().toLowerCase();
      const base = S.list.filter((m) =>
        (F.scope === "alle" || (F.scope === "meine" && m.created_by === S.me.id) || (F.scope === "zugewiesen" && m.zugewiesen_an === S.me.id)) &&
        (!F.standort || (F.standort.startsWith("bl:") ? blOf(m.standort_id) === F.standort.slice(3) : String(m.standort_id) === F.standort)) &&
        (!F.prio || String(m.prioritaet) === F.prio) &&
        (!F.ma || (F.ma === "none" ? !m.zugewiesen_an : m.zugewiesen_an === F.ma)) &&
        (!F.zeit || new Date(m.created_at) >= zeitAb(F.zeit)) &&
        (!F.ueber || istUeber(m)) &&
        (!q || [m.beschreibung, m.ort, m.gewerk, m.standorte?.name, "#" + m.nr, nameOf(m.created_by), m.zugewiesen_an ? nameOf(m.zugewiesen_an) : ""].join(" ").toLowerCase().includes(q)));
      const cnt = { offen: 0, in_bearbeitung: 0, erledigt: 0, geplant: 0 };
      base.forEach((m) => (istGeplant(m) ? cnt.geplant++ : cnt[m.status]++));
      const items = base.filter((m) => planView ? istGeplant(m) : archiv ? m.status === "erledigt" : !istGeplant(m) && (F.status === "aktiv" ? m.status !== "erledigt" : m.status === F.status))
        .sort((a, b) => archiv ? new Date(b.erledigt_at || b.updated_at) - new Date(a.erledigt_at || a.updated_at)
          : planView ? geplantDate(a) - geplantDate(b)
          : a.prioritaet - b.prioritaet || startOf(b) - startOf(a));

      const usedStandorte = S.standorte.filter((s) => s.aktiv || S.list.some((m) => m.standort_id === s.id));
      const chips = [];
      if (F.scope !== "alle") chips.push(F.scope === "meine" ? "Von mir" : "Mir zugewiesen");
      if (F.standort) chips.push(F.standort.startsWith("bl:") ? "Ganz " + F.standort.slice(3) : shortStandort(S.standorte.find((x) => String(x.id) === F.standort)?.name));
      if (F.prio) chips.push("Prio " + F.prio);
      if (F.ma) chips.push(F.ma === "none" ? "nicht zugewiesen" : nameOf(F.ma));
      if (F.zeit) chips.push(ZEITEN[F.zeit]);
      if (F.ueber) chips.push("Überfällig");
      const nAktiv = chips.length;
      qs("#main").innerHTML = `
        <div class="stats four">
          <button class="stat s-offen ${F.status === "offen" && !F.prio ? "on" : ""}" data-st="offen"><div class="v">${cnt.offen}</div><div class="k">Offen</div></button>
          <button class="stat s-dringend ${F.prio === "1" ? "on" : ""} ${base.some((m) => m.status !== "erledigt" && !istGeplant(m) && m.prioritaet === 1) ? "alarm" : ""}" data-prio="1"><div class="v">${base.filter((m) => m.status !== "erledigt" && !istGeplant(m) && m.prioritaet === 1).length}</div><div class="k">Dringend</div></button>
          <button class="stat s-ueber ${F.ueber ? "on" : ""} ${base.some(istUeber) ? "alarm" : ""}" data-ueber="1"><div class="v">${base.filter(istUeber).length}</div><div class="k">Überfällig</div></button>
          <button class="stat s-arbeit ${F.status === "in_bearbeitung" && !F.prio ? "on" : ""}" data-st="in_bearbeitung"><div class="v">${cnt.in_bearbeitung}</div><div class="k">In Arbeit</div></button>
        </div>
        <div class="stats alerts one">
          <button class="stat s-erledigt ${F.status === "erledigt" && !F.prio ? "on" : ""}" data-st="erledigt"><div class="v">${cnt.erledigt}</div><div class="k">Erledigt</div></button>
        </div>
        <div class="seg" id="stseg">
          <button data-v="aktiv" class="${!archiv && !planView ? "on" : ""}">Aktuell<span class="n">${cnt.offen + cnt.in_bearbeitung}</span></button>
          <button data-v="geplant" class="${planView ? "on" : ""}">Geplant<span class="n">${cnt.geplant}</span></button>
          <button data-v="erledigt" class="${archiv ? "on" : ""}">${ic("check").replace("<svg", '<svg style="width:14px;height:14px;vertical-align:-2px;margin-right:4px"')}Erledigt<span class="n">${cnt.erledigt}</span></button>
        </div>
        ${F.status === "offen" || F.status === "in_bearbeitung" ? `<div class="filter-hint">Nur <b>${STATUS[F.status]}</b> · <button class="linkbtn" id="showall">alle aktuellen zeigen</button></div>` : ""}
        <div class="toolbar"><input class="input" id="q" type="search" placeholder="Suchen" value="${h(F.q)}">
          <button class="filter-btn ${nAktiv ? "on" : ""}" id="fbtn" aria-label="Filter">${ic("filter")}<span>Filter</span>${nAktiv ? `<b>${nAktiv}</b>` : ""}</button></div>
        ${nAktiv ? `<div class="filter-chips">${chips.map((c) => `<span class="fchip">${h(c)}</span>`).join("")}<button class="linkbtn" id="freset">zurücksetzen</button></div>` : ""}
        <div id="items">${items.length ? items.map(itemHtml).join("") : planView
          ? `<div class="empty">${ic("cal")}<b>Keine vorgeplanten Mängel</b>Beim Erfassen „Vorplanen“ aktivieren – der Mangel erscheint dann erst am gewählten Tag als offen.</div>`
          : archiv
          ? `<div class="empty">${ic("check")}<b>Noch keine erledigten Mängel</b>Sobald ein Mangel auf „Erledigt“ gesetzt wird, landet er hier.</div>`
          : `<div class="empty">${ic("check")}<b>Keine offenen Mängel</b>${S.list.length ? "Alles erledigt – oder Filter anpassen." : "Erfasse den ersten Mangel über den orangen Plus-Button."}</div>`}</div>
        ${!archiv && !planView && cnt.erledigt ? `<button class="archiv-link" id="toArchiv">${ic("check")}<span>Erledigte Mängel ansehen</span><b>${cnt.erledigt}</b></button>` : ""}
        ${archiv || planView ? `<button class="archiv-link" id="toAktiv">${ic("back")}<span>Zurück zu den aktuellen Mängeln</span></button>` : ""}`;

      qsa("#stseg button").forEach((b) => (b.onclick = () => { F.status = b.dataset.v; render(); }));
      const go = (st) => () => { F.status = st; render(); window.scrollTo(0, 0); };
      if (qs("#toArchiv")) qs("#toArchiv").onclick = go("erledigt");
      if (qs("#toAktiv")) qs("#toAktiv").onclick = go("aktiv");
      if (qs("#showall")) qs("#showall").onclick = go("aktiv");
      if (qs("#freset")) qs("#freset").onclick = () => { F.standort = F.prio = F.ma = F.zeit = F.ueber = ""; F.scope = "alle"; render(); };
      qs("#fbtn").onclick = () => {
        const sel = (id, label, opts, val) => `<div class="field"><label for="${id}">${label}</label><select class="input" id="${id}">${opts}</select></div>`;
        const o = (v, t, cur) => `<option value="${h(v)}" ${cur === v ? "selected" : ""}>${h(t)}</option>`;
        sheet(`<h3>Filter</h3>
          ${showScope ? sel("fsc", "Mängel", o("alle", "Alle", F.scope) + o("meine", "Von mir erfasst", F.scope) + o("zugewiesen", `Mir zugewiesen (${S.list.filter((m) => m.zugewiesen_an === S.me.id && m.status !== "erledigt").length} offen)`, F.scope)) : ""}
          ${sel("fs", "Standort", o("", "Alle Standorte", F.standort) + groupBL(usedStandorte).map(([b, l]) => `<optgroup label="${h(b)}">${BL.includes(b) ? o("bl:" + b, "Ganz " + b, F.standort) : ""}${l.map((s) => o(String(s.id), shortStandort(s.name), F.standort)).join("")}</optgroup>`).join(""))}
          ${sel("fp", "Priorität", o("", "Alle Prioritäten", F.prio) + [1, 2, 3].map((p) => o(String(p), `${p} – ${PRIO[p]}`, F.prio)).join(""))}
          ${sel("fm", "Zuständiger Mitarbeiter", o("", "Alle Mitarbeiter", F.ma) + o("none", "nicht zugewiesen", F.ma) + aktiveMA().map((p) => o(p.id, p.full_name, F.ma)).join(""))}
          ${sel("fz", "Erfasst", o("", "Beliebiges Datum", F.zeit) + Object.entries(ZEITEN).map(([k, v]) => o(k, v, F.zeit)).join(""))}
          ${sel("fu", `Überfällig (länger als ${S.cfg?.ueberfaellig_tage ?? 7} Tage offen)`, o("", "Alle anzeigen", F.ueber) + o("1", "Nur überfällige", F.ueber))}
          <div class="btn-row" style="margin-top:6px"><button class="btn ghost" id="fclr">Zurücksetzen</button><button class="btn" id="fok">Anzeigen</button></div>`, (el, close) => {
          qs("#fclr", el).onclick = () => { qsa("select", el).forEach((x) => (x.value = x.id === "fsc" ? "alle" : "")); };
          qs("#fok", el).onclick = () => {
            if (qs("#fsc", el)) F.scope = qs("#fsc", el).value;
            F.standort = qs("#fs", el).value; F.prio = qs("#fp", el).value; F.ma = qs("#fm", el).value; F.zeit = qs("#fz", el).value; F.ueber = qs("#fu", el).value;
            close(); render();
          };
        });
      };
      let tq; qs("#q").oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { F.q = e.target.value; const pos = e.target.selectionStart; render(); const n = qs("#q"); n.focus(); n.setSelectionRange(pos, pos); }, 250); };
      qsa(".stats [data-st]").forEach((b) => (b.onclick = () => { F.status = F.status === b.dataset.st && !F.prio ? "aktiv" : b.dataset.st; F.prio = ""; render(); }));
      qsa(".stats [data-ueber]").forEach((b) => (b.onclick = () => { F.ueber = F.ueber ? "" : "1"; if (F.ueber && F.status === "erledigt") F.status = "aktiv"; render(); }));
      qsa(".stats [data-prio]").forEach((b) => (b.onclick = () => { if (F.prio === "1") { F.prio = ""; } else { F.prio = "1"; if (F.status === "erledigt") F.status = "aktiv"; } render(); }));
    };
    render();
  }

  const ZEITEN = { heute: "Heute", "7": "Letzte 7 Tage", "30": "Letzte 30 Tage", "90": "Letzte 3 Monate", jahr: "Dieses Jahr" };
  function zeitAb(z) {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    if (z === "heute") return d;
    if (z === "jahr") return new Date(d.getFullYear(), 0, 1);
    d.setDate(d.getDate() - Number(z) + 1); return d;
  }

  function itemHtml(m) {
    const offen = m.status !== "erledigt", plan = istGeplant(m);
    const zu = m.zugewiesen_an ? (m.zugewiesen_an === S.me.id ? "Ich" : nameOf(m.zugewiesen_an)) : "";
    return `<a class="m-item ${plan ? "st-geplant" : "st-" + m.status} ${offen ? "" : "done"}" href="#/mangel/${m.id}">
      <div class="body">
        <div class="row1"><span class="loc">${h(shortStandort(m.standorte?.name))} · ${/^\d+$/.test(m.ort) ? "Court " : ""}${h(m.ort)}</span>${plan ? `<span class="badge geplant">${ic("cal")}${new Date(m.geplant_fuer + "T00:00:00").toLocaleDateString("de-AT", { day: "2-digit", month: "2-digit" })}</span>` : `<span class="badge ${m.status}">${m.status === "in_bearbeitung" ? "In Arbeit" : STATUS[m.status]}</span>`}</div>
        <div class="desc">${h(m.beschreibung)}</div>
        <div class="meta">
          <span>#${m.nr} · ${fmtDay(m.created_at)}</span>
          ${m.prioritaet === 1 && offen ? `<span class="badge p1">Dringend</span>` : ""}
          ${m.gesperrt && offen ? `<span class="badge lock">Gesperrt</span>` : ""}
          ${istUeber(m) ? `<span class="badge ueber">Überfällig · ${tageOffen(m)} T.</span>` : ""}
          ${m.fotos?.length ? `<span class="pics">${ic("camera")}${m.fotos.length}</span>` : ""}
          <span class="zu ${m.zugewiesen_an === S.me.id ? "me" : ""} ${zu ? "" : "none"}">${ic("user")}${zu ? h(zu) : "nicht zugewiesen"}</span>
        </div>
      </div></a>`;
  }

  function installCard() {
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    return `<div class="card"><h2>App auf den Startbildschirm</h2>
      ${standalone ? `<div class="alert ok">${ic("check")} Die App ist bereits installiert.</div>` : `
      <p style="margin:0 0 8px"><b>iPhone (Safari):</b> unten auf <b>Teilen</b> tippen und <b>„Zum Home-Bildschirm“</b> wählen.</p>
      <p style="margin:0 0 8px"><b>Android (Chrome):</b> Menü <b>⋮</b> → <b>„App installieren“</b>.</p>
      <p style="margin:0"><b>Samsung Internet:</b> in der Adressleiste das <b>Download-Symbol</b> antippen bzw. Menü → <b>„App installieren“</b>.</p>`}
    </div>`;
  }

  async function exportCsv() {
    const { data, error } = await sb.from("maengel").select("*, standorte(name), fotos(id)").order("nr");
    if (error) return fail(error);
    const rows = [["Nr", "Erfasst am", "Standort", "Court/Ort", "Beschreibung", "Status", "Priorität", "Beauftragtes Gewerk", "Gesperrt", "Erfasst von", "Zuständig", "Geplant ab", "Erledigt am", "Dauer (Tage)", "Überfällig", "Fotos"]];
    data.forEach((m) => rows.push([m.nr, fmtDate(m.created_at), m.standorte?.name, m.ort, m.beschreibung, STATUS[m.status], m.prioritaet, m.gewerk || "", m.gesperrt ? "ja" : "nein", nameOf(m.created_by), m.zugewiesen_an ? nameOf(m.zugewiesen_an) : "", m.geplant_fuer ? fmtTag(m.geplant_fuer) : "", m.erledigt_at ? fmtDate(m.erledigt_at) : "", m.erledigt_at ? String(((new Date(m.erledigt_at) - startOf(m)) / TAG).toFixed(1)).replace(".", ",") : "", istUeber(m) ? "ja" : "", m.fotos?.length || 0]));
    const csv = "﻿" + rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `Padelzone_Maengel_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- Form (neu / bearbeiten) ----------
  async function formView(id = null) {
    let m = { standort_id: Number(lget("pz_last_standort")) || "", ort: "", beschreibung: "", status: "offen", prioritaet: 2, gewerk: "", gesperrt: false, zugewiesen_an: null, geplant_fuer: null };
    let existingFotos = [];
    if (id) {
      shell({ title: "Mangel bearbeiten", back: `#/mangel/${id}`, body: loading(), nav: false });
      const { data, error } = await sb.from("maengel").select("*, fotos(id, path, created_at)").eq("id", id).single();
      if (error) return fail(error);
      m = data; existingFotos = data.fotos.sort((a, b) => a.created_at.localeCompare(b.created_at));
    }
    const newFiles = [];
    const BEREICHE = CFG.bereiche || ["Eingang", "Halle", "Umkleiden", "Duschen", "WC", "Gastro"];
    const ARTEN = CFG.courtArten || ["Indoor", "Outdoor"];
    // bestehenden Ort-Text in Auswahl zerlegen (mehrere Einträge mit ", " getrennt)
    const sel0 = { arten: new Set(), courts: {}, bereiche: new Set(), other: [] };
    ARTEN.forEach((x) => (sel0.courts[x] = new Set()));
    (m.ort || "").split(/\s*,\s*/).filter(Boolean).forEach((p) => {
      const cm = p.match(/^(\S+) (.+)$/);
      if (BEREICHE.includes(p)) sel0.bereiche.add(p);
      else if (cm && ARTEN.includes(cm[1]) && cm[2] === "Courts") sel0.arten.add(cm[1]);
      else if (cm && ARTEN.includes(cm[1]) && CFG.orte.includes(cm[2])) { sel0.arten.add(cm[1]); sel0.courts[cm[1]].add(cm[2]); }
      else sel0.other.push(p);
    });
    const otherTxt = sel0.other.join(", ");
    const aktiveStandorte = S.standorte.filter((s) => s.aktiv || s.id === m.standort_id);

    shell({
      title: id ? `Mangel #${m.nr} bearbeiten` : "Neuer Mangel", back: id ? `#/mangel/${id}` : "#/", nav: false,
      body: `<form id="mf" novalidate>
        <div class="card">
          <h2>${ic("pin").replace("<svg", '<svg style="width:14px;height:14px;vertical-align:-2px"')} Standort</h2>
          <div class="field"><label for="st">Standort *</label>
            <select class="input" id="st" required><option value="">Bitte wählen…</option>
            ${groupBL(aktiveStandorte).map(([b, l]) => `<optgroup label="${h(b)}">${l.map((s) => `<option value="${s.id}" ${s.id === m.standort_id ? "selected" : ""}>${h(s.name)}</option>`).join("")}</optgroup>`).join("")}</select></div>
          <div class="field"><span class="label">Court / Ort *</span>
            <div class="hint" style="margin:-2px 0 8px">Mehrfachauswahl möglich</div>
            <div class="chips" id="orte">
              ${ARTEN.map((x) => `<button type="button" class="chip ${sel0.arten.has(x) ? "on" : ""}" data-art="${h(x)}">${h(x)} Courts</button>`).join("")}
              ${BEREICHE.map((o) => `<button type="button" class="chip ${sel0.bereiche.has(o) ? "on" : ""}" data-b="${h(o)}">${h(o)}</button>`).join("")}
              <button type="button" class="chip ${otherTxt ? "on" : ""}" data-other="1">Anderer Ort</button></div>
            ${ARTEN.map((x) => `<div class="court-pick ${sel0.arten.has(x) ? "" : "hidden"}" data-for="${h(x)}" style="margin-top:12px">
              <span class="label">${h(x)} – welche Courts? <span style="text-transform:none;font-weight:600">(optional)</span></span>
              <div class="chips">${CFG.orte.map((o) => `<button type="button" class="chip small ${sel0.courts[x].has(o) ? "on" : ""}" data-c="${h(o)}">${h(o)}</button>`).join("")}</div></div>`).join("")}
            <input class="input ${otherTxt ? "" : "hidden"}" id="ortx" style="margin-top:10px" placeholder="z. B. Parkplatz, Terrasse, Lager…" value="${h(otherTxt)}">
          </div>
        </div>
        <div class="card">
          <h2>Details</h2>
          <div class="field"><label for="ds">Beschreibung *</label><textarea class="input" id="ds" required placeholder="Was ist kaputt bzw. fehlt? Wo genau?">${h(m.beschreibung)}</textarea></div>
          <div class="field"><span class="label">Priorität</span>
            <div class="prio-pick" id="pr">${[1, 2, 3].map((p) => `<button type="button" class="chip p${p} ${m.prioritaet === p ? "on" : ""}" data-v="${p}">${p}<small>${PRIO[p]}</small></button>`).join("")}</div></div>
          <div class="field"><label for="gw">Beauftragtes Gewerk</label>
            <input class="input" id="gw" list="gwl" placeholder="optional" value="${h(m.gewerk)}"><datalist id="gwl">${CFG.gewerke.map((g) => `<option value="${h(g)}">`).join("")}</datalist></div>
          <div class="field"><label for="zu">Zuständiger Mitarbeiter</label>
            <select class="input" id="zu">${maOptions(m.zugewiesen_an)}</select><div class="hint">Nur registrierte, freigeschaltete Mitarbeiter</div></div>
          ${id ? `<div class="field"><span class="label">Status</span><div class="status-pick" id="sp">${Object.keys(STATUS).map((s) => `<button type="button" class="${s} ${m.status === s ? "on" : ""}" data-v="${s}">${STATUS[s]}</button>`).join("")}</div></div>` : ""}
          <label class="switch danger"><input type="checkbox" id="gs" ${m.gesperrt ? "checked" : ""}><span>Court/Ort gesperrt<small>Bei akuter Gefahr sofort sperren und Leitung informieren.</small></span></label>
          <label class="switch"><input type="checkbox" id="gpon" ${m.geplant_fuer ? "checked" : ""}><span>Vorplanen<small>Der Mangel erscheint erst am gewählten Tag als offen.</small></span></label>
          <div class="field ${m.geplant_fuer ? "" : "hidden"}" id="gpf" style="margin-top:6px"><label for="gp">Erscheint am</label><input class="input" type="date" id="gp" value="${h(m.geplant_fuer || "")}" min="${new Date(Date.now() + TAG).toISOString().slice(0, 10)}"></div>
        </div>
        <div class="card">
          <h2>Fotos</h2>
          <div class="photo-grid" id="pg"></div>
          <div class="hint">Tipp: Mehrere Fotos möglich – Übersicht und Detailaufnahme.</div>
        </div>
        <div style="margin-top:16px"><button class="btn block" id="sv" type="submit">${id ? "Änderungen speichern" : "Mangel speichern"}</button></div>
      </form>`,
    });

    let ort = m.ort, prio = m.prioritaet, status = m.status;
    qs("#gpon").onchange = (e) => { qs("#gpf").classList.toggle("hidden", !e.target.checked); if (e.target.checked && !qs("#gp").value) qs("#gp").value = new Date(Date.now() + 7 * TAG).toISOString().slice(0, 10); };
    const buildOrt = () => {
      const parts = [];
      qsa("#orte [data-art].on").forEach((b) => {
        const art = b.dataset.art, cs = qsa(`.court-pick[data-for="${art}"] .chip.on`).map((c) => c.dataset.c);
        if (cs.length) cs.forEach((c) => parts.push(`${art} ${c}`)); else parts.push(`${art} Courts`);
      });
      qsa("#orte [data-b].on").forEach((b) => parts.push(b.dataset.b));
      if (qs("#orte [data-other]").classList.contains("on")) { const t = qs("#ortx").value.trim(); if (t) parts.push(t); }
      return parts.join(", ");
    };
    qsa("#orte .chip").forEach((b) => (b.onclick = () => {
      b.classList.toggle("on");
      if (b.dataset.art) qs(`.court-pick[data-for="${b.dataset.art}"]`).classList.toggle("hidden", !b.classList.contains("on"));
      if (b.dataset.other) { qs("#ortx").classList.toggle("hidden", !b.classList.contains("on")); if (b.classList.contains("on")) qs("#ortx").focus(); }
      ort = buildOrt();
    }));
    qsa(".court-pick .chip").forEach((b) => (b.onclick = () => { b.classList.toggle("on"); ort = buildOrt(); }));
    qs("#ortx").oninput = () => (ort = buildOrt());
    qsa("#pr .chip").forEach((b) => (b.onclick = () => { qsa("#pr .chip").forEach((x) => x.classList.remove("on")); b.classList.add("on"); prio = Number(b.dataset.v); }));
    qsa("#sp button").forEach((b) => (b.onclick = () => { qsa("#sp button").forEach((x) => x.classList.remove("on")); b.classList.add("on"); status = b.dataset.v; }));

    const renderPhotos = async () => {
      const urls = existingFotos.length ? await signedUrls(existingFotos.map((f) => f.path)) : [];
      qs("#pg").innerHTML =
        existingFotos.map((f, i) => `<div class="photo"><img src="${h(urls[i])}" alt="Foto"><button type="button" class="rm" data-old="${f.id}" aria-label="Foto löschen">${ic("x")}</button></div>`).join("") +
        newFiles.map((f, i) => `<div class="photo"><img src="${f.url}" alt="Neues Foto"><button type="button" class="rm" data-new="${i}" aria-label="Foto entfernen">${ic("x")}</button></div>`).join("") +
        `<label class="photo-add">${ic("camera")}Foto aufnehmen<input type="file" accept="image/*" capture="environment" data-in></label>
         <label class="photo-add">${ic("image")}Aus Galerie<input type="file" accept="image/*" multiple data-in></label>`;
      qsa("[data-in]").forEach((inp) => (inp.onchange = () => {
        Array.from(inp.files).forEach((file) => newFiles.push({ file, url: URL.createObjectURL(file) }));
        renderPhotos();
      }));
      qsa("[data-new]").forEach((b) => (b.onclick = () => { newFiles.splice(Number(b.dataset.new), 1); renderPhotos(); }));
      qsa("[data-old]").forEach((b) => (b.onclick = async () => {
        if (!confirm("Dieses Foto endgültig löschen?")) return;
        const f = existingFotos.find((x) => x.id === b.dataset.old);
        const r1 = await sb.storage.from(BUCKET).remove([f.path]);
        const r2 = await sb.from("fotos").delete().eq("id", f.id);
        if (r1.error || r2.error) return fail(r1.error || r2.error);
        existingFotos = existingFotos.filter((x) => x !== f); renderPhotos();
      }));
    };
    renderPhotos();

    qs("#mf").onsubmit = async (e) => {
      e.preventDefault();
      const standort_id = Number(qs("#st").value);
      const beschreibung = qs("#ds").value.trim();
      if (!standort_id) return toast("Bitte Standort wählen", true);
      ort = buildOrt();
      if (!ort) return toast(qs("#orte [data-other].on") ? "Bitte anderen Ort eintragen" : "Bitte mindestens einen Ort wählen", true);
      if (!beschreibung) return toast("Bitte Beschreibung eingeben", true);
      const btn = qs("#sv"); btn.disabled = true; btn.innerHTML = `<div class="spinner"></div> Speichern…`;
      const row = { standort_id, ort, beschreibung, prioritaet: prio, gewerk: qs("#gw").value.trim() || null, gesperrt: qs("#gs").checked, zugewiesen_an: qs("#zu").value || null, geplant_fuer: qs("#gpon").checked ? qs("#gp").value || null : null };
      if (qs("#gpon").checked && !row.geplant_fuer) return toast("Bitte Datum für „Vorplanen“ wählen", true);
      try {
        lset("pz_last_standort", String(standort_id));
        let mid = id;
        if (id) {
          const { error } = await sb.from("maengel").update({ ...row, status }).eq("id", id);
          if (error) throw error;
        } else {
          mid = crypto.randomUUID();
          const { error } = await sb.from("maengel").insert({ id: mid, ...row, created_by: S.me.id });
          if (error) throw error;
        }
        if (newFiles.length) { btn.innerHTML = `<div class="spinner"></div> Fotos hochladen…`; await uploadPhotos(mid, newFiles.map((f) => f.file)); }
        if (!id) {
          sendMail(mid, "neu");
          sendPush(mid, "neu");
          toast("Mangel gespeichert – Admins werden informiert");
        } else {
          if (row.zugewiesen_an && row.zugewiesen_an !== m.zugewiesen_an) { sendPush(mid, "zuweisung"); sendMail(mid, "zuweisung"); }
          toast("Gespeichert");
        }
        location.hash = `#/mangel/${mid}`;
      } catch (err) {
        fail(err); btn.disabled = false; btn.textContent = id ? "Änderungen speichern" : "Mangel speichern";
      }
    };
  }

  // ---------- Detail ----------
  async function detailView(id) {
    shell({ title: "Mangel", back: "#/", body: loading() });
    const { data: m, error } = await sb.from("maengel").select("*, standorte(name), fotos(id, path, created_at)").eq("id", id).maybeSingle();
    if (error) return fail(error);
    if (!m) { qs("#main").innerHTML = `<div class="empty"><b>Mangel nicht gefunden</b>Er wurde gelöscht oder ist für dich nicht freigegeben.</div>`; return; }
    const [{ data: verlauf }, fr] = await Promise.all([
      sb.from("verlauf").select("*").eq("mangel_id", id).order("created_at"),
      isAdmin() ? sb.from("mangel_freigaben").select("user_id").eq("mangel_id", id) : Promise.resolve({ data: [] }),
    ]);
    const shared = (fr.data || []).map((x) => x.user_id);
    const fotos = m.fotos.sort((a, b) => a.created_at.localeCompare(b.created_at));
    const urls = fotos.length ? await signedUrls(fotos.map((f) => f.path)) : [];
    const edit = canEdit(m);

    shell({
      title: `Mangel #${m.nr}`, sub: shortStandort(m.standorte?.name), back: "#/",
      actions: edit ? `<a class="icon-btn" href="#/mangel/${id}/bearbeiten" aria-label="Bearbeiten">${ic("edit")}</a>` : "",
      body: `
        ${m.gesperrt && m.status !== "erledigt" ? `<div class="alert danger" style="margin-bottom:12px">${ic("lock")} Court/Ort ist gesperrt</div>` : ""}
        ${istUeber(m) ? `<div class="alert warn" style="margin-bottom:12px">${ic("alert")} Überfällig – seit ${tageOffen(m)} Tagen offen</div>` : ""}
        ${istGeplant(m) ? `<div class="alert plan" style="margin-bottom:12px">${ic("cal")} Vorgeplant – erscheint am ${fmtTag(m.geplant_fuer)} als offen</div>` : ""}
        ${m.status === "erledigt" && m.erledigt_at ? `<div class="alert ok" style="margin-bottom:12px">${ic("check")} Erledigt nach ${fmtDauer(new Date(m.erledigt_at) - new Date(m.created_at))}</div>` : ""}
        <div class="card">
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
            <span class="badge ${m.status}">${STATUS[m.status]}</span><span class="badge p${m.prioritaet}">Prio ${m.prioritaet} · ${PRIO[m.prioritaet]}</span>
            ${m.freigegeben ? `<span class="badge share">Für alle freigegeben</span>` : ""}</div>
          <dl class="kv">
            <dt>Standort</dt><dd>${h(m.standorte?.name)}</dd>
            <dt>Court/Ort</dt><dd>${h(m.ort)}</dd>
            <dt>Gewerk</dt><dd>${h(m.gewerk || "–")}</dd>
            <dt>Zuständig</dt><dd>${m.zugewiesen_an ? h(nameOf(m.zugewiesen_an)) : "–"}</dd>
            ${m.geplant_fuer ? `<dt>Geplant ab</dt><dd>${fmtTag(m.geplant_fuer)}</dd>` : ""}
            <dt>Erfasst</dt><dd>${fmtDate(m.created_at)}<br><span style="font-weight:600;color:var(--muted)">von ${h(nameOf(m.created_by))}</span></dd>
            ${m.erledigt_at ? `<dt>Erledigt</dt><dd>${fmtDate(m.erledigt_at)}</dd>` : ""}
          </dl>
          <div class="desc-box" style="margin-top:14px">${h(m.beschreibung)}</div>
        </div>
        ${fotos.length ? `<div class="card"><h2>Fotos (${fotos.length})</h2><div class="photo-grid">${urls.map((u) => `<div class="photo"><img src="${h(u)}" alt="Foto" data-zoom="${h(u)}" loading="lazy"></div>`).join("")}</div></div>` : ""}
        ${canStatus(m) ? `<div class="card"><h2>Status ändern</h2><div class="status-pick" id="sp">${Object.keys(STATUS).map((s) => `<button class="${s} ${m.status === s ? "on" : ""}" data-v="${s}">${STATUS[s]}</button>`).join("")}</div>
          ${edit ? `<div class="field" style="margin:14px 0 0"><label for="zuq">Zuständiger Mitarbeiter</label><select class="input" id="zuq">${maOptions(m.zugewiesen_an)}</select></div>` : ""}
          ${edit && m.zugewiesen_an && m.status !== "erledigt" && m.zugewiesen_an !== S.me.id ? `<button class="btn small ghost" id="remind" style="margin-top:12px">${ic("mail")} Erinnerung an ${h(nameOf(m.zugewiesen_an))} senden</button>` : ""}</div>` : ""}
        ${isAdmin() ? (() => {
          const users = S.profiles.filter((p) => p.aktiv && p.role !== "admin" && p.id !== m.created_by && p.id !== m.zugewiesen_an);
          return `<div class="card"><h2>Freigabe (Admin)</h2>
          <p class="hint" style="margin:-6px 0 10px">Wer diesen Mangel zusätzlich sehen darf. Ersteller, Zuständige und Admins sehen ihn immer.</p>
          <div class="check-list" id="fgl">
            <label class="all-row"><input type="checkbox" id="fgall" ${m.freigegeben ? "checked" : ""}><b>Alle Mitarbeiter</b></label>
            ${users.length ? users.map((u) => `<label><input type="checkbox" data-fu="${u.id}" ${m.freigegeben || shared.includes(u.id) ? "checked" : ""}>${h(u.full_name)}</label>`).join("") : `<p class="hint">Keine weiteren Mitarbeiter vorhanden.</p>`}
          </div>
          <button class="btn small" id="fgsave" style="margin-top:12px">Freigabe speichern</button>
        </div>`; })() : ""}
        <div class="card"><h2>Verlauf & Kommentare</h2>
          <ul class="timeline">${(verlauf || []).map((v) => `<li><div class="who">${fmtDate(v.created_at)} · ${h(nameOf(v.user_id))}</div>
            ${v.status_neu ? `<div>${v.text === "Mangel erfasst" ? "Mangel erfasst – " : "Status: "}<span class="badge ${v.status_neu}">${STATUS[v.status_neu]}</span></div>` : ""}
            ${v.text && v.text !== "Mangel erfasst" ? `<div style="white-space:pre-wrap">${h(v.text)}</div>` : ""}</li>`).join("")}</ul>
          <form class="comment-form" id="cf"><input class="input" name="t" placeholder="Kommentar / Update hinzufügen…" required><button class="btn small">Senden</button></form>
        </div>
        ${isAdmin() ? `<div style="margin-top:18px"><button class="btn danger block" id="del">${ic("trash")} Mangel löschen</button></div>` : ""}`,
    });

    qsa("[data-zoom]").forEach((im) => (im.onclick = () => lightbox(im.dataset.zoom)));
    const zuq = qs("#zuq");
    if (zuq) zuq.onchange = async () => {
      const { error } = await sb.from("maengel").update({ zugewiesen_an: zuq.value || null }).eq("id", id);
      if (error) return fail(error);
      if (zuq.value) { sendPush(id, "zuweisung"); sendMail(id, "zuweisung"); }
      toast(zuq.value ? `Zugewiesen an ${nameOf(zuq.value)}` : "Zuweisung entfernt"); detailView(id);
    };
    const rem = qs("#remind");
    if (rem) rem.onclick = async () => {
      if (!confirm(`Erinnerungs-E-Mail an ${nameOf(m.zugewiesen_an)} senden?`)) return;
      rem.disabled = true;
      const { data, error } = await sb.functions.invoke("notify", { body: { mangel_id: id, art: "erinnerung" } });
      if (error || !data?.sent) { rem.disabled = false; return toast(data?.reason === "kein Empfänger" ? "Kein Empfänger (Mitarbeiter inaktiv?)" : "E-Mail konnte nicht gesendet werden"); }
      await sb.from("verlauf").insert({ mangel_id: id, text: `Erinnerung per E-Mail an ${nameOf(m.zugewiesen_an)} gesendet`, user_id: S.me.id });
      toast("Erinnerung gesendet"); detailView(id);
    };
    qsa("#sp button").forEach((b) => (b.onclick = async () => {
      if (b.dataset.v === m.status) return;
      const { error } = await sb.from("maengel").update({ status: b.dataset.v }).eq("id", id);
      if (error) return fail(error);
      toast(`Status: ${STATUS[b.dataset.v]}`); detailView(id); refreshBadge();
      if (b.dataset.v === "erledigt") checkNewBadges();
    }));
    qs("#cf").onsubmit = async (e) => {
      e.preventDefault();
      const t = new FormData(e.target).get("t").trim(); if (!t) return;
      const { error } = await sb.from("verlauf").insert({ mangel_id: id, text: t, user_id: S.me.id });
      if (error) return fail(error);
      detailView(id);
    };
    if (isAdmin()) {
      const fall = qs("#fgall"), fus = qsa("[data-fu]");
      const syncF = () => { const n = fus.filter((x) => x.checked).length; if (!fall.dataset.lock) { fall.checked = fus.length > 0 && n === fus.length || (fus.length === 0 && fall.checked); fall.indeterminate = n > 0 && n < fus.length; } };
      fall.onchange = () => { fus.forEach((x) => (x.checked = fall.checked)); fall.indeterminate = false; };
      fus.forEach((x) => (x.onchange = syncF));
      if (!m.freigegeben) syncF();
      qs("#fgsave").onclick = async () => {
        const alle = fall.checked && !fall.indeterminate;
        const sel = alle ? [] : fus.filter((x) => x.checked).map((x) => x.dataset.fu);
        const r1 = await sb.from("maengel").update({ freigegeben: alle }).eq("id", id);
        if (r1.error) return fail(r1.error);
        const add = sel.filter((x) => !shared.includes(x)), rem = shared.filter((x) => !sel.includes(x));
        if (add.length) { const r = await sb.from("mangel_freigaben").insert(add.map((user_id) => ({ mangel_id: id, user_id }))); if (r.error) return fail(r.error); }
        if (rem.length) { const r = await sb.from("mangel_freigaben").delete().eq("mangel_id", id).in("user_id", rem); if (r.error) return fail(r.error); }
        toast(alle ? "Für alle Mitarbeiter freigegeben" : sel.length ? `Für ${sel.length} Mitarbeiter freigegeben` : "Keine zusätzliche Freigabe");
        detailView(id);
      };
      qs("#del").onclick = async () => {
        if (!confirm(`Mangel #${m.nr} inkl. Fotos endgültig löschen?`)) return;
        if (fotos.length) await sb.storage.from(BUCKET).remove(fotos.map((f) => f.path));
        const { error } = await sb.from("maengel").delete().eq("id", id);
        if (error) return fail(error);
        toast("Gelöscht"); location.hash = "#/";
      };
    }
  }


  const profilTabs = (on) => isAdmin() ? `<div class="seg">
      <a href="#/profil" class="${on === "profil" ? "on" : ""}">Profil</a>
      <a href="#/admin" class="${on === "admin" ? "on" : ""}">Verwaltung</a>
      <a href="#/auswertung" class="${on === "auswertung" ? "on" : ""}">Auswertung</a></div>` : "";

  // ---------- Admin ----------
  async function adminView() {
    if (!isAdmin()) { location.hash = "#/"; return; }
    shell({ title: "Verwaltung", body: profilTabs("admin") + loading() });
    await loadBase();
    const { data: zug, error: zerr } = await sb.from("maengel")
      .select("id, nr, status, prioritaet, ort, beschreibung, zugewiesen_an, created_at, erledigt_at, updated_at, standorte(name)")
      .not("zugewiesen_an", "is", null);
    if (zerr) fail(zerr);
    S.assigned = zug || [];
    const stats = {};
    S.assigned.forEach((m) => { const s = (stats[m.zugewiesen_an] ||= { offen: 0, in_bearbeitung: 0, erledigt: 0 }); s[m.status]++; });
    const counts = (id) => { const s = stats[id]; if (!s) return ""; return `<div class="u-counts">
      <span class="c-offen" title="Offen">${s.offen}</span><span class="c-arbeit" title="In Arbeit">${s.in_bearbeitung}</span><span class="c-erledigt" title="Erledigt">${s.erledigt}</span></div>`; };
    const { data: au } = await sb.rpc("admin_auth_status");
    S.authStatus = Object.fromEntries((au || []).map((x) => [x.id, x]));
    const pending = S.profiles.filter((p) => !p.aktiv);
    const active = S.profiles.filter((p) => p.aktiv);
    const unbest = (p) => S.authStatus[p.id] && !S.authStatus[p.id].email_confirmed_at;
    const pendRow = (p) => `<div class="u-item pend" data-u="${p.id}"><div class="avatar">${h(initials(p.full_name))}</div>
      <div class="body"><div class="name">${h(p.full_name)}</div><div class="mail">${h(p.email)}</div>
        <div class="pend-st">${unbest(p) ? `${ic("alert")} E-Mail noch nicht bestätigt` : `${ic("check")} E-Mail bestätigt – wartet auf Freischaltung`}</div>
        <div class="pend-btns">${unbest(p) ? `<button class="btn ghost small" data-resend="${h(p.email)}">${ic("refresh")} Bestätigungsmail erneut senden</button>` : `<button class="btn small" data-act="${p.id}">${ic("check")} Freischalten</button>`}</div>
      </div></div>`;
    const row = (p) => `<div class="u-item" data-u="${p.id}"><div class="avatar">${h(initials(p.full_name))}</div>
      <div class="body"><div class="name">${h(p.full_name)} ${p.role === "admin" ? `<span class="badge p3">Admin</span>` : ""} ${p.alle_sehen && p.role !== "admin" ? `<span class="badge share">sieht alle</span>` : ""}</div><div class="mail">${h(p.email)}</div></div>
      ${!p.aktiv ? `<span class="badge offen">Inaktiv</span>` : counts(p.id)}</div>`;
    qs("#main").innerHTML = profilTabs("admin") + `
      <div class="btn-row" style="margin-bottom:14px"><button class="btn" id="nu">${ic("plus")} Mitarbeiter anlegen</button></div>
      ${pending.length ? `<div class="section-title">Wartet auf Freischaltung / inaktiv (${pending.length})</div><div class="card">${pending.map(pendRow).join("")}</div>` : ""}
      <div class="section-title">Aktive Benutzer (${active.length})</div>
      <div class="card">${active.map(row).join("")}</div>
      <div class="section-title">Standorte</div>
      <div class="card"><p class="hint" style="margin-top:0">${S.standorte.filter((s) => s.aktiv).length} aktive Standorte</p><button class="btn ghost small" id="sto">${ic("pin")} Standorte verwalten</button></div>
      <div class="section-title">Einstellungen</div>
      <div class="card"><form id="cfgf"><div class="field" style="margin-bottom:10px"><label for="cfgt">Überfällig nach (Tagen)</label>
        <div style="display:flex;gap:8px"><input class="input" id="cfgt" type="number" min="1" max="365" inputmode="numeric" value="${S.cfg?.ueberfaellig_tage ?? 7}" style="max-width:120px"><button class="btn small">Speichern</button></div>
        <div class="hint">Offene Mängel, die länger als diese Anzahl Tage offen sind, werden als „Überfällig“ markiert.</div></div></form></div>`;
    qs("#nu").onclick = newUserSheet;
    qs("#sto").onclick = standorteSheet;
    qs("#cfgf").onsubmit = async (e) => {
      e.preventDefault();
      const t = Math.round(Number(qs("#cfgt").value));
      if (!(t >= 1 && t <= 365)) return toast("Bitte 1 bis 365 Tage eingeben", true);
      const { error } = await sb.from("einstellungen").update({ ueberfaellig_tage: t, updated_at: new Date().toISOString() }).eq("id", 1);
      if (error) return fail(error);
      S.cfg = { ...S.cfg, ueberfaellig_tage: t }; toast(`Überfällig ab ${t} Tagen gespeichert`);
    };
    qsa("[data-u]").forEach((el) => (el.onclick = (e) => { if (e.target.closest("button")) return; userSheet(S.profiles.find((p) => p.id === el.dataset.u)); }));
    qsa("[data-resend]").forEach((b) => (b.onclick = () => resendConfirm(b.dataset.resend, b)));
    qsa("[data-act]").forEach((b) => (b.onclick = async () => {
      b.disabled = true;
      const { error } = await sb.from("profiles").update({ aktiv: true }).eq("id", b.dataset.act);
      if (error) { b.disabled = false; return fail(error); }
      toast("Freigeschaltet"); adminView();
    }));
  }

  // ---------- Auswertung ----------
  async function auswertungView() {
    if (!isAdmin()) { location.hash = "#/"; return; }
    shell({ title: "Auswertung", body: profilTabs("auswertung") + loading() });
    await loadBase();
    const { data, error } = await sb.from("maengel")
      .select("id, nr, status, prioritaet, ort, beschreibung, zugewiesen_an, created_at, erledigt_at, updated_at, geplant_fuer, standort_id, standorte(name)");
    if (error) return fail(error);
    const all = data || [];
    S.assigned = all.filter((m) => m.zugewiesen_an);
    const X = S.cfg?.ueberfaellig_tage ?? 7;
    const done = all.filter((m) => m.status === "erledigt" && m.erledigt_at);
    const dauer = (m) => new Date(m.erledigt_at) - startOf(m);
    const avg = (l) => l.length ? l.reduce((s, m) => s + dauer(m), 0) / l.length : null;
    const ueber = all.filter(istUeber).sort((x, y) => tageOffen(y) - tageOffen(x));
    const last30 = done.filter((m) => Date.now() - new Date(m.erledigt_at) < 30 * TAG).length;
    const c = { offen: 0, in_bearbeitung: 0, erledigt: 0 }; all.filter((m) => !istGeplant(m)).forEach((m) => c[m.status]++);
    const fd = (ms) => ms == null ? "–" : fmtDauer(ms);

    // je Mitarbeiter (inkl. "nicht zugewiesen")
    const per = {};
    all.forEach((m) => { const k = m.zugewiesen_an || "none"; const s = (per[k] ||= { offen: 0, in_bearbeitung: 0, erledigt: 0, ueber: 0, done: [] });
      if (!istGeplant(m)) s[m.status]++; if (istUeber(m)) s.ueber++; if (m.status === "erledigt" && m.erledigt_at) s.done.push(m); });
    const rows = Object.entries(per).map(([id, s]) => ({ id, s, n: id === "none" ? "nicht zugewiesen" : nameOf(id) }))
      .sort((x, y) => (x.id === "none") - (y.id === "none") || y.s.ueber - x.s.ueber || (y.s.offen + y.s.in_bearbeitung) - (x.s.offen + x.s.in_bearbeitung) || x.n.localeCompare(y.n, "de"));

    const li = (m) => `<a class="mini" href="#/mangel/${m.id}">
      <span class="badge ueber">${tageOffen(m)} T.</span>
      <span class="t"><b>#${m.nr} ${h(shortStandort(m.standorte?.name))} · ${/^\d+$/.test(m.ort) ? "Court " : ""}${h(m.ort)}</b><small>${m.zugewiesen_an ? h(nameOf(m.zugewiesen_an)) : "nicht zugewiesen"} · ${h(m.beschreibung)}</small></span></a>`;

    qs("#main").innerHTML = profilTabs("auswertung") + `
      <div class="stats">
        <div class="stat s-offen"><div class="v">${c.offen}</div><div class="k">Offen</div></div>
        <div class="stat s-arbeit"><div class="v">${c.in_bearbeitung}</div><div class="k">In Arbeit</div></div>
        <div class="stat s-erledigt"><div class="v">${c.erledigt}</div><div class="k">Erledigt</div></div>
        <div class="stat s-ueber"><div class="v">${ueber.length}</div><div class="k">Überfällig</div></div>
      </div>
      <div class="section-title">Wie schnell werden Mängel erledigt?</div>
      <div class="card">
        <div class="kpis">
          <div><b>${fd(avg(done))}</b><span>dauert ein Mangel im Schnitt</span></div>
          <div><b>${done.length ? Math.round(done.filter((m) => dauer(m) <= 7 * TAG).length / done.length * 100) + " %" : "–"}</b><span>in max. 7 Tagen erledigt</span></div>
          <div><b>${last30}</b><span>erledigt im letzten Monat</span></div>
        </div>
        <div class="prio-list">
          <div class="label" style="margin:14px 0 6px">Durchschnitt nach Priorität</div>
          ${[1, 2, 3].map((p) => { const l = done.filter((m) => m.prioritaet === p); return `<div class="prio-row"><span class="badge p${p}">${p} – ${PRIO[p]}</span><b>${l.length ? fd(avg(l)) : "noch keine"}</b><small>${l.length} erledigt</small></div>`; }).join("")}
        </div>
        <p class="hint" style="margin:10px 0 0">Gemessen von der Erfassung (bzw. dem geplanten Tag) bis zum Status „Erledigt“.</p>
      </div>
      <div class="section-title">Mitarbeiter</div>
      <div class="card zust">${rows.length ? `
        <div class="zust-head z5"><span>Mitarbeiter</span><span class="c-offen">Offen</span><span class="c-arbeit">Arbeit</span><span class="c-ueber">Überf.</span><span class="c-erledigt">Erl.</span></div>
        ${rows.map(({ id, s, n }) => `<button class="zust-row z5" ${id !== "none" ? `data-zu="${id}"` : `data-none`}><span class="n">${h(n)}<small>Ø ${fd(avg(s.done))}</small></span><span class="c-offen">${s.offen}</span><span class="c-arbeit">${s.in_bearbeitung}</span><span class="c-ueber">${s.ueber}</span><span class="c-erledigt">${s.erledigt}</span></button>`).join("")}
        <p class="hint" style="margin:8px 0 0">Ø = durchschnittliche Dauer bis erledigt. Antippen zeigt die einzelnen Mängel.</p>`
        : `<p class="hint" style="margin:0">Noch keine Mängel erfasst.</p>`}</div>
      <div class="section-title">Überfällig – länger als ${X} Tage offen (${ueber.length})</div>
      <div class="card">${ueber.length ? ueber.map(li).join("") : `<p class="hint" style="margin:0">Keine überfälligen Mängel. 👍</p>`}
        <p class="hint" style="margin:8px 0 0">Die Anzahl Tage stellst du unter Verwaltung → Einstellungen ein.</p></div>
      <div class="section-title">Export</div>
      <div class="card"><p class="hint" style="margin-top:0">Alle Mängel als Tabelle (CSV, öffnet in Excel).</p><button class="btn ghost small" id="exp">${ic("download")} Excel herunterladen</button></div>`;
    qs("#exp").onclick = exportCsv;
    qsa("[data-zu]").forEach((el) => (el.onclick = () => assignedSheet(el.dataset.zu)));
    const none = qs("[data-none]"); if (none) none.onclick = () => { S.filter.ma = "none"; S.filter.status = "aktiv"; location.hash = "#/"; };
  }

  function assignedSheet(uid) {
    const list = (S.assigned || []).filter((m) => m.zugewiesen_an === uid);
    const akt = list.filter((m) => m.status !== "erledigt").sort((a, b) => a.prioritaet - b.prioritaet || new Date(a.created_at) - new Date(b.created_at));
    const erl = list.filter((m) => m.status === "erledigt").sort((a, b) => new Date(b.erledigt_at || b.updated_at) - new Date(a.erledigt_at || a.updated_at));
    const li = (m) => `<a class="mini" href="#/mangel/${m.id}" data-close>
      <span class="badge ${m.status}">${m.status === "in_bearbeitung" ? "In Arbeit" : STATUS[m.status]}</span>
      <span class="t"><b>#${m.nr} ${h(shortStandort(m.standorte?.name))} · ${/^\d+$/.test(m.ort) ? "Court " : ""}${h(m.ort)}</b><small>${h(m.beschreibung)}</small></span>
      ${istUeber(m) ? `<span class="badge ueber">${tageOffen(m)} T.</span>` : m.prioritaet === 1 && m.status !== "erledigt" ? `<span class="badge p1">!</span>` : ""}</a>`;
    sheet(`<h3>${h(nameOf(uid))}</h3>
      <p class="hint" style="margin-top:-8px">${list.length} zugewiesen · ${akt.length} aktuell · ${erl.length} erledigt</p>
      <div class="label" style="margin-top:12px">Offen & in Arbeit (${akt.length})</div>
      ${akt.length ? akt.map(li).join("") : `<p class="hint">Keine aktuellen Mängel.</p>`}
      <div class="label" style="margin-top:16px">Erledigt (${erl.length})</div>
      ${erl.length ? erl.map(li).join("") : `<p class="hint">Noch nichts erledigt.</p>`}
      <div class="btn-row" style="margin-top:16px"><button class="btn ghost" data-close>Schließen</button></div>`);
  }

  async function callAdmin(body) {
    const { data, error } = await sb.functions.invoke("admin-users", { body });
    if (error) {
      let msg = error.message;
      try { const j = await error.context.json(); msg = j.error || msg; } catch {}
      throw new Error(msg);
    }
    return data;
  }

  function newUserSheet() {
    sheet(`<h3>Mitarbeiter anlegen</h3>
      <form id="nf">
        <div class="field"><label>Vor- und Nachname</label><input class="input" name="n" required></div>
        <div class="field"><label>E-Mail (Login)</label><input class="input" type="email" name="e" required autocomplete="off"></div>
        <div class="field"><label>Startpasswort (min. 8 Zeichen)</label><input class="input" name="p" required minlength="8" autocomplete="off" value="${h(genPw())}"><div class="hint">Gib dem Mitarbeiter E-Mail und Passwort weiter. Er kann es im Profil ändern.</div></div>
        <div class="field"><label>Rolle</label><select class="input" name="r"><option value="mitarbeiter">Mitarbeiter</option><option value="admin">Admin</option></select></div>
        <label class="switch"><input type="checkbox" name="a"><span>Darf alle Mängel sehen<small>Sonst nur eigene, freigegebene und die seiner Standorte.</small></span></label>
        <div class="btn-row" style="margin-top:16px"><button type="button" class="btn ghost" data-close>Abbrechen</button><button class="btn">Anlegen</button></div>
      </form>`, (el, close) => {
      qs("#nf", el).onsubmit = async (e) => {
        e.preventDefault();
        const f = new FormData(e.target), btn = qs("button:not([data-close])", e.target);
        btn.disabled = true;
        try {
          await callAdmin({ action: "create", full_name: f.get("n").trim(), email: f.get("e").trim(), password: f.get("p"), role: f.get("r"), alle_sehen: !!f.get("a") });
          const text = `PADELZONE Mängeldokumentation\nLink: ${location.href.split("#")[0]}\nE-Mail: ${f.get("e").trim()}\nPasswort: ${f.get("p")}`;
          close();
          sheet(`<h3>Zugang angelegt ✓</h3><p>Diese Zugangsdaten an den Mitarbeiter weitergeben:</p><div class="desc-box" id="cred">${h(text)}</div>
            <div class="btn-row" style="margin-top:14px"><button class="btn ghost" data-close>Schließen</button><button class="btn" id="cp">Kopieren</button></div>`, (el2) => {
            qs("#cp", el2).onclick = async () => {
              try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast("Kopiert"); } } catch {}
            };
          });
          adminView();
        } catch (err) { fail(err); btn.disabled = false; }
      };
    });
  }
  function genPw() {
    const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    const r = crypto.getRandomValues(new Uint32Array(10));
    return "Pz-" + Array.from(r, (x) => a[x % a.length]).join("");
  }

  async function resendConfirm(email, btn) {
    if (btn) btn.disabled = true;
    const { error } = await sb.auth.resend({ type: "signup", email, options: { emailRedirectTo: location.href.split("#")[0] } });
    if (btn) btn.disabled = false;
    if (error) {
      const m = /rate limit exceeded/i.test(error.message) ? "Mail-Limit erreicht: Ohne eigenen Mailversand erlaubt Supabase nur ca. 2 Mails pro Stunde. Bitte später erneut versuchen."
        : /security purposes|after \d+ seconds/i.test(error.message) ? "Bitte kurz warten – eine Mail wurde gerade erst verschickt." : error.message;
      return toast(m, true);
    }
    toast(`Bestätigungsmail an ${email} gesendet`);
  }

  async function userSheet(p) {
    const { data: sf } = await sb.from("standort_freigaben").select("standort_id").eq("user_id", p.id);
    const mine = (sf || []).map((x) => x.standort_id);
    const self = p.id === S.me.id;
    sheet(`<h3>${h(p.full_name)}</h3><p class="hint" style="margin-top:-8px">${h(p.email)}</p>
      <div class="field"><label>Name</label><input class="input" id="un" value="${h(p.full_name)}"></div>
      <div class="field"><label>Rolle</label><select class="input" id="ur" ${self ? "disabled" : ""}><option value="mitarbeiter" ${p.role === "mitarbeiter" ? "selected" : ""}>Mitarbeiter</option><option value="admin" ${p.role === "admin" ? "selected" : ""}>Admin</option></select></div>
      <label class="switch"><input type="checkbox" id="ua" ${p.aktiv ? "checked" : ""} ${self ? "disabled" : ""}><span>Zugang aktiv<small>Inaktive Benutzer können die App nicht nutzen.</small></span></label>
      <label class="switch"><input type="checkbox" id="us" ${p.alle_sehen ? "checked" : ""}><span>Darf alle Mängel sehen</span></label>
      <label class="switch"><input type="checkbox" id="umz" ${p.mail_zuweisung !== false ? "checked" : ""}><span>E-Mail, wenn ein Mangel zugewiesen wird</span></label>
      <label class="switch ${p.role === "admin" ? "" : "hidden"}" id="ubwrap"><input type="checkbox" id="ub" ${p.benachrichtigen ? "checked" : ""}><span>Admin-E-Mail bei neuen Mängeln und Zuweisungen<small>Nur für Admins.</small></span></label>
      <div class="field" style="margin-top:12px"><span class="label">Sieht alle Mängel dieser Standorte</span>
        <div class="check-list"><label class="all-row"><input type="checkbox" id="usfall" ${S.standorte.length && S.standorte.every((s) => mine.includes(s.id)) ? "checked" : ""}><b>Alle Standorte</b></label></div>
        <div class="check-list grp-list" id="usf" style="max-height:300px;overflow:auto">${groupBL(S.standorte).map(([b, l], i) => `<label class="grp-head"><input type="checkbox" data-grp="u${i}"><b>${h(b)}</b><small>${l.length}</small></label>
          ${l.map((s) => `<label class="grp-item"><input type="checkbox" data-in="u${i}" value="${s.id}" ${mine.includes(s.id) ? "checked" : ""}>${h(shortStandort(s.name))}</label>`).join("")}`).join("")}</div></div>
      <div class="btn-row" style="margin-top:16px"><button class="btn ghost" data-close>Abbrechen</button><button class="btn" id="usv">Speichern</button></div>
      ${S.authStatus?.[p.id] && !S.authStatus[p.id].email_confirmed_at ? `<div class="alert warn" style="margin-top:14px">${ic("alert")} E-Mail noch nicht bestätigt</div><button class="btn ghost small block" id="ures" style="margin-top:8px">${ic("refresh")} Bestätigungsmail erneut senden</button>` : ""}
      <div class="btn-row" style="margin-top:10px"><button class="btn ghost small" id="upw">Neues Passwort setzen</button>${self ? "" : `<button class="btn danger small" id="udl">Benutzer löschen</button>`}</div>`, (el, close) => {
      const allBox = qs("#usfall", el), usf = qs("#usf", el), boxes = qsa("#usf input[value]", el);
      const syncAll = () => { const n = boxes.filter((b) => b.checked).length; allBox.checked = n === boxes.length; allBox.indeterminate = n > 0 && n < boxes.length; };
      wireGroups(usf);
      syncAll();
      usf.addEventListener("grpsync", syncAll);
      allBox.onchange = () => { boxes.forEach((b) => (b.checked = allBox.checked)); allBox.indeterminate = false; usf.dispatchEvent(new Event("grpsync")); };
      qs("#usv", el).onclick = async () => {
        const upd = { full_name: qs("#un", el).value.trim() || p.full_name, alle_sehen: qs("#us", el).checked, benachrichtigen: qs("#ub", el).checked, mail_zuweisung: qs("#umz", el).checked };
        if (!self) { upd.role = qs("#ur", el).value; upd.aktiv = qs("#ua", el).checked; }
        const { error } = await sb.from("profiles").update(upd).eq("id", p.id);
        if (error) return fail(error);
        const sel = qsa("#usf input[value]:checked", el).map((i) => Number(i.value));
        const add = sel.filter((x) => !mine.includes(x)), rem = mine.filter((x) => !sel.includes(x));
        if (add.length) { const r = await sb.from("standort_freigaben").insert(add.map((standort_id) => ({ user_id: p.id, standort_id }))); if (r.error) return fail(r.error); }
        if (rem.length) { const r = await sb.from("standort_freigaben").delete().eq("user_id", p.id).in("standort_id", rem); if (r.error) return fail(r.error); }
        close(); toast("Gespeichert"); if (self) await loadMe(); adminView();
      };
      if (qs("#ures", el)) qs("#ures", el).onclick = () => resendConfirm(p.email, qs("#ures", el));
      qs("#ur", el).addEventListener("change", (e) => qs("#ubwrap", el).classList.toggle("hidden", e.target.value !== "admin"));
      qs("#upw", el).onclick = async () => {
        const pw = prompt("Neues Passwort (min. 8 Zeichen):", genPw());
        if (!pw) return;
        try { await callAdmin({ action: "password", user_id: p.id, password: pw }); toast("Passwort gesetzt"); } catch (e) { fail(e); }
      };
      const dl = qs("#udl", el);
      if (dl) dl.onclick = async () => {
        if (!confirm(`${p.full_name} wirklich löschen? Hat der Benutzer bereits Mängel erfasst, wird er nur deaktiviert.`)) return;
        try { const r = await callAdmin({ action: "delete", user_id: p.id }); toast(r.deaktiviert ? "Benutzer deaktiviert (hat Mängel)" : "Benutzer gelöscht"); close(); adminView(); } catch (e) { fail(e); }
      };
    });
  }

  const BL = ["Burgenland", "Kärnten", "Niederösterreich", "Oberösterreich", "Salzburg", "Steiermark", "Tirol", "Vorarlberg", "Wien"];
  const blOf = (id) => S.standorte.find((s) => s.id === id)?.bundesland || "";
  function groupBL(list) {
    const g = BL.map((b) => [b, list.filter((s) => s.bundesland === b)]).filter(([, l]) => l.length);
    const rest = list.filter((s) => !BL.includes(s.bundesland));
    if (rest.length) g.push(["Ohne Bundesland", rest]);
    return g;
  }
  const blSelect = (id, sel) => `<select class="input" id="${id}" required><option value="">Bundesland wählen…</option>${BL.map((b) => `<option ${b === sel ? "selected" : ""}>${b}</option>`).join("")}</select>`;
  // Gruppen-Checkbox: hakt alle Kästchen der Gruppe an/ab und zeigt Teilauswahl
  function wireGroups(root, onChange) {
    qsa("[data-grp]", root).forEach((g) => {
      const kids = qsa(`[data-in="${g.dataset.grp}"]`, root);
      const sync = () => { const n = kids.filter((k) => k.checked).length; g.checked = n === kids.length; g.indeterminate = n > 0 && n < kids.length; };
      sync();
      g.onchange = () => { kids.forEach((k) => (k.checked = g.checked)); g.indeterminate = false; onChange?.(kids, g.checked); root.dispatchEvent(new Event("grpsync")); };
      kids.forEach((k) => k.addEventListener("change", () => { sync(); root.dispatchEvent(new Event("grpsync")); }));
      root.addEventListener("grpsync", sync);
    });
  }

  const pzName = (n) => String(n || "").trim().replace(/^padelzone\s*/i, "").replace(/\s+/g, " ");

  function standorteSheet() {
    sheet(`<h3>Standorte</h3>
      <form id="sa" class="st-add">
        <input class="input" name="n" placeholder="Neuer Standort, z. B. Salzburg" required>
        ${blSelect("sab", "")}
        <button class="btn small">Standort hinzufügen</button>
        <p class="hint" style="margin:0">Nur den Ortsnamen eingeben. Bundesland ist Pflicht.</p>
      </form>
      <div class="check-list grp-list">${groupBL(S.standorte).map(([b, l], i) => `<label class="grp-head"><input type="checkbox" data-grp="s${i}"><b>${h(b)}</b><small>${l.length}</small></label>
        ${l.map((s) => `<div class="st-row grp-item"><label><input type="checkbox" data-in="s${i}" data-s="${s.id}" ${s.aktiv ? "checked" : ""}><span>${h(shortStandort(s.name))}</span></label>
          <button class="st-edit" data-edit="${s.id}" aria-label="${h(s.name)} bearbeiten">${ic("edit")}</button></div>`).join("")}`).join("")}</div>
      <p class="hint">Abgehakt = in der Auswahl sichtbar. Das Kästchen beim Bundesland schaltet alle Standorte darin auf einmal. Mit dem Stift Name und Bundesland ändern – bestehende Mängel übernehmen das automatisch.</p>
      <div class="btn-row" style="margin-top:12px"><button class="btn ghost" data-close>Fertig</button></div>`, (el, close) => {
      const reopen = async (msg) => { await loadBase(); close(); standorteSheet(); if (msg) toast(msg); };
      qs("#sa", el).onsubmit = async (e) => {
        e.preventDefault();
        const name = pzName(new FormData(e.target).get("n")), bundesland = qs("#sab", el).value;
        if (!bundesland) return toast("Bitte Bundesland wählen", true);
        if (S.standorte.some((x) => x.name.toLowerCase() === name.toLowerCase())) return toast("Diesen Standort gibt es schon", true);
        const { error } = await sb.from("standorte").insert({ name, bundesland });
        if (error) return fail(error);
        reopen("Standort hinzugefügt");
      };
      const setAktiv = async (ids, aktiv) => {
        const { error } = await sb.from("standorte").update({ aktiv }).in("id", ids);
        if (error) return fail(error);
        S.standorte.forEach((s) => { if (ids.includes(s.id)) s.aktiv = aktiv; });
      };
      wireGroups(el, (kids, on) => setAktiv(kids.map((k) => Number(k.dataset.s)), on));
      qsa("[data-s]", el).forEach((c) => c.addEventListener("change", () => setAktiv([Number(c.dataset.s)], c.checked)));
      qsa("[data-edit]", el).forEach((b) => (b.onclick = () => {
        const st = S.standorte.find((x) => x.id === Number(b.dataset.edit));
        const row = b.closest(".st-row");
        row.innerHTML = `<form class="st-form"><label class="label">Standort bearbeiten</label><input class="input" value="${h(st.name)}" required>
          <div style="margin-top:8px">${blSelect("seb", st.bundesland)}</div>
          <div class="st-btns"><button type="button" class="btn ghost small" data-x>Abbrechen</button><button class="btn small">Speichern</button></div></form>`;
        const f = qs("form", row), inp = qs("input", row);
        inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
        qs("[data-x]", row).onclick = () => reopen();
        f.onsubmit = async (e) => {
          e.preventDefault();
          const name = pzName(inp.value), bundesland = qs("#seb", row).value;
          if (!name) return;
          if (!bundesland) return toast("Bitte Bundesland wählen", true);
          if (S.standorte.some((x) => x.id !== st.id && x.name.toLowerCase() === name.toLowerCase())) return toast("Diesen Namen gibt es schon", true);
          const { error } = await sb.from("standorte").update({ name, bundesland }).eq("id", st.id);
          if (error) return fail(error);
          reopen("Standort gespeichert");
        };
      }));
    });
  }

  // ---------- Abzeichen ----------
  async function badgeData() {
    const id = S.me.id;
    const [mq, fq, kq] = await Promise.all([
      sb.from("maengel").select("id, status, prioritaet, created_at, erledigt_at, zugewiesen_an, created_by, geplant_fuer, standort_id").or(`zugewiesen_an.eq.${id},created_by.eq.${id}`),
      sb.from("fotos").select("id", { count: "exact", head: true }).eq("created_by", id),
      sb.from("verlauf").select("id", { count: "exact", head: true }).eq("user_id", id).is("status_neu", null).not("text", "is", null).not("text", "like", "Zugewiesen%").not("text", "like", "Zuweisung%"),
    ]);
    if (mq.error) throw mq.error;
    const data = mq.data;
    const mine = data.filter((m) => m.zugewiesen_an === id);
    const done = mine.filter((m) => m.status === "erledigt" && m.erledigt_at);
    const dur = (m) => new Date(m.erledigt_at) - startOf(m);
    const wk = (d) => { const t = new Date(d); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7)); const w1 = new Date(t.getFullYear(), 0, 4); return t.getFullYear() + "-" + Math.round(((t - w1) / TAG - 3 + ((w1.getDay() + 6) % 7)) / 7 + 1); };
    const proWoche = {}; done.forEach((m) => { const k = wk(m.erledigt_at); proWoche[k] = (proWoche[k] || 0) + 1; });
    const st = {
      done: done.length,
      fast1: done.filter((m) => dur(m) <= TAG).length,
      fast7: done.filter((m) => dur(m) <= 7 * TAG).length,
      prio1: done.filter((m) => m.prioritaet === 1).length,
      gemeldet: data.filter((m) => m.created_by === id).length,
      fotos: fq.count || 0,
      kommentare: kq.count || 0,
      standorte: new Set(done.map((m) => m.standort_id)).size,
      besteWoche: Math.max(0, ...Object.values(proWoche)),
      monate: new Set(done.map((m) => m.erledigt_at.slice(0, 7))).size,
      ueberJetzt: mine.filter(istUeber).length,
      avg: done.length ? done.reduce((s, m) => s + dur(m), 0) / done.length : null,
      woche: done.filter((m) => Date.now() - new Date(m.erledigt_at) < 7 * TAG).length,
    };
    const B = (key, icon, name, desc, have, need, tier) => ({ key, icon, name, desc, have: Math.min(have, need), need, ok: have >= need, tier });
    const sauber = (n) => (st.done >= n && st.ueberJetzt === 0 ? st.done : Math.min(st.done, n - 1));
    const badges = [
      // Bronze – Einstieg
      B("first", "🎉", "Los geht's", "Ersten Mangel erledigt", st.done, 1, "bronze"),
      B("b_d10", "✋", "Anpacker", "10 Mängel erledigt", st.done, 10, "bronze"),
      B("b_f1", "⚡", "Blitzschnell", "3 Mängel innerhalb 24 Std. erledigt", st.fast1, 3, "bronze"),
      B("b_f7", "🚀", "Flott", "10 Mängel innerhalb 7 Tagen erledigt", st.fast7, 10, "bronze"),
      B("b_p1", "🔥", "Feuerwehr", "3 dringende Mängel erledigt", st.prio1, 3, "bronze"),
      B("b_g10", "👀", "Adlerauge", "10 Mängel gemeldet", st.gemeldet, 10, "bronze"),
      B("b_foto", "📷", "Fotograf", "10 Fotos hochgeladen", st.fotos, 10, "bronze"),
      B("b_kom", "💬", "Kommunikator", "10 Kommentare geschrieben", st.kommentare, 10, "bronze"),
      // Silber – dranbleiben
      B("s_d50", "🛠️", "Routinier", "50 Mängel erledigt", st.done, 50, "silber"),
      B("s_f1", "⏱️", "Turbo", "15 Mängel innerhalb 24 Std. erledigt", st.fast1, 15, "silber"),
      B("s_f7", "🏎️", "Speedster", "30 Mängel innerhalb 7 Tagen erledigt", st.fast7, 30, "silber"),
      B("s_p1", "🚒", "Retter", "15 dringende Mängel erledigt", st.prio1, 15, "silber"),
      B("s_g50", "🔍", "Spürnase", "50 Mängel gemeldet", st.gemeldet, 50, "silber"),
      B("s_ort", "🗺️", "Weltenbummler", "An 5 Standorten Mängel erledigt", st.standorte, 5, "silber"),
      B("s_woche", "📅", "Wochenheld", "10 Mängel in einer Woche erledigt", st.besteWoche, 10, "silber"),
      B("s_clean", "🛡️", "Alles im Griff", "25 erledigt und nichts überfällig", sauber(25), 25, "silber"),
      // Gold – die Besten
      B("g_d150", "🏆", "Profi", "150 Mängel erledigt", st.done, 150, "gold"),
      B("g_d300", "👑", "Legende", "300 Mängel erledigt", st.done, 300, "gold"),
      B("g_f1", "🌩️", "Blitz-Legende", "50 Mängel innerhalb 24 Std. erledigt", st.fast1, 50, "gold"),
      B("g_f7", "🎯", "Speed-Profi", "100 Mängel innerhalb 7 Tagen erledigt", st.fast7, 100, "gold"),
      B("g_p1", "🦸", "Held", "50 dringende Mängel erledigt", st.prio1, 50, "gold"),
      B("g_g150", "🦅", "Adler", "150 Mängel gemeldet", st.gemeldet, 150, "gold"),
      B("g_ort", "🌍", "Überall zuhause", "An 15 Standorten Mängel erledigt", st.standorte, 15, "gold"),
      B("g_mon", "💎", "Dauerbrenner", "In 10 verschiedenen Monaten Mängel erledigt", st.monate, 10, "gold"),
    ];
    return { st, badges };
  }

  // Meldet neu erreichte Abzeichen (Vergleich mit dem zuletzt gesehenen Stand auf diesem Gerät)
  async function checkNewBadges(silent = false) {
    try {
      const { badges } = await badgeData();
      const key = "pz_badges_" + S.me.id, prev = lget(key);
      const ok = badges.filter((b) => b.ok).map((b) => b.key);
      lset(key, JSON.stringify(ok));
      if (silent || prev == null) return badges;
      const seen = JSON.parse(prev || "[]");
      const neu = badges.filter((b) => b.ok && !seen.includes(b.key));
      if (neu.length) setTimeout(() => badgePopup(neu), 400);
      return badges;
    } catch (e) { console.warn(e); return null; }
  }
  function badgePopup(list) {
    sheet(`<div class="badge-pop">${list.map((b) => `<div class="bp-icon">${b.icon}</div><h3>Neues Abzeichen!</h3><p><b>${h(b.name)}</b><br>${h(b.desc)}</p>`).join("")}
      <button class="btn block" data-close>Super!</button></div>`);
  }

  async function renderPushCard() {
    const el = qs("#pushcard"); if (!el) return;
    const st = await pushStatus().catch(() => "unsupported");
    const an = S.me.push_aktiv !== false;
    let hinweis = "";
    if (an && st === "off") hinweis = `<div class="alert warn" style="margin-top:10px">${ic("alert")} Auf diesem Handy noch nicht erlaubt.</div><button class="btn small" id="pushon" style="margin-top:8px">🔔 Jetzt erlauben</button>`;
    if (an && st === "denied") hinweis = `<p class="hint" style="margin:10px 0 0">Benachrichtigungen sind auf diesem Handy blockiert. In den Einstellungen des Browsers bzw. Handys für „padelzone-maengel.netlify.app“ wieder erlauben.</p>`;
    if (an && st === "unsupported") hinweis = istIOS() && !istStandalone()
      ? `<p class="hint" style="margin:10px 0 0">Auf dem iPhone funktionieren Push-Nachrichten nur, wenn die App über <b>Teilen → „Zum Home-Bildschirm“</b> installiert und von dort geöffnet wird (ab iOS 16.4).</p>`
      : `<p class="hint" style="margin:10px 0 0">Dieser Browser unterstützt keine Push-Nachrichten. Bitte Chrome oder Samsung Internet verwenden.</p>`;
    el.innerHTML = `<h2>Benachrichtigungen</h2>
      <label class="switch"><input type="checkbox" id="pushsw" ${an ? "checked" : ""}><span>Push-Nachrichten aufs Handy<small>Bei Zuweisung eines Mangels${isAdmin() ? " und bei neuen Mängeln" : ""}.</small></span></label>${hinweis}`;
    qs("#pushsw").onchange = async (e) => {
      if (e.target.checked) { await sb.from("profiles").update({ push_aktiv: true }).eq("id", S.me.id); S.me.push_aktiv = true; if (pushSupported() && Notification.permission !== "denied") await enablePush(); }
      else await disablePush();
      renderPushCard();
    };
    if (qs("#pushon")) qs("#pushon").onclick = async (e) => { const b = e.currentTarget; b.disabled = true; b.textContent = "Warte auf Bestätigung…"; await enablePush(); renderPushCard(); };
  }

  async function renderBadges() {
    const el = qs("#badgecard"); if (!el) return;
    let d; try { d = await badgeData(); } catch (e) { el.innerHTML = `<h2>Meine Abzeichen</h2><p class="hint">Konnte nicht geladen werden.</p>`; return; }
    lset("pz_badges_" + S.me.id, JSON.stringify(d.badges.filter((b) => b.ok).map((b) => b.key)));
    const { st, badges } = d, n = badges.filter((b) => b.ok).length;
    if (!qs("#badgecard")) return;
    qs("#badgecard").innerHTML = `<h2>Meine Abzeichen <span class="bcount">${n} / ${badges.length}</span></h2>
      <div class="bstats"><div><b>${st.done}</b><span>erledigt</span></div><div><b>${st.fast7}</b><span>≤ 7 Tage</span></div><div><b>${st.avg == null ? "–" : fmtDauer(st.avg).replace("unter 1 Tag", "< 1 Tag")}</b><span>Ø Dauer</span></div><div><b>${st.woche}</b><span>7 Tage</span></div></div>
      ${[["bronze", "🥉", "Bronze"], ["silber", "🥈", "Silber"], ["gold", "🥇", "Gold"]].map(([t, m, n]) => { const l = badges.filter((b) => b.tier === t); return `
        <div class="btier t-${t}"><span>${m} ${n}</span><small>${l.filter((b) => b.ok).length} / ${l.length}</small></div>
        <div class="bgrid">${l.map((b) => `<div class="bdg t-${t} ${b.ok ? "ok" : ""}" title="${h(b.desc)}">
        <div class="bi">${b.icon}</div><div class="bn">${h(b.name)}</div><div class="bd">${h(b.desc)}</div>
        ${b.ok ? `<div class="bok">${ic("check")}</div>` : `<div class="bprog"><i style="width:${Math.round((b.have / b.need) * 100)}%"></i></div><div class="bpn">${b.have} / ${b.need}</div>`}</div>`).join("")}</div>`; }).join("")}
      <p class="hint" style="margin:10px 0 0">Zählt Mängel, die dir zugewiesen sind und erledigt wurden. Die Dauer wird ab Erfassung gemessen.</p>`;
  }

  // ---------- Profil ----------
  function profileView() {
    const theme = lget("pz_theme") || "auto";
    shell({ title: "Mein Profil", body: profilTabs("profil") + `
      <div class="card" style="display:flex;gap:14px;align-items:center"><div class="avatar" style="width:52px;height:52px;font-size:18px">${h(initials(S.me.full_name))}</div>
        <div><div style="font-weight:800;font-size:17px">${h(S.me.full_name)}</div><div class="hint" style="margin:0">${h(S.me.email)} · ${S.me.role === "admin" ? "Admin" : "Mitarbeiter"}</div></div></div>
      <div class="card" id="badgecard"><h2>Meine Abzeichen</h2>${loading()}</div>
      <div class="card"><h2>Einstellungen</h2>
        <div class="field"><label>Name</label><input class="input" id="pn" value="${h(S.me.full_name)}"></div>
        <label class="switch"><input type="checkbox" id="pmz" ${S.me.mail_zuweisung !== false ? "checked" : ""}><span>E-Mail, wenn mir ein Mangel zugewiesen wird</span></label>
        ${isAdmin() ? `<label class="switch"><input type="checkbox" id="pb" ${S.me.benachrichtigen ? "checked" : ""}><span>Admin-E-Mail bei neuen Mängeln und Zuweisungen<small>Auch wenn der Mangel jemand anderem zugewiesen wird.</small></span></label>` : ""}
        <div class="field" style="margin-top:10px"><label>Darstellung</label><select class="input" id="pt">
          <option value="auto" ${theme === "auto" ? "selected" : ""}>Automatisch</option><option value="light" ${theme === "light" ? "selected" : ""}>Hell</option><option value="dark" ${theme === "dark" ? "selected" : ""}>Dunkel</option></select></div>
        <button class="btn dark block" id="ps">Speichern</button></div>
      <div class="card" id="pushcard"><h2>Benachrichtigungen</h2><p class="hint" style="margin:0">Wird geprüft…</p></div>
      <div class="card"><h2>Passwort ändern</h2>
        <form id="pf"><div class="field"><input class="input" type="password" name="pw" minlength="8" required placeholder="Neues Passwort (min. 8 Zeichen)" autocomplete="new-password"></div>
        <button class="btn ghost block">Passwort ändern</button></form></div>
      <div style="margin-top:16px"><button class="btn danger block" id="lo">Abmelden</button></div>
      <p class="hint center" style="margin-top:18px">PADELZONE Mängeldokumentation</p>` });
    qs("#ps").onclick = async () => {
      const upd = { full_name: qs("#pn").value.trim() || S.me.full_name, mail_zuweisung: qs("#pmz").checked };
      if (qs("#pb")) upd.benachrichtigen = qs("#pb").checked;
      const { error } = await sb.from("profiles").update(upd).eq("id", S.me.id);
      if (error) return fail(error);
      const t = qs("#pt").value; lset("pz_theme", t); applyTheme();
      await loadMe(); await loadBase(); toast("Gespeichert"); profileView();
    };
    qs("#pf").onsubmit = async (e) => {
      e.preventDefault();
      const { error } = await sb.auth.updateUser({ password: new FormData(e.target).get("pw") });
      if (error) return fail(error);
      e.target.reset(); toast("Passwort geändert");
    };
    qs("#lo").onclick = () => sb.auth.signOut();
    renderBadges();
    renderPushCard();
  }

  function applyTheme() {
    const t = lget("pz_theme");
    if (t === "light" || t === "dark") document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  }

  // ---------- Router ----------
  async function route() {
    if (!S.session) return authView();
    if (!S.me || !S.me.aktiv) return pendingView();
    const r = (location.hash || "#/").slice(1);
    let mm;
    try {
      if (r === "/" || r === "") await listView();
      else if (r === "/neu") await formView();
      else if ((mm = r.match(/^\/mangel\/([0-9a-f-]{36})\/bearbeiten$/))) await formView(mm[1]);
      else if ((mm = r.match(/^\/mangel\/([0-9a-f-]{36})$/))) await detailView(mm[1]);
      else if (r === "/admin") await adminView();
      else if (r === "/auswertung") await auswertungView();
      else if (r === "/profil") profileView();
      else location.hash = "#/";
    } catch (e) { fail(e); }
  }

  function hashError() {
    const m = location.hash.match(/error_description=([^&]+)/);
    if (!m) return;
    const d = decodeURIComponent(m[1].replace(/\+/g, " "));
    history.replaceState(null, "", location.pathname);
    toast(/expired|invalid/i.test(d) ? "Der Link ist abgelaufen oder wurde schon verwendet. Bitte einloggen oder neu anfordern." : d, true);
  }

  // ---------- Push-Benachrichtigungen ----------
  const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const istIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
  const istStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  function sendMail(mangel_id, art) {
    sb.functions.invoke("notify", { body: { mangel_id, art } }).then(({ data, error }) => { if (error || data?.sent === false) console.warn("Mail nicht versendet", error || data); });
  }
  function sendPush(mangel_id, art) {
    sb.functions.invoke("push", { body: { mangel_id, art } }).then(({ error }) => { if (error) console.warn("Push nicht gesendet", error); });
  }
  function b64ToUint8(b64) {
    const p = "=".repeat((4 - (b64.length % 4)) % 4), s = atob((b64 + p).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from([...s].map((c) => c.charCodeAt(0)));
  }
  async function pushStatus() {
    if (!pushSupported()) return "unsupported";
    if (Notification.permission === "denied") return "denied";
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    return sub && Notification.permission === "granted" ? "on" : "off";
  }
  async function enablePush() {
    if (!pushSupported()) { toast(istIOS() && !istStandalone() ? "Auf dem iPhone zuerst die App über „Teilen → Zum Home-Bildschirm“ installieren und von dort öffnen." : "Dieser Browser unterstützt keine Benachrichtigungen.", true); return false; }
    let perm;
    try {
      // Manche Browser (z. B. Samsung Internet als Web-App) zeigen kein Fenster und antworten nie -> nach 6 s Anleitung zeigen
      perm = await Promise.race([
        new Promise((res) => { const r = Notification.requestPermission(res); if (r && r.then) r.then(res); }),
        new Promise((res) => setTimeout(() => res("timeout"), 6000)),
      ]);
    } catch (e) { perm = "error"; }
    if (perm !== "granted") { pushHilfe(perm); return false; }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(CFG.vapidPublic) });
    const j = sub.toJSON();
    const { error } = await sb.from("push_subscriptions").upsert({ user_id: S.me.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: "endpoint" });
    if (error) { fail(error); return false; }
    if (S.me.push_aktiv === false) { await sb.from("profiles").update({ push_aktiv: true }).eq("id", S.me.id); S.me.push_aktiv = true; }
    toast("Benachrichtigungen aktiviert");
    return true;
  }
  function pushHilfe(perm) {
    const samsung = /SamsungBrowser/i.test(navigator.userAgent), ios = istIOS(), app = istStandalone();
    const schritte = ios ? `
        <li>iPhone-<b>Einstellungen</b> öffnen → <b>Mitteilungen</b>.</li>
        <li>In der Liste <b>PZ Mängel</b> wählen und <b>Mitteilungen erlauben</b> einschalten.</li>
        <li>App neu öffnen.</li>` : samsung ? `
        ${app ? `<li><b>Am einfachsten:</b> Android-<b>Einstellungen</b> → <b>Apps</b> → <b>PZ Mängel</b> → <b>Benachrichtigungen</b> → <b>Benachrichtigungen zulassen</b> einschalten. Danach die App neu öffnen – fertig.</li>
        <li>Falls „PZ Mängel“ dort nicht aufscheint:</li>` : ""}
        <li>In Samsung Internet unten rechts auf <b>☰ Menü</b> → <b>Einstellungen</b> → <b>Websites und Downloads</b> (bzw. <b>Datenschutz</b>) → <b>Benachrichtigungen</b>.</li>
        <li><b>„Websites dürfen fragen“</b> einschalten und – falls aufgeführt – <b>padelzone-maengel.netlify.app</b> auf <b>Erlauben</b> stellen.</li>
        <li>Prüfen: Android-<b>Einstellungen</b> → <b>Apps</b> → <b>Samsung Internet</b> → <b>Benachrichtigungen</b> → <b>an</b>.</li>
        <li>App neu öffnen und erneut auf <b>Erlauben</b> tippen – dann erscheint das Fenster des Browsers, dort ebenfalls <b>Erlauben</b>.</li>` : `
        <li>Oben in der Adressleiste auf das <b>Schloss-Symbol</b> tippen → <b>Berechtigungen</b> bzw. <b>Website-Einstellungen</b>.</li>
        <li><b>Benachrichtigungen</b> auf <b>Erlauben</b> stellen.</li>
        <li>Prüfen: Android-<b>Einstellungen</b> → <b>Apps</b> → <b>Chrome</b> → <b>Benachrichtigungen</b> → <b>an</b>.</li>
        <li>App neu öffnen.</li>`;
    sheet(`<h3>Benachrichtigungen noch nicht erlaubt</h3>
      <p class="hint" style="margin-top:-6px">${perm === "denied" ? "Benachrichtigungen sind für diese App blockiert." : perm === "timeout" ? "Das Handy hat kein Erlauben-Fenster angezeigt." : "Das Erlauben-Fenster wurde geschlossen oder nicht angezeigt."} So schaltest du sie frei:</p>
      <ol class="steps">${schritte}</ol>
      <button class="btn block" data-close>Verstanden</button>`);
  }

  async function disablePush() {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) { await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint); await sub.unsubscribe(); }
    await sb.from("profiles").update({ push_aktiv: false }).eq("id", S.me.id); S.me.push_aktiv = false;
    toast("Benachrichtigungen ausgeschaltet");
  }
  // Push ist standardmäßig an: still anmelden, wenn erlaubt; sonst bei jedem App-Start nachfragen, bis der Nutzer selbst ausschaltet
  let pushAsked = false;
  async function ensurePush() {
    if (!S.me?.aktiv || S.me.push_aktiv === false || !pushSupported()) return;
    if (Notification.permission === "granted") {
      try {
        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(CFG.vapidPublic) });
        const j = sub.toJSON();
        await sb.from("push_subscriptions").upsert({ user_id: S.me.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: "endpoint" });
      } catch (e) { console.warn("Push-Anmeldung fehlgeschlagen", e); }
      return;
    }
    if (Notification.permission !== "default" || pushAsked) return;
    pushAsked = true;
    sheet(`<div class="badge-pop"><div class="bp-icon">🔔</div><h3>Benachrichtigungen erlauben</h3>
      <p>Damit du eine Nachricht aufs Handy bekommst, sobald dir ein Mangel zugewiesen wird, bitte einmal erlauben.</p>
      <button class="btn block" id="pushyes">Erlauben</button>
      <button class="linkbtn" data-close style="margin-top:8px">Später</button></div>`, (el, close) => {
      qs("#pushyes", el).onclick = async () => { close(); await enablePush(); };
    });
  }

  // ---------- Hinweis-Zahl: mir zugewiesene, noch offene Mängel ----------
  const meinOffen = (m) => m.zugewiesen_an === S.me?.id && m.status === "offen" && !istGeplant(m);
  // Überfällige: Mitarbeiter = eigene zugewiesene, Admins = alle sichtbaren
  const relevantUeber = (m) => istUeber(m) && (isAdmin() || m.zugewiesen_an === S.me?.id);
  function setUeber(n) {
    S.ueberN = n;
    const el = document.getElementById("navmaengel");
    if (el) el.classList.toggle("alarm", !!n);
  }
  function setBadge(n) {
    S.badge = n;
    const el = document.getElementById("navbadge");
    if (el) { el.textContent = n || ""; el.classList.toggle("hidden", !n); }
    try { if ("setAppBadge" in navigator) n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch {}
    document.title = (n ? `(${n}) ` : "") + "PZ Mängel";
  }
  async function refreshBadge() {
    if (!S.session || !S.me?.aktiv) return setBadge(0);
    const today = new Date().toISOString().slice(0, 10);
    const { count, error } = await sb.from("maengel").select("id", { count: "exact", head: true })
      .eq("zugewiesen_an", S.me.id).eq("status", "offen").or(`geplant_fuer.is.null,geplant_fuer.lte.${today}`);
    if (!error) setBadge(count || 0);
    // überfällig: offen/in Arbeit, Startdatum älter als X Tage
    const X = S.cfg?.ueberfaellig_tage ?? 7, cut = new Date(Date.now() - (X + 1) * TAG);
    let q = sb.from("maengel").select("id, status, created_at, geplant_fuer, zugewiesen_an").neq("status", "erledigt").lt("created_at", cut.toISOString());
    if (!isAdmin()) q = q.eq("zugewiesen_an", S.me.id);
    const r = await q;
    if (!r.error) setUeber(r.data.filter(relevantUeber).length);
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { refreshBadge(); ensurePush(); renderPushCard(); } });

  async function boot() {
    hashError();
    const { data } = await sb.auth.getSession();
    S.session = data.session;
    if (S.session) {
      try { await loadMe(); if (S.me?.aktiv) await loadBase(); } catch (e) { fail(e); }
    } else S.me = null;
    await route();
    refreshBadge();
    if (S.recovery) recoveryView();
  }

  applyTheme();
  let lastUser = null;
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === "PASSWORD_RECOVERY") S.recovery = true;
    const uid = session?.user?.id || null;
    if (ev === "SIGNED_OUT" || (ev === "SIGNED_IN" && uid !== lastUser) || ev === "PASSWORD_RECOVERY") {
      lastUser = uid;
      setTimeout(boot, 0);
    }
  });
  window.addEventListener("hashchange", route);
  sb.auth.getSession().then(({ data }) => { lastUser = data.session?.user?.id || null; boot(); });

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
