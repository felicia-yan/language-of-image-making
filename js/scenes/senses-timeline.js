/* ============================================================
   senses-timeline — for pt 2
   ============================================================ */

Scenes.register("senses-timeline", function (figure) {
  const T0 = 1100, T1 = 2025;
  const M = { top: 118, bottom: 34, left: 104 };
  const GAP = 20;
  const PAD_L = 58, PAD_R = 22;
  const SPAN = 3.4;
  const AHEAD = 0.70;
  const MIN_H = 420;

  let host, chartEl, svgEl, panEl, machinesEl, cursorEl, cursorText, tip;
  let markNodes = [], ptr = 0;

  let eventNodes = [], machineNodes = [];

  let lastDx = null, lastCx = null, lastYear = null;
  let all, techs = [], marks = [];
  let W = 900, H = 640, lineW = 3000, ppy = 2.6, SQ = 8;
  let imgBox = 78;

  let lanes = [], laneOf = new Map(), laneH = 26;
  let machineBox = null;

  let anchors = null, anchorKey = "";

  let now = T0;

  const X = y => PAD_L + (Math.max(T0, Math.min(T1, y)) - T0) * ppy;

  function parseTechs(spec) {
    return (spec || "").split(";").map(s => s.trim()).filter(Boolean)
      .map(s => {
        const [key, year, label, img, list, verb] =
          s.split("|").map(v => (v || "").trim());
        return {
          key, year: +year, label, img, verb: verb || "invented",
          words: (list || "").split(",").map(v => v.trim()).filter(Boolean)
        };
      })
      .filter(t => t.key && isFinite(t.year) && t.words.length)
      .sort((a, b) => a.year - b.year);
  }

  function collect() {
    const out = [];
    techs.forEach(t => {
      t.words.forEach(n => {
        const w = all[n];
        if (!w) return;
        w.senses.forEach(sn => out.push({
          id: t.key + ":" + sn.id, year: sn.year, gloss: sn.gloss,
          domain: sn.domain, word: w.word, tech: t,
          arts: sn.domain === "arts",
          after: sn.year >= t.year
        }));
      });
    });
    return out.sort((a, b) => a.year - b.year);
  }

  function measure() {
    W = Math.max(360, chartEl.clientWidth);

    const gap = Math.max(0, Math.round(chartEl.getBoundingClientRect().top -
      figure.getBoundingClientRect().top));
    H = Math.max(MIN_H, Math.round((window.innerHeight || 800) - gap - 14));
    const narrow = W < 680;
    M.left = narrow ? 102 : 122;

    imgBox = narrow ? 78 : 124;

    M.top = imgBox + (narrow ? 74 : 82);

    ppy = (W * SPAN) / (T1 - T0);
    lineW = PAD_L + PAD_R + (T1 - T0) * ppy;
    rows();
  }

  /* ---------- the lanes ---------- */
  function rows() {
    lanes = [];
    techs.forEach((t, gi) => t.words.forEach(n => {
      if (all && all[n]) lanes.push({ word: n, tech: t, gi: gi });
    }));
    if (!lanes.length) return;
    const groups = new Set(lanes.map(l => l.gi)).size;
    const room = H - M.top - M.bottom - GAP * Math.max(0, groups - 1);
    laneH = Math.max(14, room / lanes.length);
    SQ = Math.max(6, Math.min(10, Math.floor(laneH / 2.6)));
    let y = M.top, last = -1;
    lanes.forEach(l => {
      if (last !== -1 && l.gi !== last) y += GAP;
      last = l.gi;
      l.y0 = y; l.y1 = y + laneH; l.mid = y + laneH / 2;
      y = l.y1;
    });
    laneOf = new Map(lanes.map(l => [l.word, l]));
  }

  function pack() {
    const step = SQ + 2;
    const deep = Math.max(1, Math.floor((laneH - 3) / step));
    const seen = new Map();
    marks.forEach(d => {
      const lane = laneOf.get(d.word);
      if (!lane) { d._x = -99; d._y = -99; return; }
      const slot = Math.round(X(d.year) / (SQ + 1));
      const key = d.word + "|" + slot;
      const n = seen.get(key) || 0;
      seen.set(key, n + 1);
      d._x = X(d.year) - SQ / 2;
      d._y = lane.y1 - 2 - SQ - (n % deep) * step;
    });
  }

  function offset() {
    const view = Math.max(120, W - M.left);
    return Math.max(0, Math.min(lineW - view, X(now) - view * AHEAD));
  }

  function ticks() {
    const out = [];
    for (let y = 1200; y <= 2000; y += 100) out.push(y);
    return out;
  }

  function render() {
    if (!all || !techs.length) return;
    measure();
    if (!lanes.length) return;
    marks = collect();
    pack();

    anchorKey = "";

    const svg = d3.select(svgEl);
    svg.selectAll("*").remove();
    svg.attr("viewBox", [0, 0, W, H]).attr("width", W).attr("height", H);

    const cid = "tml-plot-" + Math.random().toString(36).slice(2, 8);
    svg.append("clipPath").attr("id", cid).append("rect")
      .attr("x", M.left).attr("y", 0)
      .attr("width", Math.max(1, W - M.left)).attr("height", H);

    const beds = svg.append("g").attr("class", "tml__lanes");
    lanes.forEach((l, i) => {
      beds.append("rect").attr("class", "tml__lane" + (i % 2 ? " is-odd" : ""))
        .attr("x", M.left).attr("y", l.y0)
        .attr("width", Math.max(0, W - M.left)).attr("height", laneH);
      beds.append("text").attr("class", "tml__laneword")
        .attr("x", M.left - 12).attr("y", l.mid + 4)
        .attr("text-anchor", "end").text(l.word);
    });

    const midY = (M.top + H - M.bottom) / 2;
    beds.append("text").attr("class", "tml__axisname")
      .attr("transform", "translate(16," + midY + ") rotate(-90)")
      .attr("text-anchor", "middle").text("Words");

    const port = svg.append("g").attr("clip-path", "url(#" + cid + ")");
    const pan = port.append("g").attr("class", "tml__pan");
    panEl = pan.node();

    const grid = pan.append("g").attr("class", "tml__grid");
    grid.selectAll("line").data(ticks()).join("line")
      .attr("x1", d => X(d)).attr("x2", d => X(d))
      .attr("y1", M.top - 10).attr("y2", H - M.bottom);
    grid.selectAll("text").data(ticks()).join("text")
      .attr("class", "axis-year")
      .attr("x", d => X(d)).attr("y", H - M.bottom + 20)
      .attr("text-anchor", "middle").text(d => d);
    grid.append("text").attr("class", "axis-year")
      .attr("x", X(T0)).attr("y", H - M.bottom + 20)
      .attr("text-anchor", "middle").text(T0);

    if (W >= 680) {
      grid.append("text").attr("class", "axis-year")
        .attr("x", X(T1)).attr("y", H - M.bottom + 20)
        .attr("text-anchor", "end").text("today");
    }

    const ev = pan.append("g").attr("class", "tml__events");
    techs.forEach((t, gi) => {
      const own = lanes.filter(l => l.gi === gi);
      if (!own.length) return;
      const tx = X(t.year);
      const y0 = own[0].y0, y1 = own[own.length - 1].y1;
      const g = ev.append("g")
        .attr("class", "tml__event" + (t.year > now ? " is-waiting" : ""))
        .attr("data-tech", t.key);

      g.append("rect").attr("class", "tml__since")
        .attr("x", tx).attr("y", y0)
        .attr("width", Math.max(0, X(T1) - tx))
        .attr("height", Math.max(0, y1 - y0));

      g.append("rect").attr("class", "tml__eventband")
        .attr("x", tx - 3).attr("y", M.top - 8)
        .attr("width", 6).attr("height", Math.max(0, y1 - M.top + 8));

      g.append("text").attr("class", "tml__eventyear")
        .attr("x", tx).attr("y", M.top - 34)
        .attr("text-anchor", "middle")
        .text(t.year);
      g.append("text").attr("class", "tml__eventlabel")
        .attr("x", tx).attr("y", M.top - 16)
        .attr("text-anchor", "middle")
        .text(t.label + " " + t.verb);
    });

    const markSel = pan.append("g").attr("class", "tml__marks")
      .selectAll("rect").data(marks, d => d.id).join("rect")
      .attr("class", d => "tml__sense" + (d.arts ? " is-arts" : ""))
      .attr("width", SQ).attr("height", SQ)
      .attr("x", d => d._x).attr("y", d => d._y)
      .attr("fill", d => d.arts ? Vis.color("arts") : "var(--cat-null)")
      .classed("is-waiting", true)
      .on("pointerenter", function (e, d) {
        const r = this.getBoundingClientRect();
        const box = host.getBoundingClientRect();
        tip.show(
          '<div class="tip__title">' + d.word + ', ' + Vis.fmtYear(d.year) +
            '</div><div>' + d.gloss + '</div>' +
          '<span class="tip__tag" style="background:' + Vis.color(d.domain) +
            '">' + (Vis.DOMAIN_LABEL[d.domain] || d.domain) + '</span>',
          r.left - box.left + r.width / 2, r.top - box.top + r.height);
      })
      .on("pointerleave", () => tip.hide());
    markNodes = markSel.nodes();
    ptr = 0;

    const cur = pan.append("g").attr("class", "tml__cursor");
    cursorEl = cur.node();
    cur.append("line")
      .attr("x1", 0).attr("x2", 0)
      .attr("y1", 22).attr("y2", H - M.bottom);
    cursorText = cur.append("text").attr("class", "tml__cursoryear")
      .attr("x", 0).attr("y", 16).attr("text-anchor", "middle").node();

    if (machinesEl) {
      machinesEl.innerHTML = techs.map(t =>
        '<div class="tml__machine" data-tech="' + t.key + '" style="left:' +
          (X(t.year) - M.left) + 'px;top:' + Math.max(0, M.top - imgBox - 50) +
          'px;width:' + imgBox + 'px;height:' + imgBox + 'px">' +
          (t.img ? '<img src="' + t.img + '" alt="' + t.label + '">' : "") +
        '</div>').join("");
      machinesEl.style.width = lineW + "px";
      if (machineBox) machineBox.style.left = M.left + "px";
    }

    eventNodes = techs.map(t => ({
      el: svgEl.querySelector('.tml__event[data-tech="' + t.key + '"]'),
      year: t.year
    })).filter(o => o.el);
    machineNodes = machinesEl
      ? techs.map(t => ({
          el: machinesEl.querySelector('.tml__machine[data-tech="' + t.key + '"]'),
          year: t.year
        })).filter(o => o.el)
      : [];
    lastDx = lastCx = lastYear = null;
    update();

    const arts = marks.filter(d => d.arts).length;
    const after = marks.filter(d => d.arts && d.after).length;
    svg.attr("role", "img").attr("aria-label",
      "One timeline from Old English to today, travelled along as the " +
      "page is scrolled, with a row per word down the side: " +
      lanes.map(l => l.word).join(", ") + ". " +
      techs.map(t => t.label.toLowerCase() + " in " + t.year).join(", ") +
      ". Of " + marks.length + " recorded meanings, " + arts + " are " +
      "visual-media ones and are inked; " + after + " of those come after " +
      "the machine that goes with their word.");
  }

  function update() {
    if (!svgEl) return;
    const dx = Math.round(M.left - offset());
    if (dx !== lastDx) {
      lastDx = dx;
      if (panEl) panEl.setAttribute("transform", "translate(" + dx + ",0)");

      if (machinesEl)
        machinesEl.style.transform = "translate3d(" + dx + "px,0,0)";
    }
    const cx = Math.round(X(now));
    if (cx !== lastCx && cursorEl) {
      lastCx = cx;
      cursorEl.setAttribute("transform", "translate(" + cx + ",0)");
    }
    const yr = Math.round(now);
    if (yr !== lastYear) {
      lastYear = yr;
      if (cursorText) cursorText.textContent = yr;
    }

    let i = ptr;
    while (i < markNodes.length && marks[i].year <= now) {
      markNodes[i].classList.remove("is-waiting"); i++;
    }
    while (i > 0 && marks[i - 1].year > now) {
      i--; markNodes[i].classList.add("is-waiting");
    }
    ptr = i;

    eventNodes.forEach(o =>
      o.el.classList.toggle("is-waiting", o.year > now));
    machineNodes.forEach(o =>
      o.el.classList.toggle("is-waiting", o.year > now));
  }

  /* ---------- the journey ---------- */
  function journey() {
    const sec = figure.closest(".scrolly");
    if (!sec) return null;
    const r = sec.getBoundingClientRect();
    const span = Math.max(1, r.height - (window.innerHeight || 800));
    return Math.min(1, Math.max(0, -r.top / span));
  }

  function anchorPoints() {
    const sec = figure.closest(".scrolly");
    if (!sec) return null;
    const steps = sec.querySelectorAll(".scrolly__steps .step");
    if (steps.length < techs.length) return null;
    const vh = window.innerHeight || 800;
    const span = Math.max(1, sec.offsetHeight - vh);
    const base = sec.getBoundingClientRect().top + window.scrollY;
    const pts = [{ p: 0, y: T0 }];
    techs.forEach((t, i) => {
      const el = steps[i];
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY - base;
      const p = (top - vh * 0.42) / span;
      pts.push({ p: Math.min(0.92, Math.max(0.05, p)), y: t.year });
    });
    pts.push({ p: 1, y: T1 });

    for (let i = 1; i < pts.length; i++) {
      if (pts[i].p <= pts[i - 1].p) pts[i].p = Math.min(1, pts[i - 1].p + 0.02);
    }
    return pts.length > 2 ? pts : null;
  }

  function ensureAnchors() {
    const sec = figure.closest(".scrolly");
    if (!sec) return;
    const key = sec.offsetHeight + "|" + (window.innerHeight || 0);
    if (key === anchorKey) return;
    anchorKey = key;
    anchors = anchorPoints();
  }

  function yearAt(p) {
    p = Math.min(1, Math.max(0, p));
    const pts = anchors;
    if (!pts) return T0 + p * (T1 - T0);
    for (let i = 1; i < pts.length; i++) {
      if (p <= pts[i].p) {
        const a = pts[i - 1], b = pts[i];
        const t = (p - a.p) / Math.max(1e-6, b.p - a.p);
        return a.y + t * (b.y - a.y);
      }
    }
    return T1;
  }

  function tick() {
    if (!all) return;
    const p = journey();
    if (p === null) return;
    ensureAnchors();
    const y = yearAt(p);
    if (y === now) return;
    now = y;
    update();
  }
  const onScroll = () => tick();

  let running = false;
  function frame() {
    if (!running) return;
    tick();
    requestAnimationFrame(frame);
  }
  function watch() {
    const sec = figure.closest(".scrolly");
    if (!sec || typeof IntersectionObserver !== "function") {
      running = true; requestAnimationFrame(frame); return;
    }
    new IntersectionObserver(es => {
      const on = es.some(e => e.isIntersecting);
      if (on === running) return;
      running = on;
      if (on) requestAnimationFrame(frame);
    }, { rootMargin: "120px" }).observe(sec);
  }

  return {
    init({ el }) {
      host = el;
      host.innerHTML = "";
      techs = parseTechs(figure.dataset.techs);

      chartEl = document.createElement("div");
      chartEl.className = "tml";
      host.appendChild(chartEl);
      svgEl = d3.select(chartEl).append("svg").attr("class", "tml__svg").node();
      machineBox = document.createElement("div");
      machineBox.className = "tml__machinebox";
      machinesEl = document.createElement("div");
      machinesEl.className = "tml__machines";
      machineBox.appendChild(machinesEl);
      chartEl.appendChild(machineBox);
      tip = Vis.tooltip(host);

      window.addEventListener("scroll", onScroll, { passive: true });
      watch();
      Vis.data("senses.json").then(d => { all = d.words; render(); tick(); });
    },

    onStep() { tick(); },
    onProgress() { tick(); },

    onResize() { render(); }
  };
});
