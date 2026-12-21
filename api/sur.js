"use strict";
/* Sur Music — multi-source proxy (Vercel serverless).
   ব্রাউজার থেকে সরাসরি এই এপিআইগুলো ডাকলে CORS সমস্যা হয়, তাই সার্ভার দিয়ে ডাকা হচ্ছে।
   ops: search | audio | video | link | ai */
const crypto = require("crypto");
const enc = encodeURIComponent;
const UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36";

/* ---------- সব সোর্স এক জায়গায় ---------- */
const SRC = {
  nexrayMp3: (u) => `https://api.nexray.eu.cc/downloader/ytmp3?url=${enc(u)}`,
  jerryMp3: (u) => `https://jerrycoder.oggyapi.workers.dev/down/ytmp3?url=${enc(u)}`,
  jerryMp4: (u) => `https://jerrycoder.oggyapi.workers.dev/down/ytmp4?url=${enc(u)}`,
  xrinaMp3: (u) => `https://apiii-xrina.my.id/download/ytmp3?url=${enc(u)}`,
  xrinaMp4: (u) => `https://apiii-xrina.my.id/download/ytmp4?url=${enc(u)}`,
  xrinaDl: (u) => `https://apiii-xrina.my.id/download/youtube-dl?url=${enc(u)}`,
  xrinaPlay: (q) => `https://apiii-xrina.my.id/download/play?q=${enc(q)}`,
  xrinaSpotify: (q) => `https://apiii-xrina.my.id/download/play-spotify?query=${enc(q)}`,
  azbryPlay: (q) => `https://api.azbry.com/api/download/ytplay2?q=${enc(q)}`,
  jawad: (u) => `https://jawad-tech.vercel.app/downloader?url=${enc(u)}`,
  xrinaGpt: (t) => `https://apiii-xrina.my.id/ai/gpt?text=${enc(t)}`,
};

/* ---------- helpers ---------- */
async function getJson(url, ms = 15000) {
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, accept: "application/json,*/*" }, signal: ac.signal });
    const txt = await r.text();
    try { return JSON.parse(txt); } catch { return { _text: txt.slice(0, 4000) }; }
  } finally { clearTimeout(tm); }
}
// প্রথম যে সফল হয় সেটা নাও; সবগুলো ব্যর্থ হলে reject
function firstOk(ps) {
  return new Promise((ok, no) => {
    let n = ps.length;
    const fail = () => { if (--n === 0) no(new Error("সব সোর্স ব্যর্থ")); };
    ps.forEach((p) => p.then((v) => (v ? ok(v) : fail()), fail));
  });
}

