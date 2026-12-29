// Spielregeln und Raumverwaltung. Läuft auf dem Server, damit niemand Würfel oder Züge fälschen kann.
const num = (r, i) => (r < 2 ? i + 2 : 12 - i), idx = (r, n) => (r < 2 ? n - 2 : 12 - n);
const NAMES = ["Koralle", "Bernstein", "Amethyst", "Saphir"];
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const rnd = (n) => { const a = new Uint8Array(1), m = 256 - (256 % n); do crypto.getRandomValues(a); while (a[0] >= m); return a[0] % n; };
const d6 = () => rnd(6) + 1;
const fail = (m) => { throw Object.assign(new Error(m), { user: true }); };
const hash = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const clean = (n) => { const s = String(n ?? "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, "").trim().slice(0, 14); return !s || s.toLowerCase() === "du" ? "Gast" : s; };
const player = (n) => ({ n, k: "h", m: [[], [], [], []], l: [0, 0, 0, 0], x: 0, gone: false });
const lobby = (names) => ({ phase: "lobby", p: names.map(player), cur: 0, q: [], w: null, c: null, shut: [false, false, false, false], pend: [], hit: false, log: "", roll: 0, skip: [] });

export function options(S, w) {
  const p = S.p[w], o = [];
  const add = (r, n) => {
    const i = idx(r, n), last = p.m[r].length ? p.m[r].at(-1) : -1;
    if (!S.shut[r] && i > last && (i < 10 || p.m[r].length >= 5) && !o.some((e) => e.r === r && e.i === i)) o.push({ r, i });
  };
  for (let r = 0; r < 4; r++) {
    if (S.phase === "white") add(r, S.w[0] + S.w[1]);
    if (S.phase === "color" && !S.shut[r]) { add(r, S.w[0] + S.c[r]); add(r, S.w[1] + S.c[r]); }
  }
  return o;
}
function mark(S, w, o) {
  const p = S.p[w];
  p.m[o.r].push(o.i);
  if (o.i === 10) { p.l[o.r] = 1; if (!S.pend.includes(o.r)) S.pend.push(o.r); }
  if (w === S.cur) S.hit = true;
  S.log = `${p.n}: ${NAMES[o.r]} ${num(o.r, o.i)}${o.i === 10 ? ", Reihe geschlossen" : ""}`;
}
function settle(S) {
  for (const r of S.pend) S.shut[r] = true;
  S.pend = [];
  if (S.shut.filter(Boolean).length > 1 || S.p.some((p) => p.x > 3)) { S.phase = "over"; return true; }
  return false;
}
function endTurn(S, free) {
  if (!S.hit && !free) { S.p[S.cur].x++; S.log = `${S.p[S.cur].n}: Fehlwurf, 5 Punkte Abzug`; }
  if (settle(S)) return;
  S.cur = (S.cur + 1) % S.p.length; S.phase = "roll";
}
function advance(S) {
  for (let n = 0; n < 60 && S.phase !== "over" && S.phase !== "lobby"; n++) {
    if (S.p.filter((p) => !p.gone).length < 2) { S.phase = "over"; S.log = "Alle anderen haben den Raum verlassen"; return; }
    const gone = S.p[S.cur].gone;
    if (S.phase === "roll") { if (!gone) return; S.cur = (S.cur + 1) % S.p.length; }
    else if (S.phase === "white") {
      S.q = S.q.filter((w) => { if (S.p[w].gone) return false; if (options(S, w).length) return true; S.skip.push(w); return false; });
      if (S.q.length) return;
      if (!settle(S)) S.phase = "color";
    } else if (gone) endTurn(S, true);
    else if (S.hit && !options(S, S.cur).length) endTurn(S);
    else return;
  }
}
function play(S, me, a, idle) {
  if (a.do === "leave") {
    if (S.phase !== "lobby") { S.p[me].gone = true; S.log = `${S.p[me].n} hat den Raum verlassen`; advance(S); }
    return;
  }
  if (a.do === "start") {
    if (S.phase !== "lobby") fail("Das Spiel läuft schon");
    if (me !== 0) fail("Nur wer den Raum erstellt hat, kann starten");
    if (S.p.length < 2) fail("Es fehlt noch jemand zum Mitspielen");
    S.phase = "roll"; S.cur = rnd(S.p.length); return;
  }
  if (a.do === "roll") {
    if (S.phase !== "roll" || S.cur !== me) fail("Du bist gerade nicht dran");
    S.w = [d6(), d6()]; S.c = [d6(), d6(), d6(), d6()]; S.roll++; S.hit = false; S.log = ""; S.skip = [];
    S.phase = "white"; S.q = S.p.map((_, i) => (S.cur + i) % S.p.length); advance(S); return;
  }
  if (a.do === "place") {
    if (a.roll !== S.roll || a.phase !== S.phase) fail("Dieser Zug ist schon vorbei");
    const mine = S.phase === "white" ? S.q.includes(me) : S.phase === "color" && S.cur === me;
    if (!mine) fail("Du bist gerade nicht dran");
    let o = null;
    if (a.o) { o = options(S, me).find((e) => e.r === a.o.r && e.i === a.o.i); if (!o) fail("Dieses Feld geht gerade nicht"); }
    if (o) mark(S, me, o);
    if (S.phase === "white") S.q = S.q.filter((w) => w !== me); else endTurn(S);
    advance(S); return;
  }
  if (a.do === "nudge") {
    if (idle < 60000) fail("Bitte noch einen Moment warten");
    if (S.phase === "white") { S.log = "Weiter ohne die fehlenden Antworten"; S.q = []; }
    else if (S.phase === "color") { S.log = `${S.p[S.cur].n} wurde übersprungen`; endTurn(S, true); }
    else if (S.phase === "roll") { S.log = `${S.p[S.cur].n} wurde übersprungen`; S.cur = (S.cur + 1) % S.p.length; }
    else fail("Gerade wartet niemand");
    advance(S); return;
  }
  fail("Unbekannte Aktion");
}

// Platzschlüssel: "hash" oder "hash|konto-id"
const uidOf = (t) => t.split("|")[1];
const score = (p) => [0, 1, 2, 3].reduce((s, r) => { const n = p.m[r].length + (p.l[r] ? 1 : 0); return s + (n * (n + 1)) / 2; }, 0) - 5 * p.x;
export function results(S, tokens) {
  if (S.shut.filter(Boolean).length < 2 && !S.p.some((p) => p.x > 3)) return []; // abgebrochene Spiele zählen nicht
  const top = Math.max(...S.p.filter((p) => !p.gone).map(score));
  return S.p.map((p, i) => ({ uid: uidOf(tokens[i]), score: score(p), won: !p.gone && score(p) === top }))
    .filter((r, i, all) => r.uid && all.findIndex((x) => x.uid === r.uid) === i);
}

// store: count(sinceMs), clean(), insert(row), get(code), update(code, version, state, tokens), remove(code)
export async function handle(a, store, uid) {
  const seal = async (t) => (await hash(t)) + (uid ? `|${uid}` : "");
  if (!a || typeof a !== "object") fail("Ungültige Anfrage");
  // Benutzernamen: gibt es nur einmal, Groß- und Kleinschreibung zählt nicht
  if (a.do === "name-free" || a.do === "username") {
    const name = String(a.name ?? "").trim();
    if (!/^[A-Za-z0-9ÄÖÜäöüß._-]{3,14}$/.test(name)) fail("Der Benutzername braucht 3 bis 14 Zeichen: Buchstaben, Zahlen, Punkt oder Strich");
    if (/^(du|gast.*|karat|admin)$/i.test(name)) fail("Dieser Benutzername ist nicht erlaubt");
    if (a.do === "username") {
      if (!uid) fail("Bitte melde dich neu an");
      if (!(await store.setName(uid, name))) fail("Dieser Benutzername ist schon vergeben");
      return { out: { username: name } };
    }
    return { out: { free: !(await store.nameTaken(name)) } };
  }
  if (a.do === "create" || a.do === "join") {
    const own = uid && (await store.nameOf(uid)), want = clean(a.name);
    a = { ...a, name: own || (await store.nameTaken(want) ? `${want.slice(0, 7)} (Gast)` : want) };
  }
  const out = (code, S, version, me, token) => ({ code, version, seat: me, state: S, ...(token ? { token } : {}) });
  if (a.do === "create") {
    if (await store.count(60000) >= 20) fail("Gerade entstehen sehr viele Räume, versuch es gleich nochmal");
    await store.clean();
    const token = crypto.randomUUID(), S = lobby([clean(a.name)]), tokens = [await seal(token)];
    for (let n = 0; n < 5; n++) {
      const code = Array.from({ length: 5 }, () => ABC[rnd(32)]).join("");
      if (await store.insert({ code, state: S, tokens })) return { out: out(code, S, 1, 0, token) };
    }
    fail("Raum konnte nicht erstellt werden");
  }
  const code = String(a.code ?? "").toUpperCase().trim();
  if (!/^[A-Z2-9]{5}$/.test(code)) fail("Der Code besteht aus fünf Zeichen");
  const key = await hash(String(a.token ?? "").slice(0, 80));
  for (let n = 0; n < 6; n++) {
    const row = await store.get(code);
    if (!row) fail("Diesen Raum gibt es nicht (mehr)");
    const S = row.state; let tokens = row.tokens, me = tokens.findIndex((t) => t.split("|")[0] === key), token;
    const before = S.phase;
    if (a.do === "join" && me < 0) {
      if (S.phase !== "lobby") fail("In diesem Raum läuft schon ein Spiel");
      if (S.p.length > 4) fail("Der Raum ist voll");
      token = crypto.randomUUID(); tokens = [...tokens, await seal(token)]; me = S.p.length;
      let name = clean(a.name), k = 2; const base = name.slice(0, 11);
      while (S.p.some((p) => p.n.toLowerCase() === name.toLowerCase())) name = `${base} ${k++}`;
      S.p.push(player(name));
    } else {
      if (me < 0) fail("Du gehörst nicht zu diesem Raum");
      if (a.do === "get" || a.do === "join") return { out: out(code, S, row.version, me) };
      if (a.do === "again") {
        if (S.phase === "lobby") return { out: out(code, S, row.version, me) };
        if (S.phase !== "over") fail("Das Spiel läuft noch");
        const stay = S.p.map((p, i) => i).filter((i) => !S.p[i].gone), names = stay.map((i) => S.p[i].n), roll = S.roll;
        Object.assign(S, lobby(names), { roll }); tokens = stay.map((i) => tokens[i]); me = stay.indexOf(me);
      } else if (a.do === "leave" && S.phase === "lobby") {
        S.p.splice(me, 1); tokens = tokens.filter((_, i) => i !== me);
        if (!S.p.length) { await store.remove(code); return { out: { left: true } }; }
      } else play(S, me, a, Date.now() - Date.parse(row.updated_at));
    }
    if (await store.update(code, row.version, S, tokens)) return { results: before !== "over" && S.phase === "over" ? results(S, tokens) : [], out: a.do === "leave" ? { left: true } : out(code, S, row.version + 1, me, token), ping: code };
  }
  fail("Gerade ist viel los, versuch es nochmal");
}
