/* ============================================================
   reveal — a word in the prose that opens a note under it
   ------------------------------------------------------------
   opening up extra info about the data collection / methods
   ============================================================ */

(function () {
  const buttons = document.querySelectorAll("button.reveal[aria-controls]");
  if (!buttons.length) return;

  const owner = new Map();

  function openByHash() {
    const id = decodeURIComponent((location.hash || "").slice(1));
    const btn = id && owner.get(id);
    if (!btn) return;
    if (btn.getAttribute("aria-expanded") !== "true") btn.click();
    document.getElementById(id).scrollIntoView({ block: "center" });
  }

  buttons.forEach(btn => {
    const note = document.getElementById(btn.getAttribute("aria-controls"));
    if (!note) { btn.replaceWith(...btn.childNodes); return; }

    note.hidden = false;
    note.classList.add("is-shut");
    btn.hidden = false;

    owner.set(note.id, btn);

    function setOpen(open) {
      btn.setAttribute("aria-expanded", String(open));
      note.classList.toggle("is-shut", !open);
    }

    btn.addEventListener("click", () => {
      setOpen(btn.getAttribute("aria-expanded") !== "true");
    });

    const shut = document.createElement("button");
    shut.type = "button";
    shut.className = "sidenote__close";
    shut.textContent = "Close";
    note.appendChild(shut);
    shut.addEventListener("click", () => {
      setOpen(false);
      btn.focus({ preventScroll: true });
      btn.scrollIntoView({ block: "center" });
    });
  });

  window.addEventListener("hashchange", openByHash);
  openByHash();
})();