/* ---------- রেসপন্স যেমনই হোক, ভেতর থেকে দরকারি জিনিস খুঁজে নেয় ---------- */
const isUrl = (s) => typeof s === "string" && /^https?:\/\//i.test(s.trim());
const isImg = (s) => /\.(jpe?g|png|webp|gif|svg|avif)(\?|#|$)/i.test(s) || /(ytimg\.com|scdn\.co|googleusercontent\.com)/i.test(s);
const isYt = (s) => /^https?:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(s);
const isPage = (s) => isYt(s) || /open\.spotify\.com/i.test(s);

function walk(o, path = "", out = [], d = 0) {
  if (o == null || d > 8) return out;
  if (typeof o === "string" || typeof o === "number") out.push([path.toLowerCase(), o]);
  else if (typeof o === "object") for (const k of Object.keys(o)) walk(o[k], path ? path + "." + k : k, out, d + 1);
  return out;
}
const toSec = (v) => {
  if (typeof v === "number") return v > 10000 ? Math.round(v / 1000) : Math.round(v);
  if (typeof v !== "string") return 0;
  if (/^\d+(:\d+){1,2}$/.test(v)) return v.split(":").reduce((a, b) => a * 60 + +b, 0);
  return /^\d+$/.test(v) ? toSec(+v) : 0;
};
function parse(json, kind = "audio") {
  const flat = walk(json);
  const str = (v) => typeof v === "string" && v.trim() && !isUrl(v);
  const pickStr = (re, avoid) => { const h = flat.find(([k, v]) => re.test(k) && str(v) && !(avoid && avoid.test(k))); return h ? String(h[1]).trim() : ""; };

  // মিডিয়া লিংক বাছাই (স্কোর দিয়ে)
  const media = flat.filter(([, v]) => isUrl(v) && !isImg(v) && !isPage(v));
  const score = ([k, v]) => {
    let s = 0;
    const a = /mp3|m4a|opus|\.webm|audio/i, b = /mp4|video/i;
    if (kind === "audio") { if (a.test(v)) s += 4; if (a.test(k)) s += 3; if (b.test(v)) s -= 4; if (b.test(k)) s -= 3; }
    if (kind === "video") { if (b.test(v)) s += 4; if (b.test(k)) s += 3; if (a.test(v)) s -= 4; if (a.test(k)) s -= 3; }
    if (/download|dl$|link|url/.test(k)) s += 1;
    return s;
  };
  let best = null, bs = -99;
  for (const m of media) { const s = score(m); if (s > bs) { bs = s; best = m; } }

  const artH = flat.find(([k, v]) => isUrl(v) && isImg(v) && !/avatar|channel/.test(k)) || flat.find(([k, v]) => isUrl(v) && isImg(v)) ||
    flat.find(([k, v]) => isUrl(v) && /thumb|cover|poster|image/.test(k) && !/mp3|audio|video|mp4/i.test(k + v));
  const durH = flat.find(([k, v]) => /duration|length|durasi|seconds/.test(k) && toSec(v) > 0);
  const ytH = flat.find(([, v]) => isUrl(v) && isYt(v));
  const text = (flat.filter(([, v]) => str(v)).sort((x, y) => String(y[1]).length - String(x[1]).length)[0] || [])[1] || json?._text || "";

  return {
    media: best ? best[1].trim() : "",
    all: media.map((m) => m[1].trim()).filter((v, i, a) => a.indexOf(v) === i).slice(0, 8),
    title: pickStr(/title|judul/) || pickStr(/(^|\.)name$/, /author|artist|channel|user|owner|uploader/),
    artist: pickStr(/artist|author|channel|uploader|singer|owner/, /thumb|avatar|image|id$|url/),
    art: artH ? artH[1] : "",
    dur: durH ? toSec(durH[1]) : 0,
    yt: ytH ? ytH[1] : "",
    text: String(text),
  };
}

/* ---------- handler ---------- */
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const g = (k) => { const v = (req.query || {})[k]; return String(Array.isArray(v) ? v[0] : v || "").trim(); };
  const op = g("op"), q = g("q"), url = g("url"), text = g("text");
  const out = (code, o) => res.status(code).json(o);
  const okUrl = /^https?:\/\/\S{4,800}$/i.test(url);

  try {
    if (op === "search") {
      if (!q) return out(400, { ok: false, error: "q দিন" });
      const jobs = [["xrina", SRC.xrinaPlay(q)], ["spotify", SRC.xrinaSpotify(q)], ["azbry", SRC.azbryPlay(q)]];
      const rs = await Promise.allSettled(jobs.map(async ([name, u]) => {
        const p = parse(await getJson(u), "audio");
        return p.media ? { ...p, source: name } : null;
      }));
      const seen = new Set(), tracks = [];
      for (const r of rs) {
        const p = r.status === "fulfilled" ? r.value : null; if (!p) continue;
        const title = p.title || q, key = (title + "|" + p.artist).toLowerCase();
        if (seen.has(key)) continue; seen.add(key);
        tracks.push({
          id: "d:" + crypto.createHash("md5").update(key).digest("hex").slice(0, 14),
          title, artist: p.artist || "Unknown", art: p.art, dur: p.dur, plays: 0,
          src: "direct", audio: p.media, yt: p.yt || undefined, badge: p.source,
        });
      }
      return out(200, { ok: true, tracks });
    }

    if (op === "audio") {
      if (!okUrl) return out(400, { ok: false, error: "সঠিক লিংক দিন" });
      const tasks = [SRC.nexrayMp3, SRC.jerryMp3, SRC.xrinaMp3, SRC.azbryPlay].map((f, i) =>
        getJson(f(url)).then((j) => { const p = parse(j, "audio"); return p.media ? { ...p, source: i } : null; }));
      const h = await firstOk(tasks);
      return out(200, { ok: true, audio: h.media, title: h.title, artist: h.artist, art: h.art, dur: h.dur });
    }

    if (op === "video") {
      if (!okUrl) return out(400, { ok: false, error: "সঠিক লিংক দিন" });
      const tasks = [SRC.jerryMp4, SRC.xrinaMp4, SRC.xrinaDl].map((f) =>
        getJson(f(url)).then((j) => { const p = parse(j, "video"); return p.media ? p : null; }));
      const h = await firstOk(tasks);
      return out(200, { ok: true, video: h.media, title: h.title, art: h.art });
    }

    if (op === "link") { // Facebook ইত্যাদি
      if (!okUrl) return out(400, { ok: false, error: "সঠিক লিংক দিন" });
      const p = parse(await getJson(SRC.jawad(url)), "any");
      if (!p.media) return out(502, { ok: false, error: "মিডিয়া পাওয়া যায়নি" });
      return out(200, { ok: true, audio: p.media, all: p.all, title: p.title, artist: p.artist, art: p.art, dur: p.dur });
    }

    if (op === "ai") {
      if (!text) return out(400, { ok: false, error: "text দিন" });
      const p = parse(await getJson(SRC.xrinaGpt(text.slice(0, 600))), "any");
      return out(200, { ok: true, text: p.text });
    }

    return out(400, { ok: false, error: "অজানা op" });
  } catch (e) {
    return out(502, { ok: false, error: String(e && e.message || e) });
  }
};
