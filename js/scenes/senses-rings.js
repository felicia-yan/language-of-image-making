/* ============================================================
   senses-rings — all timelines aggregated
   ============================================================ */

Scenes.register("senses-rings", function (figure) {
  const T0 = 700, T1 = 2025;
  const GRID = [1100, 1300, 1500, 1700, 1900];
  const GAP = 18;
  const DASH = 7, THIN = 2.4;
  const DASH_HL = 9.5, THIN_HL = 3.3;
  const DASH_START = 11, THIN_START = 2.7;

  const STACK = { row: 42, label: 118, top: 58, bottom: 36, right: 26 };
  const TICK = 13, TICK_HL = 18, TICK_START = 21;

  let host, svgEl, controlsEl, vennEl, wrapEl, techEl, tip, paletteEl, slotEl;
  let all, words, list = [], hl, inks = [], vennShown = "";

  let techs = [], techShown = [], techOn = null;

  let events = [];
  let W = 720, R = 290, R0 = 52, LABEL = 76;

  const radius = d3.scaleLinear().domain([T0, T1]).range([R0, R]).clamp(true);
  const rad = deg => (deg - 90) * Math.PI / 180;
  const point = (y, a) => [Math.cos(rad(a)) * radius(y), Math.sin(rad(a)) * radius(y)];

  const isHl = s => inks.indexOf(s.domain) >= 0;

  const inkColor = d => {
    const css = getComputedStyle(document.documentElement);
    return css.getPropertyValue("--catink-" + d).trim() || Vis.color(d);
  };
  const hlYear = w => { const s = w.senses.find(isHl); return s ? s.year : Infinity; };

  const inBoth = w => inks.length > 1 &&
    inks.every(d => w.senses.some(s => s.domain === d));

  function order() {
    const sort = figure.dataset.sort || "hl";
    const l = words.map(n => all[n]).filter(Boolean);
    l.sort((a, b) =>
      sort === "count" ? d3.descending(a.count, b.count)
      : sort === "alpha" ? d3.ascending(a.word, b.word)
      : sort === "first" ? d3.ascending(a.first, b.first)
      : d3.ascending(hlYear(a), hlYear(b)) || d3.ascending(a.first, b.first));
    const span = 360 - GAP * 2;
    l.forEach((w, i) => { w._a = GAP + (l.length < 2 ? span / 2 : span * i / (l.length - 1)); });
    return l;
  }

  /* ---------- focus: some spokes forward, the rest back ---------- */
  let pinned = null;

  function paint(set) {
    d3.select(svgEl).selectAll(".spoke")
      .classed("is-lit", d => set != null && set.has(d.word))
      .classed("is-back", d => set != null && !set.has(d.word));
  }
  function focus(word) {
    paint(word != null ? new Set([word]) : pinned);
  }
  function pin(words) {
    pinned = words && words.length ? new Set(words) : null;
    paint(pinned);
  }

  function rung(sel, w, len, thick) {
    return sel
      .attr("x", -len / 2).attr("y", -thick / 2)
      .attr("width", len).attr("height", thick)
      .attr("rx", 0)
      .attr("transform", d => {
        const p = point(d.year, w._a);
        return `translate(${p[0]},${p[1]}) rotate(${w._a})`;
      });
  }

  function render() {
    if (wrapEl) {
      wrapEl.classList.toggle("dial--stack", !!techOn);

      wrapEl.style.minHeight = W + "px";
    }
    drawTech();
    if (techOn) { renderStack(); return; }
    renderDial();
  }

  function renderDial() {
    const svg = d3.select(svgEl);
    svg.selectAll("*").remove();
    list = order();

    svg.attr("viewBox", [-(R + LABEL), -(R + LABEL), (R + LABEL) * 2, (R + LABEL) * 2])
       .attr("width", W).attr("height", W);

    const gridG = svg.append("g").attr("class", "dial__grid");
    gridG.selectAll("circle").data(GRID.concat(T0)).join("circle")
      .attr("r", d => radius(d))
      .attr("fill", "none")
      .attr("stroke", "var(--ring-track)")
      .attr("stroke-width", 6);

    const labelG = svg.append("g").attr("class", "dial__years");
    labelG.selectAll("text").data(GRID).join("text")
      .attr("class", "axis-year")
      .attr("x", -6).attr("y", d => -radius(d) + 4)
      .attr("text-anchor", "end")
      .text(d => d);
    labelG.append("text").attr("class", "axis-year")
      .attr("x", 0).attr("y", 4).attr("text-anchor", "middle")
      .text("Old English");

    const spokes = svg.append("g").attr("class", "dial__spokes")
      .selectAll("g").data(list, d => d.word).join("g")
      .attr("class", d => "spoke" + (isFinite(hlYear(d)) ? "" : " spoke--no-hl") +
                                   (inBoth(d) ? " spoke--both" : ""))
      .attr("data-word", d => d.word)
      .on("pointerenter", (e, d) => focus(d.word))
      .on("pointerleave", () => focus(null));

    spokes.append("line").attr("class", "spoke__track")
      .each(function (d) {
        const p = point(d.first, d._a), q = point(T1, d._a);
        d3.select(this).attr("x1", p[0]).attr("y1", p[1])
                       .attr("x2", q[0]).attr("y2", q[1]);
      })
      .attr("stroke", "var(--spoke-track)")
      .attr("stroke-width", 1)
      .attr("stroke-linecap", "round");

    spokes.each(function (w) {
      const g = d3.select(this);

      const show = inks.length > 1 ? inBoth(w) : true;
      const rest = w.senses.filter(s => !show || !isHl(s));
      const inked = show ? w.senses.filter(isHl) : [];

      rung(g.append("g").attr("class", "spoke__marks")
            .selectAll("rect").data(rest, d => d.id).join("rect")
            .attr("class", "sense-sq"), w, DASH, THIN)
        .attr("fill", "var(--cat-null)");

      rung(g.append("g").attr("class", "spoke__marks spoke__marks--hl")
            .selectAll("rect").data(inked, d => d.id).join("rect")
            .attr("class", "sense-sq is-key"), w, DASH_HL, THIN_HL)
        .attr("fill", d => Vis.color(d.domain));

      rung(g.append("rect").datum({ year: w.first, id: "first" })
            .attr("class", "spoke__start"), w, DASH_START, THIN_START)
        .attr("fill", "var(--ink)");

      g.selectAll(".sense-sq")
        .on("pointerenter", function (e, d) {
          focus(w.word);
          const r = this.getBoundingClientRect();
          const b = host.getBoundingClientRect();
          tip.show(
            '<div class="tip__title">' + w.word + ', ' + Vis.fmtYear(d.year) + '</div>' +
            '<div>' + d.gloss + '</div>' +
            '<span class="tip__tag" style="background:' + Vis.color(d.domain) + '">' +
              (Vis.DOMAIN_LABEL[d.domain] || d.domain) + '</span>',
            r.left - b.left + r.width / 2, r.top - b.top + r.height);
        })
        .on("pointerleave", () => tip.hide());
    });

    spokes.append("text").attr("class", "spoke__label")
      .attr("transform", d => {
        const flip = d._a > 180;
        return `rotate(${d._a - 90}) translate(${R + 12},0)` + (flip ? " rotate(180)" : "");
      })
      .attr("text-anchor", d => d._a > 180 ? "end" : "start")
      .attr("dominant-baseline", "middle")
      .text(d => d.word);

    if (events.length) {
      const g = svg.append("g").attr("class", "dial__events");
      const sorted = events.slice().sort((a, b) => b.year - a.year);
      let lastY = -Infinity;
      sorted.forEach(e => {
        const r = radius(e.year);
        g.append("circle").attr("class", "event__ring")
          .attr("r", r).attr("fill", "none");
        const y = Math.max(-r, lastY + 20);
        lastY = y;
        if (Math.abs(y + r) > 0.5) {
          g.append("line").attr("class", "event__lead")
            .attr("x1", 9).attr("y1", y - 4).attr("x2", 9).attr("y2", -r);
        }
        g.append("text").attr("class", "event__label")
          .attr("x", 13).attr("y", y + 4).attr("text-anchor", "start")
          .text(e.year + " " + e.label);
      });
    }

    drawVenn();

    paint(pinned);

    const n = list.filter(w => isFinite(hlYear(w))).length;
    const inkNames = inks.map(d => Vis.DOMAIN_LABEL[d] || d).join(" or ");
    svg.attr("role", "img").attr("aria-label",
      list.length + " words on a timeline running from Old English at the centre to today at the rim; " +
      "each dash is a recorded sense, and " + n + " of the words carry a sense in " +
      (inkNames || "no domain") +
      (inks.length > 1
        ? ", " + list.filter(inBoth).length + " of them in both"
        : "") +
      ". The words sit in time order clockwise from the gap at the top: " +
      "the oldest first, the newest last");
  }

  /* ---------- which way round the rim ---------- */

  function drawVenn() {
    if (!vennEl) return;
    const on = second();
    const key = inks.join(",");
    if (key === vennShown) return;
    vennShown = key;

    const rr = 30, dx = 19, pad = 3;
    const w = (dx + rr + pad) * 2, h = (rr + pad) * 2;
    const cy = h / 2;
    const base =
      '<circle class="venn__disc" cx="' + (w / 2 - dx) + '" cy="' + cy +
      '" r="' + rr + '" fill="' + Vis.color(inks[0]) + '"></circle>';

    const slot = on
      ? '<circle class="venn__disc venn__disc--slot" cx="' + (w / 2 + dx) +
        '" cy="' + cy + '" r="' + rr + '" fill="' + Vis.color(on) + '"></circle>'
      : '<circle class="venn__disc--empty" cx="' + (w / 2 + dx) + '" cy="' + cy +
        '" r="' + (rr - 1) + '"></circle>';

    vennEl.innerHTML =
      '<div class="venn__row">' +
        '<span class="venn__name" style="color:' + inkColor(inks[0]) + '">' +
          (Vis.DOMAIN_LABEL[inks[0]] || inks[0]) + '</span>' +
        '<div class="venn__slot' + (on ? " is-filled" : "") + '" data-slot ' +
             'tabindex="0" role="button" aria-label="' +
             (on ? "Second domain: " + (Vis.DOMAIN_LABEL[on] || on) +
                   ". Press Backspace to empty it."
                 : "Empty slot; drop a color from the palette here") + '">' +
          '<svg class="venn__svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w +
               '" height="' + h + '" aria-hidden="true">' + base + slot + '</svg>' +
          (on ? '<button type="button" class="venn__clear" data-clear ' +
                'aria-label="Empty the slot">&times;</button>' : "") +
        '</div>' +

        '<span class="venn__name venn__name--second"' +
          (on ? ' style="color:' + inkColor(on) + '"' : "") + '>' +
          (on ? (Vis.DOMAIN_LABEL[on] || on) : "") + '</span>' +
      '</div>' +

      '<span class="venn__name venn__name--ask">Drop a color here from ' +
        'the palette to see words that share senses in both visual media ' +
        'and another domain.</span>';

    bindSlot(vennEl.querySelector("[data-slot]"));
  }

  function bindSlot(el) {
    slotEl = el;
    if (!el) return;
    el.addEventListener("dragover", e => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      el.classList.add("is-over");
    });
    el.addEventListener("dragleave", () => el.classList.remove("is-over"));
    el.addEventListener("drop", e => {
      e.preventDefault();
      el.classList.remove("is-over");
      setSecond(e.dataTransfer.getData("text/plain"));
    });
    el.addEventListener("keydown", e => {
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault(); setSecond(null);
      }
    });
    const clear = el.querySelector("[data-clear]");
    if (clear) clear.addEventListener("click", e => {
      e.stopPropagation(); setSecond(null);
    });
  }

  /* ---------- unrolled: one plain timeline per word ---------- */
  function renderStack() {
    const t = techOn;

    pinned = null;
    const rows = t.words.map(n => all[n]).filter(Boolean)
      .sort((a, b) => d3.ascending(hlYear(a), hlYear(b)) ||
                      d3.ascending(a.first, b.first));

    const box = (wrapEl && wrapEl.clientWidth) || host.clientWidth || 720;
    const W2 = Math.max(360, box);
    const H = STACK.top + rows.length * STACK.row + STACK.bottom;
    const x = d3.scaleLinear().domain([T0, T1])
      .range([STACK.label, W2 - STACK.right]).clamp(true);
    const rowY = i => STACK.top + i * STACK.row + STACK.row / 2;

    const svg = d3.select(svgEl);
    svg.selectAll("*").remove();
    svg.attr("viewBox", [0, 0, W2, H]).attr("width", W2).attr("height", H);

    const grid = svg.append("g").attr("class", "stack__grid");
    grid.selectAll("line").data(GRID).join("line")
      .attr("x1", d => x(d)).attr("x2", d => x(d))
      .attr("y1", STACK.top - 10).attr("y2", H - STACK.bottom + 4);
    grid.selectAll("text").data(GRID).join("text")
      .attr("class", "axis-year")
      .attr("x", d => x(d)).attr("y", H - STACK.bottom + 20)
      .attr("text-anchor", "middle").text(d => d);
    grid.append("text").attr("class", "axis-year")
      .attr("x", x(T0)).attr("y", H - STACK.bottom + 20)
      .attr("text-anchor", "middle").text("Old English");

    const ex = x(t.year);
    const ev = svg.append("g").attr("class", "stack__event");
    ev.append("rect").attr("class", "stack__since")
      .attr("x", ex).attr("y", STACK.top - 14)
      .attr("width", Math.max(0, x(T1) - ex))
      .attr("height", rows.length * STACK.row + 18);
    ev.append("line").attr("class", "event__rule")
      .attr("x1", ex).attr("x2", ex)
      .attr("y1", STACK.top - 24).attr("y2", H - STACK.bottom + 4);

    const toLeft = ex > STACK.label + (x(T1) - STACK.label) * 0.62;
    ev.append("text").attr("class", "event__label")
      .attr("x", ex + (toLeft ? -7 : 7)).attr("y", STACK.top - 28)
      .attr("text-anchor", toLeft ? "end" : "start")
      .text(t.year + " \u00b7 " + t.label);

    const g = svg.append("g").attr("class", "stack__rows")
      .selectAll("g").data(rows, d => d.word).join("g")
      .attr("class", "spoke stack__row")
      .attr("data-word", d => d.word)
      .on("pointerenter", (e, d) => focus(d.word))
      .on("pointerleave", () => focus(null));

    g.append("text").attr("class", "stack__name")
      .attr("x", STACK.label - 14).attr("y", (d, i) => rowY(i) + 4)
      .attr("text-anchor", "end").text(d => d.word);

    g.append("line").attr("class", "spoke__track")
      .attr("x1", d => x(d.first)).attr("x2", x(T1))
      .attr("y1", (d, i) => rowY(i)).attr("y2", (d, i) => rowY(i))
      .attr("stroke", "var(--spoke-track)").attr("stroke-width", 1);

    g.each(function (w, i) {
      const row = d3.select(this), y = rowY(i);
      const tick = (sel, h, thick) => sel
        .attr("x", d => x(d.year) - thick / 2).attr("y", y - h / 2)
        .attr("width", thick).attr("height", h);

      tick(row.append("g").attr("class", "spoke__marks")
        .selectAll("rect").data(w.senses.filter(sn => !isHl(sn)), d => d.id)
        .join("rect").attr("class", "sense-sq"), TICK, THIN)
        .attr("fill", "var(--cat-null)");

      tick(row.append("g").attr("class", "spoke__marks spoke__marks--hl")
        .selectAll("rect").data(w.senses.filter(isHl), d => d.id)
        .join("rect").attr("class", "sense-sq is-key"), TICK_HL, THIN_HL)
        .attr("fill", d => Vis.color(d.domain));

      tick(row.append("rect").datum({ year: w.first })
        .attr("class", "spoke__start"), TICK_START, THIN_START)
        .attr("fill", "var(--ink)");

      row.selectAll(".sense-sq")
        .on("pointerenter", function (e, d) {
          focus(w.word);
          const r = this.getBoundingClientRect();
          const b = host.getBoundingClientRect();
          tip.show(
            '<div class="tip__title">' + w.word + ', ' + Vis.fmtYear(d.year) + '</div>' +
            '<div>' + d.gloss + '</div>' +
            '<span class="tip__tag" style="background:' + Vis.color(d.domain) + '">' +
              (Vis.DOMAIN_LABEL[d.domain] || d.domain) + '</span>',
            r.left - b.left + r.width / 2, r.top - b.top + r.height);
        })
        .on("pointerleave", () => tip.hide());
    });

    svg.attr("role", "img").attr("aria-label",
      rows.length + " words laid out on one timeline each, from Old English " +
      "on the left to today on the right, with " + t.label.toLowerCase() +
      " marked at " + t.year + "; the words are ordered by when each first " +
      "carried a visual-media sense");
  }

  /* ---------- the technologies, as buttons down the left ---------- */
  function parseTechs(spec) {
    return (spec || "").split(";").map(s => s.trim()).filter(Boolean)
      .map(s => {
        const [key, year, label, list] = s.split("|").map(x => (x || "").trim());
        return { key, year: +year, label,
                 words: (list || "").split(",").map(x => x.trim()).filter(Boolean) };
      })
      .filter(t => t.key && isFinite(t.year) && t.words.length);
  }

  function drawTech() {
    if (!techEl) return;
    const show = techs.filter(t => techShown.indexOf(t.key) >= 0);
    techEl.hidden = !show.length;
    if (!show.length) { techEl.innerHTML = ""; return; }
    const want = show.map(t => t.key).join(",") + "|" + (techOn ? techOn.key : "");
    if (techEl.dataset.state === want) return;
    techEl.dataset.state = want;

    techEl.innerHTML =
      show.map(t =>
        '<button type="button" class="tech-pick__btn" data-tech="' + t.key + '" ' +
          'aria-pressed="' + (techOn && techOn.key === t.key) + '">' +
          t.label + ' <span class="tech-pick__year">' + t.year + '</span>' +
        '</button>').join("") +
      (techOn ? '<button type="button" class="tech-pick__back" data-tech="">' +
        'Back to the wheel</button>' : "");

    techEl.querySelectorAll("[data-tech]").forEach(b => {
      b.addEventListener("click", () => {
        const key = b.dataset.tech;
        const next = techs.find(t => t.key === key) || null;
        techOn = (techOn && next && techOn.key === next.key) ? null : next;
        techEl.dataset.state = "";
        measure(); render();
      });
    });
  }

  /* ---------- the palette ---------- */
  const BASE = "arts";

  function second() { return inks.length > 1 ? inks[1] : null; }

  function setSecond(domain) {
    const next = domain && domain !== BASE ? [BASE, domain] : [BASE];
    if (next.join(",") === inks.join(",")) return;
    inks = next;
    drawPalette();
    render();
  }

  function drawPalette() {
    if (!paletteEl) return;
    const on = second();
    paletteEl.querySelectorAll("[data-well]").forEach(b => {
      b.setAttribute("aria-pressed", String(b.dataset.well === on));
    });
  }

  const WELLS = [
    { x: 60.6, y: 21.3 },
    { x: 63.0, y: 36.9 },
    { x: 63.7, y: 51.0 },
    { x: 64.1, y: 67.6 },
    { x: 64.4, y: 82.7 }
  ];

  function buildPalette(el, domains) {
    const asked = (figure.dataset.wells || "").split(",")
      .map(x => x.trim()).filter(Boolean);
    const pool = asked.length ? asked : domains.filter(d => d !== BASE && d !== "other");
    const wells = pool.filter(d => domains.indexOf(d) >= 0).slice(0, WELLS.length);
    el.innerHTML =
      '<div class="palette__board">' +

        '<div class="palette__plate">' +
        '<img class="palette__img" src="assets/palette-web.png" alt="" ' +
             'aria-hidden="true">' +
        '<div class="palette__wells">' +
          wells.map((d, n) =>
            '<button type="button" class="palette__well" draggable="true" ' +
                    'data-well="' + d + '" aria-pressed="false" ' +
                    'style="--well:' + Vis.color(d) +
                           ';--wx:' + WELLS[n].x + '%;--wy:' + WELLS[n].y + '%" ' +
                    'title="' + (Vis.DOMAIN_LABEL[d] || d) + '">' +
              '<span class="palette__name">' +
                (Vis.DOMAIN_LABEL[d] || d) + '</span>' +
            '</button>').join("") +
        '</div>' +
        '</div>' +
      '</div>';

    el.querySelectorAll("[data-well]").forEach(b => {
      b.addEventListener("dragstart", e => {
        e.dataTransfer.setData("text/plain", b.dataset.well);
        e.dataTransfer.effectAllowed = "copy";
        el.classList.add("is-dragging");
      });
      b.addEventListener("dragend", () => el.classList.remove("is-dragging"));

      b.addEventListener("click", () =>
        setSecond(second() === b.dataset.well ? null : b.dataset.well));
    });
  }

  /* ---------- key + domain picker ---------- */
  function drawControls(el, domains) {
    el.className = "shift-pick";
    el.innerHTML =
      '<span>Inked:</span>' +
      '<select class="pick pick--sm" data-hl></select>' +
      '<span class="dial-key"><svg width="16" height="8" aria-hidden="true">' +
        '<rect x="1" y="3" width="14" height="2.2" rx="0" fill="var(--ink)"></rect>' +
      '</svg> first recorded use</span>' +
      '<span class="dial-key"><svg width="16" height="8" aria-hidden="true">' +
        '<rect x="3" y="3.2" width="10" height="1.8" rx="0" fill="var(--cat-null)"></rect>' +
      '</svg> any other sense</span>';

    const sel = el.querySelector("[data-hl]");
    sel.innerHTML = domains.map(d =>
      '<option value="' + d + '"' + (inks[0] === d ? " selected" : "") + '>' +
      (Vis.DOMAIN_LABEL[d] || d) + '</option>').join("");
    sel.addEventListener("change", () => { inks = [sel.value]; render(); });
  }

  function measure() {
    const unrolled = wrapEl && wrapEl.classList.contains("dial--stack");
    if (unrolled) wrapEl.classList.remove("dial--stack");
    if (wrapEl) wrapEl.style.minHeight = "";
    const box = (wrapEl && wrapEl.clientWidth) || host.clientWidth || 720;
    W = Math.max(320, box);
    LABEL = W < 520 ? 52 : 76;
    R = W / 2 - LABEL;
    R0 = Math.max(26, R * 0.18);
    radius.range([R0, R]);
    if (unrolled) wrapEl.classList.add("dial--stack");
  }

  /* ---------- a scrollytelling step ---------- */
  let ready = false, queued = null, lastOpen = "";

  function parseEvents(spec) {
    return (spec || "").split(",").map(s => s.trim()).filter(Boolean)
      .map(s => {
        const i = s.indexOf(":");
        return { year: +s.slice(0, i), label: s.slice(i + 1).trim() };
      })
      .filter(e => isFinite(e.year));
  }

  function applyStep(data) {
    if (!ready) { queued = data; return; }
    let redraw = false;
    if (data.ink) {
      const next = data.ink === "none" ? []
        : data.ink.split(",").map(x => x.trim()).filter(Boolean);
      if (next.join(",") !== inks.join(",")) {
        inks = next;
        const sel = controlsEl.querySelector("[data-hl]");
        if (sel && inks.length === 1) sel.value = inks[0];
        redraw = true;
      }
    }
    const next = parseEvents(data.events);
    const same = next.length === events.length &&
      next.every((e, i) => e.year === events[i].year && e.label === events[i].label);
    if (!same) { events = next; redraw = true; }

    const wants = (data.tech || "").split(",").map(x => x.trim()).filter(Boolean);
    if (wants.join(",") !== techShown.join(",")) {
      techShown = wants;
      if (techOn && wants.indexOf(techOn.key) < 0) techOn = null;
      redraw = true;
    }

    const open = (data.techOpen || "").trim();
    const want = open ? techs.find(x => x.key === open) : null;
    if (open !== lastOpen) {
      lastOpen = open;
      if (want && wants.indexOf(want.key) >= 0) { techOn = want; redraw = true; }
      else if (!open && techOn) { techOn = null; redraw = true; }
    }

    if (redraw) render();
    if (!techOn) pin((data.pin || "").split(",").map(s => s.trim()).filter(Boolean));
  }

  return {
    init({ el }) {
      host = el;
      host.innerHTML = "";
      inks = [figure.dataset.hl || "arts"];

      controlsEl = document.createElement("div");
      vennEl = document.createElement("div");
      vennEl.className = "dial-venn";
      techEl = document.createElement("div");
      techEl.className = "tech-pick";
      techEl.hidden = true;
      paletteEl = document.createElement("div");
      paletteEl.className = "palette";
      const wrap = document.createElement("div");
      wrap.className = "dial";
      wrapEl = wrap;
      svgEl = d3.select(wrap).append("svg").attr("class", "dial__svg").node();

      host.append(controlsEl, techEl, wrap, vennEl, paletteEl);
      tip = Vis.tooltip(host);
      techs = parseTechs(figure.dataset.tech);

      Vis.data("senses.json").then(d => {
        all = d.words;
        words = (figure.dataset.words || Object.keys(d.words).join(","))
          .split(",").map(s => s.trim()).filter(Boolean);
        drawControls(controlsEl, d.domains);
        if (figure.dataset.controls === "off") controlsEl.hidden = true;
        buildPalette(paletteEl, d.domains);
        drawPalette();
        measure();
        render();
        ready = true;
        if (queued) { const q = queued; queued = null; applyStep(q); }
      });
    },
    onStep(i, { data }) { applyStep(data || {}); },
    onResize() { if (all) { measure(); render(); } }
  };
});
