/* ============================================================
   agency-words — human vs. machine subjects, as a field of words (last section)
   ============================================================ */

Scenes.register("agency-words", function (figure) {
  const M = { top: 86, right: 24, bottom: 26, left: 22 };
  const FS_MIN = 9, FS_MAX = 26;
  const PADX = 4.5, PADY = 2.5;
  const GAPX = 4, GAPY = 2;
  const STEP = 4;
  const MOVE = 340;
  const PURE = 0.999;

  let host, svgEl, gGrid, gField, gHalo, data, W = 900, H = 600, maxSubs;
  let decades = null, di = null, frames = null, scrubEl, stampEl, hintEl;
  let baseList = [], scale = null, binW = 300, yc = 300, open = null;

  let stack = false, blockH = 0, fieldH = 0;

  const token = n => getComputedStyle(document.documentElement)
    .getPropertyValue(n).trim();

  const ratio = v => {
    const t = v.human + v.machine;
    return t > 0 ? v.human / t : null;
  };

  const at10 = (v, k) => {
    const row = v.timeline && v.timeline[k];
    if (!row) return null;
    const t = row.human + row.machine;
    return t > 0 ? row.human / t : null;
  };

  const weightOf = (v, k) => {
    if (!v.timeline) return 0;
    if (k != null) {
      const row = v.timeline[k];
      return row && row.total > 0 ? row.total : 0;
    }
    return v.timeline.reduce((n, r) => n + (r && r.total > 0 ? r.total : 0), 0);
  };

  const shareOf = (v, k) => (k == null ? ratio(v) : at10(v, k));
  const pct = n => Math.round(n * 100) + "%";

  function nodes(k) {
    return data.verbs
      .filter(v => shareOf(v, k) !== null)
      .map(v => {
        const row = k == null ? null : (v.timeline && v.timeline[k]);
        const subs = (row && row.subjects) || v.subjects;
        const kinds = (row && row.subject_types) || v.subject_types;
        const of = kind => subs
          .filter(s => kinds[s] === kind)
          .slice(0, maxSubs);
        return {
          verb: v.verb,
          share: shareOf(v, k),

          weight: weightOf(v, k),
          human: of("human"),
          machine: of("machine")
        };
      });
  }

  /* ---------- type ---------- */

  let fsOf = () => FS_MIN;
  function sizes() {
    const all = [];
    const take = k => data.verbs.forEach(v => {
      const w = weightOf(v, k);
      if (w > 0) all.push(w);
    });
    take(null);
    if (decades) decades.forEach((d, k) => take(k));
    const ext = d3.extent(all);
    const lo = ext[0] || 1e-9, hi = ext[1] || 1;
    const by = d3.scaleLog().domain([lo, Math.max(hi, lo * 10)])
      .range([FS_MIN, FS_MAX]).clamp(true);
    fsOf = w => Math.round(by(w > 0 ? w : lo) * 10) / 10;
  }

  function measureText(list, widths) {
    const probe = d3.select(svgEl).append("text")
      .attr("class", "agw__lab").style("visibility", "hidden");
    list.forEach(d => {
      d.fs = fsOf(d.weight);

      d.text = d.verb;

      const key = d.verb + "|" + d.fs;
      let w = widths.get(key);
      if (w == null) {
        probe.style("font-size", d.fs + "px").text(d.text);
        w = probe.node().getComputedTextLength();
        widths.set(key, w);
      }
      d.hw = w / 2 + PADX;
      d.hh = d.fs * 0.56 + PADY;
    });
    probe.remove();
  }

  /* ---------- the two halves of the layout ---------- */

  function block(list) {
    const x0 = M.left + 2, right = M.left + binW;
    let x = x0, y = 0, rowH = 0;
    list.sort((a, b) => d3.ascending(a.verb, b.verb)).forEach(d => {
      const w = d.hw * 2;
      if (x > x0 && x + w > right) { x = x0; y += rowH + GAPY * 2; rowH = 0; }
      d.bx = x + d.hw;
      d.by = y + d.hh;
      rowH = Math.max(rowH, d.hh * 2);
      x += w + GAPX;
    });
    return y + rowH;
  }

  function pack(list, hold) {
    const put = [];

    const x0 = stack ? M.left : M.left + binW + 24;
    const x1 = W - M.right;
    list.sort((a, b) => d3.descending(a.weight, b.weight)).forEach(d => {
      d.cx = Math.max(x0 + d.hw, Math.min(x1 - d.hw,
        scale(machineOf(d.share))));
      const start = hold && d.cy0 != null ? d.cy0 : 0;
      let y = start;
      for (let k = 0; k < 600; k++) {
        const cand = start + Math.ceil(k / 2) * STEP * (k % 2 ? 1 : -1);
        const clash = put.some(b =>
          Math.abs(d.cx - b.cx) < d.hw + b.hw + GAPX &&
          Math.abs(cand - b.cy) < d.hh + b.hh + GAPY);
        if (!clash) { y = cand; break; }
      }
      d.cy = y;
      put.push(d);
    });
  }

  function layout(list, hold) {
    const pure = list.filter(d => d.share >= PURE);
    const mixed = list.filter(d => d.share < PURE);
    pure.forEach(d => { d.pure = true; });
    mixed.forEach(d => { d.pure = false; });
    const bh = block(pure);
    pack(mixed, hold);
    let hi = 0;
    mixed.forEach(d => { hi = Math.max(hi, Math.abs(d.cy) + d.hh); });
    return { bh: bh, hi: hi };
  }

  const machineOf = s => Math.max(0.0015, 1 - s);
  function domain() {
    let lo = 1, hi = 0;
    const look = k => data.verbs.forEach(v => {
      const sh = shareOf(v, k);
      if (sh === null || sh >= PURE) return;
      const m = machineOf(sh);
      if (m < lo) lo = m;
      if (m > hi) hi = m;
    });
    look(null);
    if (decades) decades.forEach((d, k) => look(k));
    if (lo > hi) { lo = 0.002; hi = 0.9; }

    return [lo / 1.6, 1];
  }

  /* ---------- colour ---------- */

  let inkOf = () => "currentColor", washOf = () => "currentColor", tintOf = () => 0;
  function palette(dom) {
    const human = token("--catink-arts") || "#a3007d";

    const humanWash = token("--hl-pink") || "#FFBBED";
    const mach = token("--ink-soft") || "#3d3d3d";
    const mid = token("--ink-faint") || "#8c8c8c";
    const toHuman = d3.interpolateLab(mid, human);
    const toMach = d3.interpolateLab(mid, mach);
    const L = Math.log, SPLIT = L(0.5);
    const lean = m => m < 0.5
      ? Math.min(1, (SPLIT - L(m)) / Math.max(0.2, SPLIT - L(dom[0])))
      : Math.min(1, (L(m) - SPLIT) / Math.max(0.2, L(dom[1]) - SPLIT));
    const toWash = d3.interpolateLab(mid, humanWash);
    inkOf = s => {
      const m = machineOf(s);
      return m < 0.5 ? toHuman(lean(m)) : toMach(lean(m));
    };
    washOf = s => {
      const m = machineOf(s);
      return m < 0.5 ? toWash(lean(m)) : toMach(lean(m));
    };

    tintOf = s => 0.13 + 0.34 * Math.pow(lean(machineOf(s)), 0.55);
  }

  /* ---------- the figure ---------- */

  function measure() {
    W = Math.max(320, host.clientWidth);
    stack = W < 680;
    M.left = stack ? 14 : 22;
    M.right = stack ? 14 : 24;
    M.top = stack ? 62 : 86;

    binW = stack
      ? W - M.left - M.right
      : Math.round(Math.max(190, Math.min(W * 0.34, 400)));
  }

  function render() {
    measure();
    baseList = nodes(null);
    if (!baseList.length) return;

    sizes();
    const widths = new Map();
    const dom = domain();
    palette(dom);

    scale = d3.scaleLog().domain(dom)
      .range(stack
        ? [M.left + 26, W - M.right - 26]
        : [M.left + binW + 46, W - M.right - 34]);

    measureText(baseList, widths);
    let shape = layout(baseList, false);

    frames = null;
    if (decades) {
      const seen = new Map(baseList.map(d => [d.verb, d.pure ? 0 : d.cy]));
      frames = decades.map(() => null);
      decades.forEach((year, k) => {
        const f = nodes(k);
        measureText(f, widths);
        f.forEach(d => { d.cy0 = seen.has(d.verb) ? seen.get(d.verb) : 0; });
        const s = layout(f, true);
        shape = { bh: Math.max(shape.bh, s.bh), hi: Math.max(shape.hi, s.hi) };
        f.forEach(d => seen.set(d.verb, d.pure ? 0 : d.cy));
        frames[k] = f;
      });
    }

    blockH = shape.bh;
    fieldH = shape.hi * 2 + 8;
    const body = stack ? blockH + 86 + fieldH : Math.max(blockH, fieldH);
    H = Math.round(M.top + body + M.bottom);
    yc = stack
      ? M.top + blockH + 86 + fieldH / 2
      : M.top + body / 2;

    const svg = d3.select(svgEl);
    svg.selectAll("*").remove();
    svg.attr("viewBox", [0, 0, W, H]).attr("width", W).attr("height", H);
    gGrid = svg.append("g").attr("class", "agw__grid");
    gField = svg.append("g").attr("class", "agw__field");
    gHalo = svg.append("g").attr("class", "agw__halo");
    axis(dom);
    paint(false);
  }

  /* ---------- the scale itself ---------- */

  function axis(dom) {
    const gridTop = stack ? yc - fieldH / 2 - 16 : M.top - 16;
    const headY = gridTop - 8;
    const base = H - M.bottom + 2;
    const want = stack
      ? [0.005, 0.05, 0.5, 1]
      : [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.25, 1];

    const ticks = want.filter(t => t > dom[0] * 1.05 && (t === dom[1] || t < dom[1] * 0.95));
    const say = t => (t < 0.01 ? (t * 100).toFixed(1) : Math.round(t * 100)) + "%";

    gGrid.selectAll("g.agw__tick").data(ticks).join("g")
      .attr("class", "agw__tick")
      .call(g => {
        g.append("line")
          .attr("x1", d => scale(d)).attr("x2", d => scale(d))
          .attr("y1", gridTop).attr("y2", base);
        g.append("text")
          .attr("x", d => scale(d)).attr("y", headY)
          .attr("text-anchor", "middle")
          .text(say);
      });

    if (0.5 > dom[0] && 0.5 < dom[1]) {
      const sx = scale(0.5);
      const split = gGrid.append("g").attr("class", "agw__split");
      split.append("line")
        .attr("x1", sx).attr("x2", sx)
        .attr("y1", gridTop).attr("y2", base);
      if (!stack) {
        split.append("text")
          .attr("x", sx).attr("y", headY - 15)
          .attr("text-anchor", "middle").text("50/50");
      }
      split.append("text")
        .attr("x", sx).attr("y", headY)
        .attr("text-anchor", "middle").text(stack ? "50/50" : "SPLIT");
    }

    const pen = gGrid.append("g").attr("class", "agw__pen");
    pen.append("line").attr("class", "agw__penrule")
      .attr("x1", stack ? M.left : M.left + binW + 23)
      .attr("x2", stack ? W - M.right : M.left + binW + 23)
      .attr("y1", stack ? M.top + blockH + 20 : M.top - 16)
      .attr("y2", stack ? M.top + blockH + 20 : base);
    const lines = ["100% HUMAN"];
    lines.forEach((t, i) => {
      pen.append("text")
        .attr("class", i === 0 ? "agw__penlead" : "agw__pensub")
        .attr("x", M.left + 2)
        .attr("y", (stack ? M.top - 30 : M.top - 48) + i * 14)
        .text(t);
    });

    const sayY = stack ? gridTop - 26 : M.top - 61;
    gGrid.append("text").attr("class", "agw__arrow")
      .attr("x", stack ? M.left + 2 : W - M.right)
      .attr("y", sayY)
      .attr("text-anchor", stack ? "start" : "end")
      .text(stack ? "→ MORE MACHINE SUBJECTS"
                  : "→ MORE MACHINE SUBJECTS");
    gGrid.append("text").attr("class", "agw__arrowsub")
      .attr("x", stack ? M.left + 2 : W - M.right)
      .attr("y", sayY + 13)
      .attr("text-anchor", stack ? "start" : "end")
      .text("log scale");
  }

  /* ---------- drawing the words ---------- */

  function current() { return frames ? frames[di] : baseList; }
  const atY = d => (d.pure ? M.top + d.by : yc + d.cy);
  const atX = d => (d.pure ? d.bx : d.cx);

  function paint(animate) {
    if (stampEl && decades) stampEl.textContent = decades[di] + "s";
    const list = current();

    const g = gField.selectAll("g.agw__word").data(list, d => d.verb);
    g.exit().transition().duration(MOVE * 0.6).style("opacity", 0).remove();

    const enter = g.enter().append("g")
      .attr("class", "agw__word")
      .attr("tabindex", 0)
      .attr("transform", d => "translate(" + atX(d) + "," + atY(d) + ")")
      .style("opacity", 0);

    enter.append("rect").attr("class", "agw__back");
    enter.append("rect").attr("class", "agw__tint");
    enter.append("text").attr("class", "agw__lab").attr("dy", "0.34em");
    enter
      .on("pointerenter", (e, d) => show(d))
      .on("pointerleave", () => hide())
      .on("focus", (e, d) => show(d))
      .on("blur", () => hide());

    const all = enter.merge(g);
    all.attr("aria-label", d => d.verb + ", " + pct(d.share) +
      " of its human-or-machine subjects are people" +
      (decades ? ", in the " + decades[di] + "s" : ""));
    all.classed("is-pure", d => d.pure);

    const move = animate
      ? all.transition().duration(MOVE).ease(d3.easeCubicInOut)
      : all;
    move.attr("transform", d => "translate(" + atX(d) + "," + atY(d) + ")");

    if (animate) {
      move.style("opacity", 1).on("end", function () {
        this.style.removeProperty("opacity");
      });
    } else {
      all.each(function () { this.style.removeProperty("opacity"); });
    }

    all.select("text.agw__lab").text(d => d.text);
    all.selectAll("rect").attr("rx", 2.5);

    move.select("text.agw__lab")
      .style("font-size", d => d.fs + "px")
      .style("fill", d => inkOf(d.share));

    const plate = r => r
      .attr("x", d => -d.hw).attr("y", d => -d.hh)
      .attr("width", d => d.hw * 2).attr("height", d => d.hh * 2);
    plate(move.select("rect.agw__back"));
    plate(move.select("rect.agw__tint"))
      .style("fill", d => washOf(d.share))
      .style("fill-opacity", d => tintOf(d.share));

    const pure = list.filter(d => d.pure).length;
    d3.select(svgEl).attr("role", "img").attr("aria-label",
      list.length + " verbs set as words" +
      (decades ? ", in the " + decades[di] + "s" : "") + ": " + pure +
      " of them have no machine subject on record and are gathered in a " +
      "block at the left; the rest are set along a scale running from " +
      "mostly-human subjects on the left to mostly-machine on the right");
  }

  /* ---------- the subjects behind a verb ---------- */

  const ARC = { up: [-146, -34], down: [34, 146] };

  function halo(d, words, kind, rx, ry) {
    if (!words.length) return;
    const span = ARC[kind === "human" ? "up" : "down"];
    const n = words.length;
    const ink = kind === "human"
      ? (token("--catink-arts") || "#a3007d")
      : (token("--ink-soft") || "#3d3d3d");

    words.forEach((word, i) => {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const a = (span[0] + (span[1] - span[0]) * t) * Math.PI / 180;
      const x = d.cxNow + Math.cos(a) * rx;
      const y = d.cyNow + Math.sin(a) * ry;
      const g = gHalo.append("g")
        .attr("class", "agw__sub agw__sub--" + kind)
        .attr("transform", "translate(" + d.cxNow + "," + d.cyNow + ")")
        .style("opacity", 0);

      const back = g.append("rect").attr("class", "agw__subback");
      const plate = g.append("rect").attr("class", "agw__subtint");
      const label = g.append("text")
        .attr("class", "agw__subtext")
        .attr("dy", "0.34em")
        .style("fill", ink)
        .text(word);
      const bb = label.node().getBBox();
      [back, plate].forEach(r => r
        .attr("x", bb.x - PADX).attr("y", bb.y - PADY)
        .attr("width", bb.width + PADX * 2)
        .attr("height", bb.height + PADY * 2)
        .attr("rx", 2.5));
      plate.style("fill", ink);
      g.transition().delay(i * 34).duration(220)
        .ease(d3.easeCubicOut)
        .attr("transform", "translate(" + x + "," + y + ")")
        .style("opacity", 1);
    });
  }

  function show(d) {
    if (open === d.verb) return;
    open = d.verb;
    gField.selectAll(".agw__word").classed("is-faint", n => n !== d);

    const node = gField.selectAll(".agw__word").filter(n => n === d).node();
    if (!node) return;
    if (node.parentNode) node.parentNode.appendChild(node);

    d.cxNow = atX(d);
    d.cyNow = atY(d);
    gHalo.selectAll("*").remove();

    gHalo.append("text")
      .attr("class", "agw__read")
      .attr("x", d.cxNow).attr("y", d.cyNow + d.hh + 13)
      .attr("text-anchor", "middle")
      .style("opacity", 0)
      .text(pct(d.share) + " human")
      .transition().duration(200).style("opacity", 1);

    const rx = Math.max(72, d.hw + 54);
    const ry = Math.max(46, d.hh + 38);
    halo(d, d.human, "human", rx, ry);
    halo(d, d.machine, "machine", rx, ry);
  }

  function hide() {
    if (open === null) return;
    open = null;
    gField.selectAll(".agw__word").classed("is-faint", false);
    gHalo.selectAll("*").interrupt()
      .transition().duration(140).style("opacity", 0).remove();
  }

  function scrubber(wrap) {
    const bar = document.createElement("div");
    bar.className = "agw__time";
    bar.innerHTML =
      '<label class="sr-only" for="agw-decade">Decade</label>' +
      '<input id="agw-decade" class="agw__scrub" type="range" ' +
             'min="0" max="' + (decades.length - 1) + '" step="1" ' +
             'value="' + di + '">' +
      '<output class="agw__stamp"></output>';
    wrap.insertBefore(bar, wrap.firstChild);
    scrubEl = bar.querySelector(".agw__scrub");
    stampEl = bar.querySelector(".agw__stamp");
    scrubEl.addEventListener("input", () => {
      const k = +scrubEl.value;
      if (k === di) return;
      di = k;
      hide();
      paint(true);
    });
  }

  return {
    init({ el }) {
      host = el;
      host.innerHTML = "";
      maxSubs = +(figure.dataset.subjects || 4);

      const wrap = document.createElement("div");
      wrap.className = "agw";
      wrap.innerHTML =
        '<p class="agw__hint">Hover a verb to see the subjects behind it.</p>';
      hintEl = wrap.querySelector(".agw__hint");
      host.appendChild(wrap);
      svgEl = d3.select(wrap).append("svg").attr("class", "agw__svg").node();

      Vis.data("agency.json").then(d => {
        data = d;
        decades = (d.decades && d.decades.length) ? d.decades : null;
        di = decades ? decades.length - 1 : null;
        if (decades) {
          scrubber(wrap);
          if (hintEl) hintEl.textContent =
            "Hover a verb to see its most frequent subjects.";
        }
        render();
      });
    },
    onResize() { if (data) { hide(); render(); } }
  };
});
