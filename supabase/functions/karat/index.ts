// @ts-nocheck
import { handle } from "./core.js";
const URL_ = Deno.env.get("SUPABASE_URL"), KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
async function db(path, method = "GET", body, prefer = "return=representation") {
  const r = await fetch(`${URL_}/rest/v1/rooms${path}`, { method, headers: { ...H, Prefer: prefer }, body: body && JSON.stringify(body) });
  if (r.status === 409) return null;
  if (!r.ok) throw new Error(`db ${r.status} ${await r.text()}`);
  return r.status === 204 ? [] : r.json();
}
const ago = (ms) => encodeURIComponent(new Date(Date.now() - ms).toISOString());
const store = {
  count: async (ms) => (await db(`?select=code&created_at=gt.${ago(ms)}&limit=50`)).length,
  clean: () => db(`?updated_at=lt.${ago(3 * 864e5)}`, "DELETE", undefined, "return=representation"),
  insert: async (row) => !!(await db("", "POST", row)),
  get: async (code) => (await db(`?code=eq.${code}&select=*`))[0],
  update: async (code, v, state, tokens) => (await db(`?code=eq.${code}&version=eq.${v}`, "PATCH", { state, tokens, version: v + 1, updated_at: new Date().toISOString() })).length === 1,
  remove: (code) => db(`?code=eq.${code}`, "DELETE"),
};
async function account(token) {
  if (typeof token !== "string" || token.length > 3000) return null;
  const r = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } });
  return r.ok ? (await r.json()).id : null;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const send = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: cors });
  if (req.method !== "POST") return send({ error: "Nur POST" }, 405);
  try {
    const text = await req.text();
    if (text.length > 5000) return send({ error: "Anfrage zu groß" }, 413);
    let body; try { body = JSON.parse(text); } catch { return send({ error: "Ungültige Anfrage" }, 400); }
    const uid = body?.account ? await account(body.account) : null;
    if (body?.do === "delete-account") {
      if (!uid) return send({ error: "Bitte melde dich neu an" }, 401);
      const r = await fetch(`${URL_}/auth/v1/admin/users/${uid}`, { method: "DELETE", headers: H });
      return r.ok ? send({ deleted: true }) : send({ error: "Das Konto konnte nicht gelöscht werden" }, 500);
    }
    const { out, ping, results = [] } = await handle(body, store, uid);
    await Promise.all(results.map((r) => fetch(`${URL_}/rest/v1/rpc/record_result`, { method: "POST", headers: H, body: JSON.stringify({ p_user: r.uid, p_score: r.score, p_won: r.won }) }).then((x) => { if (!x.ok) console.error("stats", x.status); }, () => {})));
    // Nur ein Weckruf ohne Spielinhalt: Den Stand holt sich jedes Gerät danach selbst mit seinem Schlüssel.
    if (ping) await fetch(`${URL_}/realtime/v1/api/broadcast`, { method: "POST", headers: H, body: JSON.stringify({ messages: [{ topic: `raum-${ping}`, event: "neu", payload: {} }] }) }).catch(() => {});
    return send(out);
  } catch (e) {
    if (e.user) return send({ error: e.message }, 400);
    console.error(e); return send({ error: "Da ist etwas schiefgegangen" }, 500);
  }
});
