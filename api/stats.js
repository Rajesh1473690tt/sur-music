"use strict";
/* Visitor stats. Data is kept in Upstash Redis (Vercel → Storage). */
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(cmds) {
  const r = await fetch(URL_ + "/pipeline", { method: "POST", headers: { authorization: "Bearer " + TOKEN, "content-type": "application/json" }, body: JSON.stringify(cmds) });
  const j = await r.json();
  if (!r.ok || !Array.isArray(j)) throw new Error("storage error");
  return j.map((x) => { if (x.error) throw new Error(x.error); return x.result; });
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!URL_ || !TOKEN) return res.status(503).json({ ok: false, error: "Database not connected" });
  try {
    let b = req.body || {};
    if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
    const vid = /^[a-z0-9]{8,40}$/.test(b.vid) ? b.vid : "";
    if (req.method === "POST") {
      if (!vid) return res.status(400).json({ ok: false, error: "Bad request" });
      if (b.op === "visit") await redis([["INCR", "st:opens"], ["SADD", "st:visitors", vid]]);
      else if (b.op === "listen") await redis([["INCR", "st:plays"], ["SADD", "st:listeners", vid]]);
      else if (b.op === "name") {
        const name = String(b.name || "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, "").trim().slice(0, 30);
        if (!name) return res.status(400).json({ ok: false, error: "Name is empty" });
        await redis([["HSET", "st:names", vid, name], ["ZADD", "st:recent", Date.now(), vid]]);
      } else return res.status(400).json({ ok: false, error: "Unknown op" });
      return res.status(200).json({ ok: true });
    }
    const [opens, visitors, listeners, plays, ids] = await redis([["GET", "st:opens"], ["SCARD", "st:visitors"], ["SCARD", "st:listeners"], ["GET", "st:plays"], ["ZREVRANGE", "st:recent", 0, 99]]);
    const names = ids.length ? (await redis([["HMGET", "st:names", ...ids]]))[0].filter(Boolean) : [];
    return res.status(200).json({ ok: true, opens: +opens || 0, visitors: +visitors || 0, listeners: +listeners || 0, plays: +plays || 0, names });
  } catch {
    return res.status(502).json({ ok: false, error: "Stats unavailable" });
  }
};
