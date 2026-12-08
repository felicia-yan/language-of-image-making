/* ============================================================
   senses-grid / dot plot per word — pt 1
   ============================================================ */

Scenes.register("senses-grid", function (figure) {
  const square = 10, gap = 5, margin = { top: 52, right: 16, bottom: 16, left: 16 };
  let host, chartEl, pinsEl, wordListEl, legendEl;
  let svg, g, words, word, bucket, legendState = { active: null };

  let deepestStack = 1;

  let rowStep = square + gap, sqSize = square;

  let focus = "none";
  let zoomIn = null;
  let pending = "none";

  let upto = Infinity, revealing = false;

  const earliest = ms => ms.length
    ? ms.reduce((a, b) => (b.year < a.year || (b.year === a.year && b.id < a.id) ? b : a))
    : null;

  function focused(marks) {
    if (!marks.length) return [];
    if (focus === "first") {
      const m = earliest(marks);
      return m ? [m] : [];
    }

    if (focus.startsWith("ids:")) {
      const want = new Set(focus.slice(4).split(",").map(t => t.trim()));
      return marks.filter(m => want.has(String(m.id)))
                  .sort((a, b) => a.year - b.year);
    }
    if (focus === "first-arts") {
      const m = earliest(marks.filter(x => x.domain === "arts"));
      return m ? [m] : [];
    }
    return [];
  }

  function paneRoom() {
    const pane = host.closest(".scrolly__graphic");
    if (!pane) return 0;
    const pcs = getComputedStyle(pane);
    let room = pane.clientHeight
      - parseFloat(pcs.paddingTop || 0) - parseFloat(pcs.paddingBottom || 0);

    const fig = host.closest(".fig");
    if (fig) {
      const fcs = getComputedStyle(fig);
      room -= parseFloat(fcs.marginTop || 0) + parseFloat(fcs.marginBottom || 0);

      fig.querySelectorAll(":scope > *").forEach(kid => {
        if (kid.contains(host)) return;
        const kcs = getComputedStyle(kid);
        room -= kid.getBoundingClientRect().height
          + parseFloat(kcs.marginTop || 0) + parseFloat(kcs.marginBottom || 0);
      });
    }

    if (legendEl) room -= legendEl.getBoundingClientRect().height;
    const src = host.querySelector(".fig__source");
    if (src) room -= src.getBoundingClientRect().height;

    const lay = host.querySelector(".senses-layout");
    if (lay) {
      const g = parseFloat(getComputedStyle(lay).rowGap || 0);
      room -= g * (lay.children.length - 1);
    }
    room -= 12;
    return Math.max(140, room);
  }

  function layout() {
    const width = Math.max(320, chartEl.clientWidth);

    const plotWidth = width * 0.95;
    const plotLeft = (width - plotWidth) / 2;
    const x = d3.scaleLinear().domain([1000, 2000])
      .range([plotLeft, plotLeft + plotWidth])
      .clamp(true);

    const byBucket = d3.group(word.senses, s => Math.floor(s.year / bucket) * bucket);
    let maxStack = 1;
    const marks = [];
    byBucket.forEach((arr, b) => {
      maxStack = Math.max(maxStack, arr.length);
      arr.forEach((s, i) => marks.push({ ...s, cx: x(b + bucket / 2) - sqSize / 2, row: i }));
    });

    const room = paneRoom();
    const full = margin.top + deepestStack * (square + gap) + margin.bottom;
    if (room && room < full) {
      rowStep = Math.max(5, (room - margin.top - margin.bottom) / deepestStack);
      sqSize = Math.max(3, Math.min(square, rowStep - 3));
    } else {
      rowStep = square + gap;
      sqSize = square;
    }
    const height = margin.top + deepestStack * rowStep + margin.bottom;
    return { width, height, x, marks };
  }

  function render() {
    const { width, height, x, marks } = layout();

    svg.attr("viewBox", [0, 0, width, height])
      .attr("preserveAspectRatio", "xMinYMin meet")
      .attr("height", height)
      .style("height", height + "px");
    g.selectAll("*").remove();

    const axis = g.append("g");
    axis.append("line")
      .attr("class", "axis")
      .attr("x1", x(600))
      .attr("x2", x(2000))
      .attr("y1", margin.top - 10)
      .attr("y2", margin.top - 10)

      .attr("stroke", "var(--ink)")
      .attr("stroke-width", 1);

    const ticks = d3.range(1200, 2001, 200);
      axis.selectAll("text.tick")
        .data(ticks)
        .join("text")
        .attr("class", "axis-year tick")
        .attr("x", d => x(d))
        .attr("y", margin.top - 20)
        .attr("text-anchor", "middle")
        .text(d => d);
      axis.append("text")
        .attr("class", "axis-year")
        .attr("x", x(1000))
        .attr("y", margin.top - 20)
        .attr("text-anchor", "middle")
        .text("Old English");

      axis.append("text")
        .attr("class", "axis-name")
        .attr("x", x(1000))
        .attr("y", margin.top - 38)
        .attr("text-anchor", "start")
        .text("Time \u2192");

    g.append("g")
      .selectAll("rect.sense-sq")
      .data(marks, d => d.id)
      .join("rect")
        .attr("class", "sense-sq")
        .attr("x", d => d.cx)
        .attr("y", d => margin.top + d.row * rowStep)
        .attr("width", sqSize)
        .attr("height", sqSize)
        .attr("fill", d => Vis.color(d.domain))
        .attr("stroke", d => d.year === word.first ? "var(--ink)" : "none")
        .attr("stroke-width", 1)
        .classed("is-waiting", d => d.year > upto)
        .on("pointerenter", function (e, d) {
          const h = host.getBoundingClientRect();
          const r = this.getBoundingClientRect();
          tip.show(
            '<div class="tip__title">' + Vis.fmtYear(d.year) + '</div>' +
            '<div>' + d.gloss + '</div>' +
            '<span class="tip__tag" style="background:' + Vis.color(d.domain) + '">' +
              (Vis.DOMAIN_LABEL[d.domain] || d.domain) + '</span>',

            r.left - h.left, r.top - h.top
          );
        })
        .on("pointerleave", () => tip.hide());

    const held = focused(marks);
    const floor = margin.top + (d3.max(marks, m => m.row) + 1) * rowStep;
    const notes = g.append("g").attr("class", "sense-note");
    held.forEach(m => {
      const x0 = m.cx + sqSize / 2;
      notes.append("line").attr("class", "sense-note__tick")
        .attr("x1", x0).attr("x2", x0)
        .attr("y1", margin.top + m.row * rowStep + sqSize + 2)
        .attr("y2", floor + 6);
    });
    if (held.length > 1) {
      tip.hide();
      openPins(held, floor);
    } else if (held.length) {
      clearPins();
      notes.append("text").attr("class", "sense-note__year")
        .attr("x", held[0].cx + sqSize / 2).attr("y", floor + 20)
        .attr("text-anchor", "middle")
        .text(Vis.fmtYear(held[0].year));
      openTip(held[0]);
    } else {
      clearPins();
      tip.hide();
    }

    applyFilter();
  }

  function applyReveal() {
    if (!g) return;
    g.selectAll("rect.sense-sq").classed("is-waiting", d => d.year > upto);
  }

  function applyFilter() {
    const a = legendState.active;
    const held = new Set(focused(g.selectAll("rect.sense-sq").data()).map(m => m.id));
    g.selectAll("rect.sense-sq")
      .classed("is-dim", d =>
        (a !== null && d.domain !== a) || (held.size > 0 && !held.has(d.id)))
      .classed("is-held", d => held.has(d.id));
  }

  let tip;

  function clearPins() {
    if (!pinsEl) return;
    pinsEl.innerHTML = "";
    pinsEl.style.height = "0px";
  }

  function tipHTML(m) {
    return '<div class="tip__title">' + Vis.fmtYear(m.year) + '</div>' +
      '<div>' + m.gloss + '</div>' +
      '<span class="tip__tag" style="background:' + Vis.color(m.domain) + '">' +
        (Vis.DOMAIN_LABEL[m.domain] || m.domain) + '</span>';
  }

  function openPins(marks, floor) {
    clearPins();
    if (!pinsEl) return;
    pinsEl.style.top = (floor + 14) + "px";
    const box = pinsEl.getBoundingClientRect();
    const squares = g.selectAll("rect.sense-sq").nodes();
    const cards = marks.map(m => {
      const el = document.createElement("div");
      el.className = "tip tip--pin is-on";
      el.innerHTML = tipHTML(m);
      pinsEl.appendChild(el);
      const sq = squares.find(n => d3.select(n).datum().id === m.id);
      const r = sq && sq.getBoundingClientRect();
      return { el, want: r ? r.left - box.left + r.width / 2 : 0 };
    });

    const gapPx = 10, W = pinsEl.clientWidth;
    let cursor = 0;
    cards.forEach(c => {
      c.left = Math.max(cursor, c.want - c.el.offsetWidth / 2);
      cursor = c.left + c.el.offsetWidth + gapPx;
    });

    if (cursor - gapPx > W) {
      let edge = W;
      for (let i = cards.length - 1; i >= 0; i--) {
        cards[i].left = Math.min(cards[i].left, edge - cards[i].el.offsetWidth);
        edge = cards[i].left - gapPx;
      }
    }

    let tall = 0;
    cards.forEach(c => {
      c.el.style.left = Math.max(0, c.left) + "px";
      tall = Math.max(tall, c.el.offsetHeight);
    });
    pinsEl.style.height = tall + "px";
  }

  function openTip(mark) {
    const node = g.selectAll("rect.sense-sq").nodes()
      .find(n => d3.select(n).datum().id === mark.id);
    if (!node) return;
    const h = host.getBoundingClientRect();
    const r = node.getBoundingClientRect();
    tip.show(
      '<div class="tip__title">' + Vis.fmtYear(mark.year) + '</div>' +
      '<div>' + mark.gloss + '</div>' +
      '<span class="tip__tag" style="background:' + Vis.color(mark.domain) + '">' +
        (Vis.DOMAIN_LABEL[mark.domain] || mark.domain) + '</span>',
      r.left - h.left, r.top - h.top);
  }

  return {
    init({ el }) {
      host = el;
      host.innerHTML = "";

      const searchContainer = document.createElement("div");
      searchContainer.className = "word-search-container";
      const head = figure.querySelector(".fig__head");

      const sub = head && head.querySelector(".fig__sub");
      if (sub) head.insertBefore(searchContainer, sub);
      else if (head) head.appendChild(searchContainer);
      else host.appendChild(searchContainer);

      const searchInput = document.createElement("input");
      searchInput.type = "text";
      searchInput.className = "word-search";
      searchInput.placeholder = "Search words...";
      searchContainer.appendChild(searchInput);

      const caret = document.createElement("span");
      caret.className = "word-search__caret";
      caret.setAttribute("aria-hidden", "true");
      caret.textContent = "\u25bc";
      searchContainer.appendChild(caret);

      const dropdown = document.createElement("div");
      dropdown.className = "word-dropdown";
      searchContainer.appendChild(dropdown);

      searchInput.value = figure.dataset.word || "draw";

      const layoutEl = document.createElement("div");
      layoutEl.className = "senses-layout";
      host.appendChild(layoutEl);

      chartEl = document.createElement("div");
      chartEl.className = "senses-chart";
      layoutEl.appendChild(chartEl);

      svg = d3.select(chartEl)
        .append("svg")
        .attr("width", "100%");

      g = svg.append("g");

      pinsEl = document.createElement("div");
      pinsEl.className = "senses-pins";
      chartEl.appendChild(pinsEl);

      legendEl = document.createElement("div");
      legendEl.className = "senses-legend";
      layoutEl.appendChild(legendEl);

      const source = figure.querySelector(".fig__source");
      if (source) layoutEl.appendChild(source);

      tip = Vis.tooltip(host);
      bucket = +(figure.dataset.bucket || 20);

      Vis.data("senses.json").then(d => {
        words = d.words;

        let deepest = 1;
        Object.values(words).forEach(w => {
          const cols = {};
          w.senses.forEach(sn => {
            const b = Math.floor(sn.year / bucket) * bucket;
            cols[b] = (cols[b] || 0) + 1;
          });
          Object.values(cols).forEach(n => { deepest = Math.max(deepest, n); });
        });
        deepestStack = deepest;

        const wordNames = Object.keys(words).sort((a, b) => {
          const countA = words[a].senses.length;
          const countB = words[b].senses.length;
          return countB - countA;
        });

        function updateDropdown(query = "") {
          const matches = wordNames.filter(name =>
            name.toLowerCase().includes(query.toLowerCase())
          );

          dropdown.innerHTML = "";

          matches.forEach(name => {
            const option = document.createElement("button");
            option.className = "word-option";

            const label = document.createElement("span");
            label.textContent = name;

            const count = document.createElement("span");
            count.className = "word-option__count";
            count.textContent = words[name].senses.length;

            option.appendChild(label);
            option.appendChild(count);

            option.addEventListener("click", () => {
              word = words[name];
              searchInput.value = name;
              dropdown.classList.remove("visible");
              legendState.active = null;
              applyFilter();
              render();
            });

            dropdown.appendChild(option);
          });

          dropdown.classList.toggle("visible", matches.length > 0);
        }

        const initialWord = words[figure.dataset.word]
          ? figure.dataset.word
          : "draw";

        word = words[initialWord];

        searchInput.addEventListener("focus", () => {
          searchInput.select();
          updateDropdown(searchInput.value === (word?.word || figure.dataset.word)
            ? ""
            : searchInput.value);
        });

        searchInput.addEventListener("input", () => {
          updateDropdown(searchInput.value);
        });

        searchInput.addEventListener("keydown", e => {
          if (e.key === "Escape") {
            searchInput.value = figure.dataset.word || "draw";
            dropdown.classList.remove("visible");
            searchInput.blur();
          }
        });

        document.addEventListener("click", e => {
          if (!searchContainer.contains(e.target)) {
            dropdown.classList.remove("visible");
            searchInput.value = Object.keys(words).find(
              name => words[name] === word
            ) || "";
          }
        });

        d3.select(legendEl)
          .selectAll(".legend-item")
          .data(d.domains)
          .join("button")
          .attr("class", "legend-item")
          .attr("type", "button")
          .html(domain => `
            <span class="legend-swatch"
              style="background:${Vis.color(domain)}"></span>
            <span>${Vis.DOMAIN_LABEL[domain] || domain}</span>
          `)

          .on("click", function(event, domain) {
            legendState.active =
              legendState.active === domain ? null : domain;

            d3.select(legendEl)
              .selectAll(".legend-item")
              .classed("active", d => d === legendState.active);

            applyFilter();
          });

        render();
      });
    },

    onStep(i, { data, direction }) {
      if (!words) return;
      const d = data || {};
      clearTimeout(zoomIn);
      if (d.word && words[d.word] && words[d.word] !== word) {
        word = words[d.word];
        const input = figure.querySelector(".word-search");
        if (input) input.value = d.word;
      }
      legendState.active = d.domain || null;
      d3.select(legendEl).selectAll(".legend-item")
        .classed("active", x => x === legendState.active);

      revealing = d.reveal === "time" && direction !== "up";
      upto = revealing ? -Infinity : Infinity;

      const wants = d.focus || "none";
      focus = "none";
      pending = "none";
      render();
      if (wants !== "none") {
        if (revealing) pending = wants;
        else zoomIn = setTimeout(() => { focus = wants; render(); }, 700);
      }
    },

    onProgress(i, progress) {
      if (!revealing || !word) return;
      const t = Math.min(1, progress / 0.66);
      const next = t >= 1 ? Infinity : 900 + t * (2000 - 900);
      if (next === upto) return;
      upto = Math.max(upto, next);
      applyReveal();
      if (upto === Infinity && pending !== "none") {
        const wants = pending;
        pending = "none";
        clearTimeout(zoomIn);
        zoomIn = setTimeout(() => { focus = wants; render(); }, 500);
      }
    },

    onResize() {
      if (word) render();
    }
  };
});
