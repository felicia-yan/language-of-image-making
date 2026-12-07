/* ============================================================
   madlib component for intro
   ============================================================ */
(function () {
  "use strict";

  const KEY = "loim.madlib";
  const store = (() => {
    try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; }
    catch (e) { return {}; }
  })();

  function save() {
    try { sessionStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {}
  }

  function echo() {
    document.querySelectorAll("[data-echo]").forEach(n => {
      const v = store[n.dataset.echo];
      n.textContent = v ? v : "—";
      n.classList.toggle("chip--pink", Boolean(v));
    });
  }

  /* ============================================================
     sparkline for each ngram
     ============================================================ */

  const CH_W = 360, CH_H = 172, ALTS = 5;
  const PAD_R = 62, PAD_T = 8, PAD_B = 26;
  const TICK = 50;
  const CAPTION = [
    "Here's how frequently your word was used in ~8 million books from " +
      "Google Books.",
    "Words used less than 40 times are omitted."
  ];
  let ngrams = null;

  function lemmas(raw) {
    const w = String(raw || "").toLowerCase().replace(/[^a-z]/g, "");
    if (!w) return [];
    const c = new Set([w]);
    if (w.endsWith("ies")) c.add(w.slice(0, -3) + "y");
    if (w.endsWith("es")) c.add(w.slice(0, -2));
    if (w.endsWith("s")) c.add(w.slice(0, -1));
    if (w.endsWith("ed")) { c.add(w.slice(0, -1)); c.add(w.slice(0, -2)); }
    if (w.endsWith("ing")) { c.add(w.slice(0, -3)); c.add(w.slice(0, -3) + "e"); }

    const dbl = w.match(/^(.*[aeiou])([bdgklmnprt])\2(?:ed|ing)$/);
    if (dbl) c.add(dbl[1] + dbl[2]);
    return Array.from(c).filter(Boolean);
  }

  const shareCache = new Map();

  function shares(noun) {
    if (shareCache.has(noun)) return shareCache.get(noun);
    const rows = ngrams && ngrams.data[noun];
    if (!rows) return null;

    const n = ngrams.decades.length;
    const totals = [];
    for (let i = 0; i < n; i++) {
      let t = 0;
      for (const r of rows) t += r.values[i] || 0;
      totals.push(t);
    }
    const floor = Math.max.apply(null, totals) * 0.02;

    const byVerb = new Map();
    rows.forEach(r => {
      byVerb.set(r.verb, totals.map((t, i) =>
        t >= floor && t > 0 ? (r.values[i] || 0) / t * 100 : null));
    });
    const out = { byVerb: byVerb, decades: ngrams.decades };
    shareCache.set(noun, out);
    return out;
  }

  const pct = v => (v === null || v === undefined ? "\u2014" : v.toFixed(1) + "%");

  function lastAt(share) {
    let last = -1;
    share.forEach((v, i) => { if (v !== null && v > 0) last = i; });
    return last;
  }

  function match(noun, raw) {
    const s = shares(noun);
    if (!s) return null;
    const forms = lemmas(raw);
    for (const f of forms) if (s.byVerb.has(f)) return f;
    return null;
  }

  function rivals(noun, exclude, n) {
    const s = shares(noun);
    if (!s) return [];
    const i = s.decades.length - 1;
    const out = [];
    s.byVerb.forEach((share, verb) => {
      if (verb !== exclude && lastAt(share) >= 0) out.push({ verb: verb, share: share });
    });
    out.sort((a, b) => (b.share[i] || 0) - (a.share[i] || 0));
    return out.slice(0, n);
  }

  function svg(name, attrs) {
    const n = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }

  function mark(input, state) {
    input.classList.toggle("is-known", state === "known");
    input.classList.toggle("is-unknown", state === "unknown");
  }

  const PLOT_W = CH_W - PAD_R;
  const X = (i, n) => (n < 2 ? 0 : (i / (n - 1)) * PLOT_W);
  const Y = (v, max) => CH_H - PAD_B -
    (max > 0 ? v / max : 0) * (CH_H - PAD_B - PAD_T);

  function path(share, max) {
    const n = share.length;
    let d = "", pen = false;
    share.forEach((v, i) => {
      if (v === null) { pen = false; return; }
      d += (pen ? "L" : "M") + X(i, n).toFixed(1) + "," + Y(v, max).toFixed(1);
      pen = true;
    });
    return d;
  }

  function trace(cls, share, max, verb, tagClass) {
    const g = svg("g", { class: "spark__series" });
    g.appendChild(svg("path", { class: cls, d: path(share, max) }));
    g.appendChild(svg("path", { class: "spark__hit", d: path(share, max) }));

    const i = lastAt(share);
    if (i >= 0) {
      const t = svg("text", {
        class: "spark__tag" + (tagClass ? " " + tagClass : ""),
        x: (X(i, share.length) + 5).toFixed(1),
        y: (Y(share[i], max) + 3).toFixed(1)
      });
      t.textContent = verb;
      g.appendChild(t);
    }
    return g;
  }

  function draw(row) {
    const input = row.querySelector(".madlib__answer");
    const noun = row.dataset.noun;
    if (!input || !noun || !ngrams) return;
    const shown = row.dataset.label || noun;

    const host = row.querySelector("[data-spark]");
    if (!host) return;

    const raw = input.value.trim();
    if (!raw) {
      host.innerHTML = "";
      host.classList.remove("is-on");
      row.classList.remove("is-answered");
      mark(input, null);
      return;
    }

    const data = shares(noun);
    const mine = data ? match(noun, raw) : null;
    const myShare = mine ? data.byVerb.get(mine) : null;
    const myLast = myShare ? lastAt(myShare) : -1;
    const known = myLast >= 0;
    const others = row.dataset.others === "off" ? [] : rivals(noun, mine, ALTS);

    if (!known && !others.length) {
      host.innerHTML =
        '<span class="spark__val spark__val--none">not recorded';
      host.classList.add("is-on");
      row.classList.add("is-answered");
      mark(input, "unknown");
      return;
    }

    let max = 0;
    const consider = share => share.forEach(v => { if (v !== null && v > max) max = v; });
    if (known) consider(myShare);
    others.forEach(r => consider(r.share));

    const first = data.decades[0], latest = data.decades[data.decades.length - 1];
    const label = known
      ? "Of the verbs tracked in front of “" + noun + "”, " +
        pct(myShare[myLast]) + " is “" + mine + "” in the " +
        data.decades[myLast] + "s" +
        (others.length ? ", against " + others.map(r =>
          r.verb + " " + pct(r.share[lastAt(r.share)])).join(", ") : "") +
        "; one point per decade from " + first + " to " + latest + "."
      : "The verbs tracked in front of “" + noun + "”, " + first + " to " +
        latest + ": " + others.map(r =>
          r.verb + " " + pct(r.share[lastAt(r.share)])).join(", ") + ".";

    const g = svg("svg", {
      class: "spark__svg", width: CH_W, height: CH_H,
      viewBox: "0 0 " + CH_W + " " + CH_H, role: "img", "aria-label": label
    });
    g.appendChild(svg("rect", {
      class: "spark__base", x: 0, y: CH_H - PAD_B, width: PLOT_W, height: 1
    }));

    const n = data.decades.length;
    data.decades.forEach((dec, i) => {
      if (dec % TICK !== 0) return;
      const x = X(i, n);

      g.appendChild(svg("line", {
        class: "spark__grid",
        x1: x.toFixed(1), x2: x.toFixed(1),
        y1: PAD_T, y2: CH_H - PAD_B
      }));
      g.appendChild(svg("line", {
        class: "spark__tick",
        x1: x.toFixed(1), x2: x.toFixed(1),
        y1: CH_H - PAD_B + 1, y2: CH_H - PAD_B + 9
      }));
      const t = svg("text", {
        class: "spark__year",
        x: x.toFixed(1), y: CH_H - PAD_B + 20,
        "text-anchor": i === 0 ? "start" : (i === n - 1 ? "end" : "middle")
      });
      t.textContent = dec;
      g.appendChild(t);
    });

    others.forEach(r => g.appendChild(
      trace("spark__line spark__line--alt", r.share, max, r.verb)));

    if (known) {
      g.appendChild(trace("spark__line spark__line--me", myShare, max, mine,
                          "spark__tag--me"));
      g.appendChild(svg("circle", {
        class: "spark__dot",
        cx: X(myLast, myShare.length).toFixed(1),
        cy: Y(myShare[myLast], max).toFixed(1),
        r: 2
      }));
    }

    host.innerHTML = "";
    host.appendChild(g);
    spread(g);

    const cap = document.createElement("p");
    cap.className = "spark__cap";
    CAPTION.forEach((line, k) => {
      if (k) cap.appendChild(document.createElement("br"));
      cap.appendChild(document.createTextNode(line));
    });
    host.appendChild(cap);

    if (!known) {
      const val = document.createElement("span");
      val.className = "spark__val spark__val--none";
      val.textContent = "not recorded";
      host.appendChild(val);
    }

    host.classList.add("is-on");
    row.classList.add("is-answered");
    mark(input, known ? "known" : "unknown");
  }

  function spread(svgEl) {
    const GAP = 11;
    const tags = Array.prototype.slice.call(svgEl.querySelectorAll(".spark__tag"))
      .map(n => ({ n: n, y: parseFloat(n.getAttribute("y")) }))
      .sort((a, b) => a.y - b.y);
    if (tags.length < 2) return;
    let cursor = -Infinity;
    tags.forEach(t => {
      t.y = Math.max(t.y, cursor + GAP);
      cursor = t.y;
    });

    const over = tags[tags.length - 1].y - (CH_H - 2);
    if (over > 0) {
      let edge = CH_H - 2;
      for (let i = tags.length - 1; i >= 0; i--) {
        tags[i].y = Math.min(tags[i].y, edge);
        edge = tags[i].y - GAP;
      }
    }
    tags.forEach(t => t.n.setAttribute("y", t.y.toFixed(1)));
  }

  function sparklines() {
    document.querySelectorAll(".madlib__card[data-noun]").forEach(draw);
  }

  /* ============================================================
    gate - require filling in the 2 blanks before continuing
     ============================================================ */

  const SKIP = "skipped";
  const GATED = "is-gated";

  function answeredAlready() {
    const slots = ["photograph", "ai"];
    return slots.every(k => store[k] && String(store[k]).trim() !== "");
  }

  const gating = !(store[SKIP] || answeredAlready());
  if (gating) document.documentElement.classList.add(GATED);

  function deck() {
    const block = document.querySelector("[data-deck]");
    const next = block && block.querySelector("[data-next]");
    const back = block && block.querySelector("[data-back]");
    const cards = block
      ? Array.from(block.querySelectorAll(".madlib__card")) : [];
    if (!block || !next || !back || !cards.length) {
      document.documentElement.classList.remove(GATED);
      return;
    }

    const skip = document.createElement("button");
    skip.type = "button";
    skip.className = "madlib__skip";
    skip.textContent = "or skip to keep reading";
    block.appendChild(skip);

    let i = 0;
    const input = n => cards[n].querySelector(".madlib__answer");
    const filled = n => input(n) && input(n).value.trim() !== "";
    const last = () => i === cards.length - 1;
    const open = () => !document.documentElement.classList.contains(GATED);

    function release(why) {
      if (why === SKIP) { store[SKIP] = true; save(); }
      if (open()) return;
      document.documentElement.classList.remove(GATED);
      window.dispatchEvent(new CustomEvent("loim:ungate"));
      window.dispatchEvent(new Event("resize"));
    }

    function go(n) {
      if (n < 0 || n > cards.length - 1 || n === i) return;

      if (!open() && n > i && !filled(i)) return;
      i = n;
      sync();
      const el = input(i);

      if (el) el.focus({ preventScroll: true });
    }

    function sync() {
      cards.forEach((c, n) => c.classList.toggle("is-on", n === i));
      block.dataset.card = String(i + 1);
      block.style.setProperty("--deck-left", String(cards.length - 1 - i));

      back.disabled = i === 0;
      const opens = last() && !open();
      next.disabled = last() ? !opens || !filled(i) : !filled(i);
      next.classList.toggle("madlib__arrow--go", opens);
      next.setAttribute("aria-label", opens ? "Keep reading" : "Next card");
      skip.hidden = open();
    }

    next.addEventListener("click", () => {
      if (last()) { release("answered"); sync(); return; }
      go(i + 1);
    });
    back.addEventListener("click", () => go(i - 1));
    skip.addEventListener("click", () => { release(SKIP); sync(); });

    cards.forEach(c => {
      const el = c.querySelector(".madlib__answer");
      if (el) el.addEventListener("input", sync);
    });

    if (!gating) i = cards.length - 1;
    sync();
  }

  function boot() {
    const timers = new WeakMap();

    document.querySelectorAll("[data-madlib]").forEach(input => {
      const slot = input.dataset.madlib;
      if (store[slot]) input.value = store[slot];
      input.addEventListener("input", () => {
        store[slot] = input.value.trim();
        save(); echo();

        const row = input.closest(".madlib__card[data-noun]");
        if (!row) return;
        mark(input, null);
        clearTimeout(timers.get(row));
        timers.set(row, setTimeout(() => draw(row), 450));
      });
      input.addEventListener("blur", () => {
        const row = input.closest(".madlib__card[data-noun]");
        if (row) { clearTimeout(timers.get(row)); draw(row); }
      });
    });
    echo();
    deck();

    if (window.Vis) {
      Vis.data("ngrams.json").then(d => { ngrams = d; sparklines(); })
         .catch(() => {});
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else { boot(); }
})();
