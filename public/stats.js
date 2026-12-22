"use strict";
/* Visitor stats + name popup. Uses $, esc, audio and curTrack from index.html. */
(function () {
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  let vid = get("sur_vid");
  if (!vid) { vid = (Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 24); set("sur_vid", vid); }
  const send = (op, extra) => fetch("/api/stats", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op, vid, ...extra }) }).then((r) => r.ok).catch(() => false);

  let data = null;
  async function refresh() {
    try {
      const j = await (await fetch("/api/stats")).json();
      if (!j.ok) return;
      data = j;
      for (const k of ["visitors", "opens", "listeners"]) $("st_" + k).textContent = j[k].toLocaleString("en-US");
      if ($("people").style.display === "flex") paint();
    } catch {}
  }
  function paint() {
    $("pplList").innerHTML = !data ? '<div class="empty">Stats are not available right now.</div>'
      : `<div class="s" style="padding:0 16px 8px">${data.plays.toLocaleString("en-US")} songs played in total</div>` +
        (data.names.length ? data.names.map((n, i) => `<div class="ppl"><b>${i + 1}</b><span class="t">${esc(n)}</span></div>`).join("") : '<div class="empty">No names yet.</div>');
  }
  $("stats").addEventListener("click", () => { $("people").style.display = "flex"; paint(); refresh(); });
  $("people").addEventListener("click", (e) => { if (e.target === $("people") || e.target.id === "pplClose") $("people").style.display = "none"; });

  // count each song once when it really starts
  let last = "";
  audio.addEventListener("playing", () => {
    const t = curTrack(); if (!t || t.id === last) return;
    last = t.id; send("listen").then(refresh);
  });

  send("visit").then(refresh);
  setInterval(() => { if (!document.hidden) refresh(); }, 30000);

  // ask the name once, after the loading screen
  if (get("sur_name") === null) setTimeout(() => { $("ask").style.display = "flex"; }, 15800);
  $("askForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("askName").value.trim(); if (!name) return;
    $("ask").style.display = "none";
    if (await send("name", { name })) set("sur_name", name);
    refresh();
  });
  $("askSkip").addEventListener("click", () => { set("sur_name", ""); $("ask").style.display = "none"; });
})();
