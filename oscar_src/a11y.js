// Accessibilité transverse : fenêtres modales, infobulles d'aide et tableaux.
(() => {
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  // --- Fenêtres modales : Échap, fond inerte, focus rendu à l'élément d'origine ---
  const shell = document.querySelector(".app-shell");
  const closeButtons = { "invoice-modal": "close-modal", "confirm-modal": "confirm-cancel", "archive-modal": "archive-close" };
  const stack = [];
  const openers = new Map();
  let currentFocus = null;
  let previousFocus = null;

  document.addEventListener("focusin", (event) => {
    if (event.target === currentFocus) return;
    previousFocus = currentFocus;
    currentFocus = event.target;
  });

  function syncModals() {
    const top = stack[stack.length - 1];
    if (shell) shell.inert = stack.length > 0;
    stack.forEach((backdrop) => { backdrop.inert = backdrop !== top; });
  }

  function syncModal(backdrop) {
    const isOpen = backdrop.classList.contains("open");
    const index = stack.indexOf(backdrop);
    if (isOpen && index < 0) {
      openers.set(backdrop, backdrop.contains(currentFocus) ? previousFocus : currentFocus);
      stack.push(backdrop);
      syncModals();
      if (!backdrop.contains(document.activeElement)) backdrop.querySelector(FOCUSABLE)?.focus();
    } else if (!isOpen && index >= 0) {
      stack.splice(index, 1);
      backdrop.inert = false;
      syncModals();
      const opener = openers.get(backdrop);
      openers.delete(backdrop);
      const target = opener?.isConnected ? opener : document.querySelector(".screen.active h1");
      target?.focus();
    }
  }

  const modalObserver = new MutationObserver((mutations) => mutations.forEach((mutation) => syncModal(mutation.target)));
  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    modalObserver.observe(backdrop, { attributes: true, attributeFilter: ["class"] });
  });

  // --- Infobulles d'aide (bouton « ? ») ---
  let helpCount = 0;
  const closeTip = (wrap) => wrap.classList.remove("open");
  const openTip = (wrap) => {
    document.querySelectorAll(".help-wrap.open").forEach((other) => { if (other !== wrap) closeTip(other); });
    const tip = wrap.querySelector(".help-tip");
    tip.classList.remove("align-right");
    wrap.classList.add("open");
    if (tip.getBoundingClientRect().right > window.innerWidth - 8) tip.classList.add("align-right");
  };

  window.createHelpTip = (text, label) => {
    const id = `help-tip-${++helpCount}`;
    const wrap = document.createElement("span");
    wrap.className = "help-wrap";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "help";
    button.textContent = "?";
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-describedby", id);
    const tip = document.createElement("span");
    tip.className = "help-tip";
    tip.id = id;
    tip.setAttribute("role", "tooltip");
    tip.textContent = text;
    wrap.append(button, tip);
    return wrap;
  };

  // Les boutons d'aide écrits dans le HTML sont sortis de leur <label> et reliés à une vraie infobulle.
  document.querySelectorAll("button.help[data-tip]").forEach((button) => {
    const wrap = window.createHelpTip(button.dataset.tip, button.getAttribute("aria-label") || "Aide");
    const label = button.closest("label");
    if (!label) { button.replaceWith(wrap); return; }
    button.remove();
    const row = document.createElement("div");
    row.className = "label-row";
    label.parentNode.insertBefore(row, label);
    row.append(label, wrap);
  });

  document.addEventListener("mouseover", (event) => {
    const wrap = event.target.closest?.(".help-wrap");
    if (wrap && !wrap.dataset.dismissed) openTip(wrap);
  });
  document.addEventListener("mouseout", (event) => {
    const wrap = event.target.closest?.(".help-wrap");
    if (!wrap || wrap.contains(event.relatedTarget)) return;
    delete wrap.dataset.dismissed;
    if (!wrap.contains(document.activeElement)) closeTip(wrap);
  });
  document.addEventListener("focusin", (event) => {
    const wrap = event.target.closest?.(".help-wrap");
    if (wrap) openTip(wrap);
  });
  document.addEventListener("focusout", (event) => {
    const wrap = event.target.closest?.(".help-wrap");
    if (wrap && !wrap.contains(event.relatedTarget)) closeTip(wrap);
  });

  // --- Touche Échap : infobulle d'abord, puis fenêtre modale la plus haute ---
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const tips = document.querySelectorAll(".help-wrap.open");
    if (tips.length > 0) {
      tips.forEach((wrap) => { closeTip(wrap); wrap.dataset.dismissed = "1"; });
      event.preventDefault();
      return;
    }
    const top = stack[stack.length - 1];
    const closer = top && document.getElementById(closeButtons[top.id]);
    if (closer) {
      event.preventDefault();
      closer.click();
    }
  });

  // --- Tableaux : en-têtes de colonnes et nom accessible ---
  let headingCount = 0;
  function headingFor(table) {
    const wrap = table.closest(".table-wrap") || table;
    for (let sibling = wrap.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
      const headings = sibling.matches("h2, h3, h4") ? [sibling] : sibling.querySelectorAll("h2, h3, h4");
      if (headings.length > 0) return headings[headings.length - 1];
    }
    const section = table.closest("section[aria-labelledby]");
    if (section) return document.getElementById(section.getAttribute("aria-labelledby"));
    return table.closest(".screen, .modal")?.querySelector("h1, h2") ?? null;
  }

  function enhanceTable(table) {
    table.dataset.a11y = "1";
    table.querySelectorAll("thead th").forEach((th) => {
      if (!th.hasAttribute("scope")) th.setAttribute("scope", "col");
      if (th.textContent.trim() === "" && th.children.length === 0) {
        const hidden = document.createElement("span");
        hidden.className = "sr-only";
        hidden.textContent = "Actions";
        th.appendChild(hidden);
      }
    });
    if (table.hasAttribute("aria-label") || table.hasAttribute("aria-labelledby") || table.querySelector("caption")) return;
    const heading = headingFor(table);
    if (!heading) return;
    if (!heading.id) heading.id = `a11y-heading-${++headingCount}`;
    table.setAttribute("aria-labelledby", heading.id);
  }

  let tablesQueued = false;
  function enhanceTables() {
    tablesQueued = false;
    document.querySelectorAll("table:not([data-a11y])").forEach(enhanceTable);
  }
  new MutationObserver(() => {
    if (tablesQueued) return;
    tablesQueued = true;
    requestAnimationFrame(enhanceTables);
  }).observe(document.body, { childList: true, subtree: true });
  enhanceTables();
})();
