/* ============================================================
   scroller.js — scrollytelling engine (scrollama)
   ============================================================ */

(function () {
  "use strict";

  const registry = new Map();

  const Scenes = {
    register(name, factory) { registry.set(name, factory); },
    get(name) { return registry.get(name); },
    has(name) { return registry.has(name); }
  };
  window.Scenes = Scenes;

  /* ---------- placeholder scene ---------- */
  function placeholderScene(section) {
    const name = section.dataset.scene || "scene";
    const desc = section.dataset.sceneDesc || "Visualization to come.";
    return {
      init({ el }) {
        el.innerHTML =
          '<div class="vis"><div class="vis-placeholder">' +
            '<div class="vis-placeholder__name">' + escapeHtml(name) + '</div>' +
            '<div class="vis-placeholder__desc">' + escapeHtml(desc) + '</div>' +
            '<div class="vis-placeholder__state" data-state>step —</div>' +
          '</div></div>';
        this.state = el.querySelector("[data-state]");
      },
      onStep(i, { total }) {
        if (this.state) this.state.textContent = "step " + (i + 1) + " / " + total;
      },
      onResize() {}
    };
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  /* ---------- per-section controller ---------- */
  function initSection(section) {
    const graphic = section.querySelector("[data-graphic]") || section;
    const steps = Array.from(section.querySelectorAll(".step"));
    if (!steps.length) return null;

    const name = section.dataset.scene;
    let owned = null;

    if (name) {
      const factory = registry.get(name);
      owned = typeof factory === "function" ? factory(section)
            : (factory || placeholderScene(section));
      if (typeof owned.init === "function") {
        owned.init({ el: graphic, section, steps });
      }
    }

    function scene() {
      if (owned) return owned;
      const fig = graphic.querySelector("[data-vis]");
      return (fig && fig.__scene) || null;
    }

    let current = -1;

    function activate(i, direction) {
      const s = scene();
      steps.forEach((n, j) => n.classList.toggle("is-active", j === i));
      section.dataset.activeStep = String(i);
      current = i;
      if (s && typeof s.onStep === "function") {
        s.onStep(i, {
          direction: direction || "down",
          total: steps.length,
          step: steps[i],
          data: steps[i] ? steps[i].dataset : {}
        });
      }
    }

    const OFFSET = 0.6;

    const scroller = scrollama();
    scroller
      .setup({
        step: steps,
        offset: OFFSET,
        progress: true,
        threshold: 4
      })
      .onStepEnter(({ index, direction }) => activate(index, direction))
      .onStepProgress(({ index, progress }) => {
        const s = scene();
        if (s && typeof s.onProgress === "function") {
          s.onProgress(index, progress, { step: steps[index] });
        }
      })
      .onStepExit(({ index, direction }) => {
        if (index === 0 && direction === "up") activate(0, "up");
      });

    activate(0, "down");
    let tries = 0;
    const settle = setInterval(() => {
      scroller.resize();
      if (scene() || ++tries > 40) {
        clearInterval(settle);
        if (scene()) activate(current < 0 ? 0 : current, "down");
      }
    }, 100);
    window.addEventListener("load", () => scroller.resize());

    [400, 1200, 2500].forEach(t => setTimeout(() => scroller.resize(), t));

    let tick = 0;
    function syncFromScroll() {
      tick = 0;
      const line = window.innerHeight * OFFSET;
      let want = -1;
      for (let j = 0; j < steps.length; j++) {
        if (steps[j].getBoundingClientRect().top <= line) want = j;
      }
      if (want >= 0 && want !== current) {
        activate(want, want > current ? "down" : "up");
      }
    }
    window.addEventListener("scroll", () => {
      if (!tick) tick = requestAnimationFrame(syncFromScroll);
    }, { passive: true });

    return { scroller, owned, resize() { scroller.resize(); } };
  }

  function whenShown(fn) {
    if (!document.documentElement.classList.contains("is-gated")) { fn(); return; }
    window.addEventListener("loim:ungate", fn, { once: true });
  }

  function whenMeasured(fn, tries) {
    const steps = document.querySelectorAll(".scrolly .step");
    const ready = !steps.length ||
      Array.prototype.every.call(steps, n => n.offsetHeight > 0);
    if (ready || (tries || 0) > 40) fn();
    else setTimeout(() => whenMeasured(fn, (tries || 0) + 1), 50);
  }

  /* ---------- boot ---------- */
  function boot() {
    if (typeof scrollama !== "function") {
      console.error("scrollama failed to load; sticky sections will not step");
      return;
    }
    const sections = Array.from(document.querySelectorAll(".scrolly"))
      .map(initSection).filter(Boolean);

    let rt;
    window.addEventListener("resize", () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        sections.forEach(s => {
          s.resize();
          if (s.owned && typeof s.owned.onResize === "function") s.owned.onResize();
        });
      }, 150);
    });

    document.addEventListener("click", e => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const target = document.getElementById(a.getAttribute("href").slice(1));
      if (!target) return;
      let d = target.closest("details");
      while (d) { d.open = true; d = d.parentElement.closest("details"); }
    });

    const bar = document.getElementById("progress");
    if (bar) {
      const update = () => {
        const h = document.documentElement.scrollHeight - window.innerHeight;
        bar.style.width = (h > 0 ? (window.scrollY / h) * 100 : 0) + "%";
      };
      window.addEventListener("scroll", update, { passive: true });
      window.addEventListener("resize", update);
      update();
    }
  }

  function start() { whenShown(() => whenMeasured(boot)); }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
