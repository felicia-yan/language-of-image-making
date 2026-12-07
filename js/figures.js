/* ============================================================
   figures.js — inline figure mounting + shared helpers
   ============================================================ */

(function () {
  "use strict";

  /* ---------- shared data cache ---------- */
  const cache = new Map();
  function data(path) {
    if (!cache.has(path)) {
      cache.set(path, fetch("data/" + path, { cache: "no-cache" }).then(r => {
        if (!r.ok) throw new Error("could not load data/" + path);
        return r.json();
      }));
    }
    return cache.get(path);
  }

  /* ---------- category colors ---------- */
  const DOMAIN_LABEL = {
    arts:    "Visual media",
    stage:   "Entertainment & games",
    science: "Science & technology",
    language: "Written language",
    society: "Society",
    trade:   "Trade & money",
    body:    "Body & environment",
    other:   "General & abstract"
  };
  const css = getComputedStyle(document.documentElement);
  function color(domain) {
    const v = css.getPropertyValue("--cat-" + domain).trim();
    return v || css.getPropertyValue("--cat-null").trim() || "#e9e9e9";
  }
  function fmtYear(y) {
    if (y < 1150) return "Old English";
    return String(y);
  }

  /* ---------- tooltip ---------- */
  function tooltip(container) {
    const node = document.createElement("div");
    node.className = "tip";
    node.setAttribute("role", "status");
    container.appendChild(node);
    return {
      node,
      show(html, x, y) {
        node.innerHTML = html;
        node.classList.add("is-on");

        const pad = 12;
        const w = container.clientWidth;
        let left = x + pad;

        if (left + node.offsetWidth > w) left = x - pad - node.offsetWidth;
        node.style.left = Math.max(0, left) + "px";
        node.style.top = (y + pad) + "px";
      },
      hide() { node.classList.remove("is-on"); }
    };
  }

  /* ---------- clickable legend ---------- */
  function legend(el, { domains, onChange }) {
    const state = { active: null };
    el.classList.add("legend");
    el.innerHTML = "";
    domains.forEach(d => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "legend__item";
      b.setAttribute("aria-pressed", "true");
      b.dataset.domain = d;
      b.innerHTML =
        '<span class="legend__swatch" style="background:' + color(d) + '"></span>' +
        '<span>' + (DOMAIN_LABEL[d] || d) + '</span>';
      b.addEventListener("click", () => {
        state.active = state.active === d ? null : d;
        el.querySelectorAll(".legend__item").forEach(x => {
          x.setAttribute("aria-pressed",
            String(state.active === null || x.dataset.domain === state.active));
        });
        onChange && onChange(state.active);
      });
      el.appendChild(b);
    });
    return state;
  }

  window.Vis = { data, color, DOMAIN_LABEL, tooltip, legend, fmtYear };

  /* ---------- placeholder ---------- */
  function placeholder(figure, name) {
    const desc = figure.dataset.visDesc || "Visualization to come.";
    return {
      init({ el }) {
        el.innerHTML =
          '<div class="vis"><div class="vis-placeholder">' +
            '<div class="vis-placeholder__name">' + name + '</div>' +
            '<div class="vis-placeholder__desc">' + desc + '</div>' +
          '</div></div>';
      }
    };
  }

  /* ---------- mount ---------- */
  function mount(figure) {
    const name = figure.dataset.vis;
    const host = figure.querySelector("[data-host]") || figure;
    const registry = window.Scenes;
    const factory = registry && registry.has(name) ? registry.get(name) : null;
    const scene = typeof factory === "function" ? factory(figure)
                : factory || placeholder(figure, name);
    try {
      scene.init && scene.init({ el: host, figure });
    } catch (err) {
      console.error("[" + name + "]", err);
      host.innerHTML = '<div class="vis"><div class="vis-placeholder">' +
        '<div class="vis-placeholder__name">' + name + '</div>' +
        '<div class="vis-placeholder__desc">failed to render &mdash; see console</div></div></div>';
    }
    figure.__scene = scene;
    return scene;
  }

  function whenShown(fn) {
    if (!document.documentElement.classList.contains("is-gated")) { fn(); return; }
    window.addEventListener("loim:ungate", fn, { once: true });
  }

  function boot() {
    const figures = Array.from(document.querySelectorAll("[data-vis]"));
    const mounted = [];

    figures.forEach(f => mounted.push(mount(f)));

    const reveal = document.querySelectorAll("[data-reveal]");
    if (reveal.length && "IntersectionObserver" in window) {
      const io = new IntersectionObserver(entries => {
        entries.forEach(e => {
          if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
        });
      }, { rootMargin: "0px 0px -12% 0px", threshold: 0.08 });
      reveal.forEach(n => io.observe(n));
    }

    let rt;
    window.addEventListener("resize", () => {
      clearTimeout(rt);
      rt = setTimeout(() => mounted.forEach(s => s.onResize && s.onResize()), 150);
    });
  }

  const start = () => whenShown(boot);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
