/* ============================================================
   Scene template — copy this file to build a real visualization.
   ------------------------------------------------------------
   1. Copy to js/scenes/<name>.js
   2. Uncomment and fill in
   3. Add <script src="js/scenes/<name>.js"></script> to index.html
      BEFORE js/figures.js
   4. Point a figure at it:
        <figure class="fig" data-vis="<name>" data-reveal
                data-vis-desc="what it will show">
          <div class="vis-host" data-host></div>
        </figure>

   Until a scene is registered, the figure renders the dashed
   placeholder box automatically — nothing else to change.

   Shared helpers: Vis.data / Vis.color / Vis.DOMAIN_LABEL /
   Vis.tooltip / Vis.legend / Vis.fmtYear  (see js/figures.js)
   ============================================================ */

/*
Scenes.register("my-scene", function (figure) {
  let host, svg, g;

  return {
    // Called once. `el` is the [data-host] container inside the figure.
    init({ el }) {
      host = el;
      host.innerHTML = "";
      svg = d3.select(host).append("svg").attr("width", "100%");
      g = svg.append("g");
      const tip = Vis.tooltip(host);

      Vis.data("senses.json").then(data => {
        // read options off the figure: figure.dataset.word, etc.
        render(data);
      });
    },

    // Called on debounced resize.
    onResize() {}
  };
});
*/
