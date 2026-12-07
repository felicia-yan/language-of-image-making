/* ============================================================
   ngram-speakers - what most frequently fills blank (verbs)
   ============================================================ */

Scenes.register("ngram-speakers", function (figure) {
  const M = { top: 34, right: 70, bottom: 46, left: 92 };
  const RANK_W = 44;
  const ROW = 42, BLOCK = 28, PADX = 10;
  const PER_M = 1e6;

  const INKS = [
    { fill: "--hl-pink",   text: "--catink-arts" },
    { fill: "--hl-yellow", text: "--catink-body" },
    { fill: "--hl-teal",   text: "--catink-stage" },
    { fill: "--hl-blue",   text: "--catink-science" },
    { fill: "--hl-green",  text: "--catink-trade" },
    { fill: "--hl-purple", text: "--catink-tech" }
  ];
  const token = n => getComputedStyle(document.documentElement)
    .getPropertyValue(n).trim();

  let host, meta, topN, DEC;
  let flowEl, flowSvg, cardsEl;

  let picked = new Set();

  const win = { a: 0, b: 0 };
  let plotLeft = 0, plotWide = 1, pitchNow = 1;

  const SKIP = new Set(["an artwork"]);
  const NOUNS = () => meta.nouns.filter(n => !SKIP.has(n));

  let merged = null, mergedKey = "";
  function verbs() {
    const key = [...picked].sort().join("|");
    if (key === mergedKey && merged) return merged;
    const sum = new Map();
    picked.forEach(n => (meta.data[n] || []).forEach(d => {
      let row = sum.get(d.verb);
      if (!row) { row = { verb: d.verb, values: DEC.map(() => 0) }; sum.set(d.verb, row); }
      d.values.forEach((v, c) => { row.values[c] += v || 0; });
    }));
    mergedKey = key;
    merged = [...sum.values()];
    return merged;
  }

  function rankAt(c) {
    return verbs().slice()
      .filter(d => d.values[c] > 0)
      .sort((p, q) => d3.descending(p.values[c], q.values[c]))
      .slice(0, topN);
  }
  const freq = (d, c) => d.values[c] * PER_M;

  /* ---------- the chart ---------- */
  function drawFlow() {
    const W = Math.max(320, flowEl.clientWidth);
    const H = M.top + topN * ROW + M.bottom;
    const svg = d3.select(flowSvg);
    svg.selectAll("*").remove();
    svg.attr("viewBox", [0, 0, W, H]).attr("height", H);

    const plotW = W - M.left - M.right;
    const span = win.b - win.a + 1;
    const pitch = plotW / span;
    const cx = c => M.left + (c - win.a + 0.5) * pitch;
    plotLeft = M.left; plotWide = plotW; pitchNow = pitch;

    const fs = Math.max(11, Math.min(16, pitch * 0.16));

    const cols = DEC.map((y, c) => ({ y, c, list: rankAt(c) }));

    const reign = new Map();
    cols.forEach((k, i) => {
      const top = k.list[0];
      if (!top) return;
      const r = reign.get(top.verb) || { n: 0, first: i };
      r.n += 1; reign.set(top.verb, r);
    });
    const ink = new Map();
    [...reign].sort((p, q) => q[1].n - p[1].n || p[1].first - q[1].first)
      .forEach(([verb], j) => {
        const slot = INKS[j % INKS.length];
        ink.set(verb, { fill: token(slot.fill), text: token(slot.text) });
      });

    const uid = "flow" + Math.random().toString(36).slice(2, 8);
    const defs = svg.append("defs");
    const grad = defs.append("linearGradient")
      .attr("id", uid + "-g").attr("gradientUnits", "userSpaceOnUse")
      .attr("x1", 0).attr("x2", W);

    [[RANK_W / W, 0], [M.left / W, 1], [(W - M.right) / W, 1], [1, 0]].forEach(([o, v]) =>
      grad.append("stop").attr("offset", o).attr("stop-color", "#fff")
        .attr("stop-opacity", v));
    defs.append("mask").attr("id", uid + "-m")
      .append("rect").attr("x", 0).attr("y", 0).attr("width", W).attr("height", H)
      .attr("fill", "url(#" + uid + "-g)");

    const stage = svg.append("g").attr("mask", "url(#" + uid + "-m)");
    const grid = stage.append("g").attr("class", "flow__grid");
    const ribbons = stage.append("g").attr("class", "flow__ribbons");
    const blocks = stage.append("g").attr("class", "flow__blocks");

    const cells = [];
    const open = new Map();
    cols.forEach(k => {
      const seen = new Set();
      k.list.forEach((d, r) => {
        const key = d.verb + "@" + r;
        seen.add(key);
        const run = open.get(key);
        if (run && run.c1 === k.c - 1) { run.c1 = k.c; run.cols.push({ c: k.c, d }); }
        else {
          const cell = { verb: d.verb, r, c0: k.c, c1: k.c, cols: [{ c: k.c, d }] };
          cells.push(cell); open.set(key, cell);
        }
      });
      open.forEach((_, key) => { if (!seen.has(key)) open.delete(key); });
    });

    const DEEP = 3;
    const fade = r => (r < DEEP ? 1 : r === DEEP ? 0.38 : 0.2);

    const at = new Map();
    cells.forEach(cell => {
      const g = blocks.append("g")
        .attr("class", "flow__word" + (cell.r === 0 ? " is-lead" : ""))
        .style("opacity", fade(cell.r));
      const y = M.top + cell.r * ROW;
      const t = g.append("text").attr("class", "flow__name")
        .style("font-size", fs + "px")
        .attr("y", y + BLOCK / 2 + fs * 0.36)
        .text(cell.verb);
      const len = t.node().getComputedTextLength();
      const w = Math.min(len + PADX * 2, pitch - 8);

      const fit = (w - 6) / len;
      if (fit < 1) t.style("opacity", Math.max(0.12, fit * fit));
      const x0 = cx(cell.c0) - w / 2, x1 = cx(cell.c1) + w / 2;
      const paint = cell.r === 0 ? ink.get(cell.verb) : null;
      g.insert("rect", "text").attr("class", "flow__ground")
        .attr("x", x0).attr("y", y).attr("width", x1 - x0).attr("height", BLOCK)
        .style("fill", paint ? paint.fill : null);

      const seen0 = Math.max(x0, M.left), seen1 = Math.min(x1, W - M.right);
      let tx = (x0 + x1) / 2;
      if (seen1 - seen0 > w) tx = Math.max(seen0 + w / 2, Math.min(seen1 - w / 2, tx));
      t.attr("x", tx).attr("text-anchor", "middle")
        .style("fill", paint ? paint.text : null);

      const spot = { x0, x1, y: y + BLOCK / 2, cell };
      for (let c = cell.c0; c <= cell.c1; c++) at.set(cell.verb + "@" + c, spot);
    });

    const area = d3.area()
      .x(p => p.x).y0(p => p.y - p.h / 2).y1(p => p.y + p.h / 2)
      .curve(d3.curveBumpX);

    const edges = spots => {
      const pts = [];
      spots.forEach(s => {
        pts.push({ x: s.x0, y: s.y, h: BLOCK });
        pts.push({ x: s.x1, y: s.y, h: BLOCK });
      });
      return pts;
    };

    const greyOp = spots =>
      Math.max(0.055, 0.17 * fade(d3.max(spots, p => p.cell.r)));

    function ribbonFor(verb, paint, quiet, loud) {
      const runs = [];
      let run = null, prev = null;
      DEC.forEach((y, c) => {
        const spot = at.get(verb + "@" + c);
        if (!spot) { run = null; prev = null; return; }
        if (!run) { run = { c0: c, c1: c, spots: [] }; runs.push(run); }
        run.c1 = c;
        if (spot.cell !== prev) { run.spots.push(spot); prev = spot.cell; }
      });
      runs.forEach(r => {
        if (!paint && r.spots.length < 2) return;
        if (!paint) {
          quiet.append("path")
            .attr("class", "flow__ribbon flow__ribbon--quiet")
            .attr("d", area(edges(r.spots)))
            .style("opacity", greyOp(r.spots));
          return;
        }

        let part = null;
        const parts = [];
        r.spots.forEach(spot => {
          const lit = spot.cell.r < DEEP;
          if (!part || part.lit !== lit) {
            part = { lit, spots: [] };
            parts.push(part);
          }
          part.spots.push(spot);
        });
        parts.forEach((p, i) => {
          if (p.lit) {
            loud.append("path")
              .attr("class", "flow__ribbon")
              .attr("d", area(edges(p.spots)))
              .attr("fill", paint.fill);
            return;
          }

          const pts = edges(p.spots);
          const before = parts[i - 1], after = parts[i + 1];
          if (before) {
            const s = before.spots[before.spots.length - 1];
            pts.unshift({ x: s.x1, y: s.y, h: BLOCK });
          }
          if (after) {
            const s = after.spots[0];
            pts.push({ x: s.x0, y: s.y, h: BLOCK });
          }
          quiet.append("path")
            .attr("class", "flow__ribbon flow__ribbon--quiet")
            .attr("d", area(pts))
            .style("opacity", greyOp(p.spots));
        });
      });
    }

    const quiet = ribbons.append("g");
    const loud = ribbons.append("g");
    const onBoard = new Set(cells.map(cell => cell.verb));
    onBoard.forEach(verb => {
      if (!ink.has(verb)) ribbonFor(verb, null, quiet, loud);
    });
    ink.forEach((paint, verb) => {
      if (onBoard.has(verb)) ribbonFor(verb, paint, quiet, loud);
    });

    const ranks = svg.append("g").attr("class", "flow__ranks");
    ranks.append("text").attr("class", "flow__gutterlabel")
      .attr("x", RANK_W / 2).attr("y", M.top - 12)
      .attr("text-anchor", "middle").text("Rank");
    d3.range(topN).forEach(r => {
      const g = ranks.append("g")
        .style("opacity", fade(r));
      g.append("rect").attr("class", "flow__rankchip")
        .attr("x", RANK_W / 2 - 11).attr("y", M.top + r * ROW + (BLOCK - 22) / 2)
        .attr("width", 22).attr("height", 22);
      g.append("text").attr("class", "flow__ranknum")
        .attr("x", RANK_W / 2).attr("y", M.top + r * ROW + BLOCK / 2 + 4)
        .attr("text-anchor", "middle").text(r + 1);
    });

    const base = M.top + topN * ROW + 14;

    svg.append("line").attr("class", "flow__axis")
      .attr("x1", 0).attr("x2", W)
      .attr("y1", base).attr("y2", base);
    svg.append("text").attr("class", "flow__gutterlabel")
      .attr("x", RANK_W / 2).attr("y", base + 22)
      .attr("text-anchor", "middle").text("Year");

    const every = pitch >= 62 ? 1 : pitch >= 34 ? 2 : 5;
    const years = svg.append("g").attr("mask", "url(#" + uid + "-m)");
    const shown = cols.filter(k => (k.y / 10) % every === 0);
    shown.forEach(k => {
      grid.append("line").attr("class", "flow__gridline")
        .attr("x1", cx(k.c)).attr("x2", cx(k.c))
        .attr("y1", M.top - 6).attr("y2", base);
    });
    shown.forEach(k => {
      years.append("text").attr("class", "flow__year")
        .attr("x", cx(k.c)).attr("y", base + 22)
        .attr("text-anchor", "middle").text(k.y);
    });
  }

  /* ---------- the zoom: two fingers, no furniture ---------- */
  const SPAN_MIN = 2;

  function clampWin() {
    const n = DEC.length;
    let span = Math.max(SPAN_MIN, Math.min(n, win.b - win.a + 1));
    let a = Math.max(0, Math.min(n - span, win.a));
    win.a = a; win.b = a + span - 1;
  }

  const indexAt = px => win.a - 0.5 + (px - plotLeft) / pitchNow;

  function zoomBy(k, px) {
    const span = win.b - win.a + 1;
    const n = DEC.length;
    const next = Math.max(SPAN_MIN, Math.min(n, span * k));
    const c = indexAt(px);
    const u = Math.max(0, Math.min(1, (px - plotLeft) / plotWide));
    win.a = c + 0.5 - u * next;
    win.b = win.a + next - 1;
    clampWin(); drawFlow();
  }

  function panBy(dx) {
    const by = dx / pitchNow;
    win.a += by; win.b += by;
    clampWin(); drawFlow();
  }

  const localX = e => e.clientX - flowSvg.getBoundingClientRect().left;

  function bindZoom() {
    flowEl.addEventListener("wheel", e => {
      if (e.ctrlKey) {
        e.preventDefault();
        zoomBy(Math.exp(e.deltaY * 0.01), localX(e));
      } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        panBy(-e.deltaX);
      }
    }, { passive: false });

    let pinch = null, drag = null;
    flowEl.addEventListener("touchstart", e => {
      if (e.touches.length === 2) {
        const [p, q] = e.touches;
        pinch = { d: Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY),
                  x: (p.clientX + q.clientX) / 2 };
        drag = null;
      } else if (e.touches.length === 1) {
        drag = e.touches[0].clientX;
      }
    }, { passive: true });
    flowEl.addEventListener("touchmove", e => {
      if (pinch && e.touches.length === 2) {
        e.preventDefault();
        const [p, q] = e.touches;
        const d = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY);
        if (d > 0 && pinch.d > 0) {
          zoomBy(pinch.d / d, pinch.x - flowSvg.getBoundingClientRect().left);
        }
        pinch.d = d;
        pinch.x = (p.clientX + q.clientX) / 2;
      } else if (drag !== null && e.touches.length === 1) {
        const x = e.touches[0].clientX;
        if (Math.abs(x - drag) > 2) { e.preventDefault(); panBy(x - drag); drag = x; }
      }
    }, { passive: false });
    const letGo = () => { pinch = null; drag = null; };
    flowEl.addEventListener("touchend", letGo);
    flowEl.addEventListener("touchcancel", letGo);

    let from = null;
    flowEl.addEventListener("pointerdown", e => {
      if (e.pointerType === "touch") return;
      from = e.clientX;
      flowEl.setPointerCapture(e.pointerId);
      flowEl.classList.add("is-dragging");
    });
    flowEl.addEventListener("pointermove", e => {
      if (from === null) return;
      panBy(e.clientX - from);
      from = e.clientX;
    });
    const drop = e => {
      if (from === null) return;
      from = null;
      flowEl.classList.remove("is-dragging");
      if (flowEl.hasPointerCapture(e.pointerId)) flowEl.releasePointerCapture(e.pointerId);
    };
    flowEl.addEventListener("pointerup", drop);
    flowEl.addEventListener("pointercancel", drop);

    flowEl.addEventListener("keydown", e => {
      const mid = plotLeft + plotWide / 2;
      if (e.key === "ArrowRight") { panBy(-pitchNow); }
      else if (e.key === "ArrowLeft") { panBy(pitchNow); }
      else if (e.key === "+" || e.key === "=") { zoomBy(1 / 1.3, mid); }
      else if (e.key === "-" || e.key === "_") { zoomBy(1.3, mid); }
      else return;
      e.preventDefault();
    });
  }

  function render() { clampWin(); drawCards(); drawFlow(); }

  /* ---------- a scrollytelling step ---------- */
  let ready = false, queued = null;

  function applyStep(data) {
    if (!ready) { queued = data; return; }

    const want = data.nouns ? String(data.nouns).split(",").map(v => v.trim())
               : data.noun ? [String(data.noun).trim()]
               : null;
    if (want && setPicked(want)) drawCards();
    const at = y => {
      const i = DEC.indexOf(+y);
      return i < 0 ? null : i;
    };
    const a = at(data.yearA), b = at(data.yearB);
    if (a !== null) win.a = a;
    if (b !== null) win.b = b;
    render();
  }

  const CARD = {
    "a drawing":    { img: "assets/noun-drawing.webp",   alt: "A red pencil line looping across grey paper" },
    "a sketch":     { img: "assets/noun-sketch.webp",    alt: "A pencil drawing a cursive stroke" },
    "a painting":   { img: "assets/noun-painting.webp",  alt: "A blue brushstroke and the brush that made it" },
    "a portrait":   { img: "assets/noun-portrait.webp",  alt: "A pencil sketch of a face" },
    "a photograph": { img: "assets/noun-photograph.png", alt: "A dark print with a cream border" },
    "a photo":      { img: "assets/noun-photograph.png", alt: "A dark print with a cream border" },
    "a picture":    { img: "assets/noun-picture.png",    alt: "An orange painted square in a frame" },
    "an image":     { img: "assets/noun-image.webp",     alt: "A pixelated picture icon of a sun over hills" }
  };
  const CARD_DEFAULT = CARD["a picture"];

  /* ---------- the strip of objects ---------- */

  const ALL = "*";
  const isAll = () => picked.size === NOUNS().length;

  function drawCards() {
    if (!cardsEl) return;
    const all = isAll();
    const one = NOUNS().map(n => {
      const c = CARD[n] || CARD_DEFAULT;
      const on = !all && picked.has(n);
      return '<button type="button" class="objcard' + (on ? " is-on" : "") + '" ' +
        'data-card="' + n + '" aria-pressed="' + on + '">' +
        '<span class="objcard__pic"><img src="' + c.img + '" alt="' + c.alt + '"></span>' +
        '<span class="objcard__name">' + n + '</span>' +
      '</button>';
    });

    one.push('<span class="objstrip__or" aria-hidden="true">or</span>');
    const stack = ["a picture", "a painting", "a photograph"].map((n, i) =>
      '<img src="' + (CARD[n] || CARD_DEFAULT).img + '" alt="" ' +
      'class="objcard__layer objcard__layer--' + i + '">').join("");
    one.push('<button type="button" class="objcard objcard--all' +
      (all ? " is-on" : "") + '" data-card="' + ALL + '" aria-pressed="' + all + '">' +
      '<span class="objcard__pic objcard__pic--stack" aria-hidden="true">' + stack + '</span>' +
      '<span class="objcard__name">all of them</span>' +
    '</button>');
    cardsEl.innerHTML = one.join("");
  }

  function choose(n) {
    picked = new Set(n === ALL ? NOUNS() : [n]);
    merged = null; mergedKey = "";
    drawCards(); drawFlow();
  }

  function setPicked(list) {
    const ok = list.filter(n => meta.data[n] && !SKIP.has(n));
    if (!ok.length) return false;
    picked = new Set(ok);
    merged = null; mergedKey = "";
    return true;
  }

  function scaffold(el) {
    el.innerHTML =
      '<div class="objstrip" data-cards role="group" ' +
        'aria-label="The object to ask about, or all of them added together"></div>' +
      '<div class="flow" data-flow tabindex="0" role="group" ' +
        'aria-label="Top verbs by decade. Pinch to zoom and drag to move.">' +
        '<svg class="flow__svg" data-flow-svg aria-hidden="true"></svg>' +
      '</div>' +
      '<p class="flow__hint">Pinch to zoom and drag to move.</p>';

    flowEl = el.querySelector("[data-flow]");
    flowSvg = el.querySelector("[data-flow-svg]");
    cardsEl = el.querySelector("[data-cards]");
    cardsEl.addEventListener("click", e => {
      const btn = e.target.closest("[data-card]");
      if (btn) choose(btn.dataset.card);
    });
  }

  return {
    init({ el }) {
      host = el;
      scaffold(el);
      topN = +(figure.dataset.top || 5);

      Vis.data("ngrams.json").then(d => {
        meta = d;
        DEC = d.decades;
        setPicked((figure.dataset.nouns || figure.dataset.noun || d.nouns[0])
          .split(",").map(v => v.trim()));
        const at = (y, dflt) => {
          const i = DEC.indexOf(+y);
          return i < 0 ? dflt : i;
        };
        win.a = at(figure.dataset.yearA, 0);
        win.b = at(figure.dataset.yearB, DEC.length - 1);
        bindZoom();

        if (figure.dataset.controls === "off") {
          const strip = el.querySelector(".objstrip");
          if (strip) strip.hidden = true;
        }
        render();
        ready = true;
        if (queued) { const q = queued; queued = null; applyStep(q); }
      });
    },
    onStep(i, { data }) { applyStep(data || {}); },
    onResize() { if (meta) render(); }
  };
});
