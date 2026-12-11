const outils = (() => {
  const byId = (id) => document.getElementById(id);
  const pesPageUrl = "https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/dematerialisation-des-comptes-locaux-et-open-data/dematerialisation-comptable-et-budgetaire/le-protocole-dechange-standard-pes";
  const cfuPageUrl = "https://adullact.net/projects/cfu/";
  const cfuFormatVersion = "118";
  const cfuSeenKey = "asa-cfu-derniere-version-vue";
  let pesVersion = "";

  const compareVersions = (a, b) => {
    const left = String(a).split(".").map(Number);
    const right = String(b).split(".").map(Number);
    for (let index = 0; index < Math.max(left.length, right.length); index++) {
      const difference = (left[index] || 0) - (right[index] || 0);
      if (difference) return difference > 0 ? 1 : -1;
    }
    return 0;
  };

  function showStatus(id, message, className, url) {
    const node = byId(id);
    node.className = `update-status${className ? ` ${className}` : ""}`;
    node.textContent = `${message} `;
    if (url) {
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Ouvrir la page du site";
      node.appendChild(link);
    }
  }

  async function checkUpdate(target, button, statusId, handle) {
    button.disabled = true;
    showStatus(statusId, "Recherche en cours…");
    try {
      const response = await fetch(`/api/maj?cible=${target}`);
      handle(await response.json());
    } catch {
      showStatus(statusId, "Vérification impossible : OSCAR n’a pas pu interroger le site.", "", target === "pes" ? pesPageUrl : cfuPageUrl);
    }
    button.disabled = false;
  }

  function handlePes(result) {
    if (!result.ok) {
      showStatus("pes-update-status", result.message || "Vérification impossible.", "", pesPageUrl);
      return;
    }
    const order = pesVersion ? compareVersions(result.latest, pesVersion) : 1;
    if (order > 0) showStatus("pes-update-status", `Une version plus récente existe : ${result.latest} (vous utilisez ${pesVersion || "une version inconnue"}). Téléchargez le schéma XSD sur le site, puis placez le dossier « schema_pes_${result.latest.replace(".", "_")} » à côté de OSCAR.exe : OSCAR utilisera la version la plus récente après son redémarrage.`, "available", pesPageUrl);
    else showStatus("pes-update-status", `Votre version ${pesVersion} est à jour (dernière version publiée : ${result.latest}).`, "current");
  }

  // La numérotation publiée sur le site (1.0.x) n'est pas celle du format utilisé (118) : on signale donc une nouvelle publication depuis la dernière vérification.
  function handleCfu(result) {
    if (result.blocked) {
      showStatus("cfu-update-status", "Le site adullact.net refuse les vérifications automatiques (protection anti-robot) : la recherche doit se faire à la main.", "", cfuPageUrl);
      return;
    }
    if (!result.ok) {
      showStatus("cfu-update-status", result.message || "Vérification impossible.", "", cfuPageUrl);
      return;
    }
    let seen = "";
    try { seen = localStorage.getItem(cfuSeenKey) || ""; } catch { }
    try { localStorage.setItem(cfuSeenKey, result.latest); } catch { }
    if (!seen) showStatus("cfu-update-status", `Dernière publication « XSD » trouvée sur le site : ${result.latest}. Ce numéro est mémorisé : à la prochaine recherche, OSCAR signalera toute publication plus récente.`, "", cfuPageUrl);
    else if (compareVersions(result.latest, seen) > 0) showStatus("cfu-update-status", `Une publication plus récente existe : ${result.latest} (dernière publication vue : ${seen}). Vérifiez avec le comptable si elle concerne le format utilisé par OSCAR (${cfuFormatVersion}).`, "available", cfuPageUrl);
    else showStatus("cfu-update-status", `Aucune publication plus récente que ${seen} (dernière publication : ${result.latest}).`, "current");
  }

  async function loadVersions() {
    byId("cfu-version").textContent = `V${cfuFormatVersion} (schéma budgétaire, balise VersionSchema ${cfuFormatVersion})`;
    try {
      pesVersion = (await (await fetch("/api/versions")).json()).pes || "";
    } catch {
      pesVersion = "";
    }
    byId("pes-version").textContent = pesVersion || "non détectée (dossier schema_pes_x_xx absent)";
  }

  async function validateXsd(xml, schema) {
    if (schema !== "budgetaire") throw new Error("Type de schéma XSD inconnu.");
    let response;
    try {
      response = await fetch(`/api/valider-cfu?schema=${schema}`, {
        method: "POST",
        headers: { "Content-Type": "application/xml" },
        body: xml,
      });
    } catch {
      throw new Error("Le service local de validation XSD n’est pas joignable.");
    }
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error(`Réponse du validateur illisible (HTTP ${response.status}).`);
    }
    if (!result || typeof result !== "object") throw new Error("Réponse du validateur XSD invalide.");
    const errors = Array.isArray(result.errors) ? result.errors : [];
    if (!response.ok || result.ok !== true) {
      throw new Error(errors.join(" ") || `Validation XSD 1.0.21 impossible (HTTP ${response.status}).`);
    }
    return result;
  }

  // --- Réinitialisation sélective ---
  const groups = [
    { id: "operations", yearAware: true, label: "Dépenses, mandats, bordereaux et pièces jointes", help: "Éléments liés, supprimés ensemble." },
    { id: "historique", yearAware: true, label: "Historique et bordereaux historisés", help: "" },
    { id: "recettes", yearAware: true, label: "Recettes du suivi budget annuel", help: "" },
    { id: "brouillons", yearAware: true, label: "Brouillons du CFU et du budget (BP)", help: "" },
    { id: "tiers", yearAware: false, label: "Fournisseurs et bénéficiaires mémorisés", help: "" },
    { id: "parametres", yearAware: false, label: "Paramètres du dossier, du flux PES V2 et membres du bureau", help: "Retour aux valeurs d’origine." },
  ];
  const selected = new Set();

  const yearOfInvoice = (invoice) => (invoice.date || invoice.createdAt || "").slice(0, 4);
  const yearOfBoard = (board) => (/^\d{2}\/\d{2}\/(\d{4})$/.exec(board.date || "") || [])[1] || "";
  const yearOfIso = (iso) => (iso ? String(new Date(iso).getFullYear()) : "");

  function operationScope(year) {
    const invoiceIds = new Set();
    const mandateIds = new Set();
    const boardIds = new Set();
    if (!year) {
      invoices.forEach((item) => invoiceIds.add(item.id));
      mandates.forEach((item) => mandateIds.add(item.id));
      bordereaux.forEach((item) => boardIds.add(item.id));
      return { invoiceIds, mandateIds, boardIds, extra: 0 };
    }
    invoices.filter((item) => yearOfInvoice(item) === year).forEach((item) => invoiceIds.add(item.id));
    bordereaux.filter((item) => yearOfBoard(item) === year).forEach((item) => boardIds.add(item.id));
    const direct = invoiceIds.size + boardIds.size;
    let changed = true;
    while (changed) {
      changed = false;
      mandates.forEach((mandate) => {
        const linked = mandate.invoiceIds.some((id) => invoiceIds.has(id)) || (mandate.bordereauId && boardIds.has(mandate.bordereauId)) || mandateIds.has(mandate.id);
        if (!linked) return;
        if (!mandateIds.has(mandate.id)) { mandateIds.add(mandate.id); changed = true; }
        mandate.invoiceIds.forEach((id) => { if (!invoiceIds.has(id)) { invoiceIds.add(id); changed = true; } });
        if (mandate.bordereauId && !boardIds.has(mandate.bordereauId)) { boardIds.add(mandate.bordereauId); changed = true; }
      });
      bordereaux.forEach((board) => {
        if (boardIds.has(board.id) || !board.mandateIds.some((id) => mandateIds.has(id))) return;
        boardIds.add(board.id);
        changed = true;
      });
      bordereaux.filter((board) => boardIds.has(board.id)).forEach((board) => board.mandateIds.forEach((id) => { if (!mandateIds.has(id)) { mandateIds.add(id); changed = true; } }));
    }
    return { invoiceIds, mandateIds, boardIds, extra: invoiceIds.size + boardIds.size - direct };
  }

  async function readArchives() {
    try { return (await withStore("archives", "readonly", (store) => store.getAll())) || []; } catch { return []; }
  }

  function readJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
  }

  async function describe(year) {
    const scope = operationScope(year);
    const archives = await readArchives();
    const inYear = (value) => !year || value === year;
    const drafts = [["asa-cfu-ordonnateur-v1"], ["asa-bp-v1"]].reduce((sum, [key]) => {
      const saved = readJson(key);
      return sum + Object.keys(saved?.drafts || {}).filter((name) => inYear(name)).length;
    }, 0);
    return {
      operations: { count: `${scope.invoiceIds.size} pièce(s), ${scope.mandateIds.size} mandat(s), ${scope.boardIds.size} bordereau(x)`, empty: !scope.invoiceIds.size && !scope.mandateIds.size && !scope.boardIds.size, note: scope.extra ? `${scope.extra} élément(s) d’autres années sont liés et seront aussi supprimés.` : "" },
      historique: { count: `${journal.filter((item) => inYear(yearOfIso(item.at))).length} opération(s), ${archives.filter((item) => inYear(yearOfIso(item.at))).length} archive(s)`, empty: false },
      recettes: { count: `${receipts.filter((item) => inYear((item.date || "").slice(0, 4))).length} recette(s)`, empty: false },
      brouillons: { count: `${drafts} brouillon(s)`, empty: false },
      tiers: { count: `${Object.keys(readJson(beneficiariesStorageKey) || {}).length + Object.keys(readJson(customSupplierStorageKey) || {}).length} fiche(s)`, empty: false },
      parametres: { count: "", empty: false },
      scope,
      archives,
    };
  }

  async function refreshReset() {
    const year = byId("reset-year").value;
    const info = await describe(year);
    const box = byId("reset-options");
    box.replaceChildren();
    groups.forEach((group) => {
      const label = document.createElement("label");
      label.className = "check-row";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = selected.has(group.id);
      input.addEventListener("change", () => {
        if (input.checked) selected.add(group.id); else selected.delete(group.id);
        updateResetState();
      });
      const text = document.createElement("span");
      const strong = document.createElement("strong");
      strong.textContent = group.label;
      text.append(strong);
      const details = [info[group.id].count, group.yearAware || !year ? "" : "(toutes années)", group.help, info[group.id].note].filter(Boolean).join(" · ");
      if (details) text.append(document.createElement("br"), document.createTextNode(details));
      label.append(input, text);
      box.appendChild(label);
    });
    updateResetState();
  }

  function updateResetState() {
    const confirmed = byId("reset-confirm").value.trim().toUpperCase() === "REINITIALISER";
    byId("reset-run").disabled = !selected.size || !confirmed;
    const year = byId("reset-year").value;
    byId("reset-summary").textContent = selected.size
      ? `Sélection : ${groups.filter((group) => selected.has(group.id)).map((group) => group.label.split(",")[0].toLocaleLowerCase("fr-FR")).join(" ; ")} — ${year ? `année ${year}` : "toutes les années"} (sauf mention contraire).`
      : "Cochez ce que vous souhaitez supprimer.";
  }

  async function fillResetYears() {
    const years = new Set();
    invoices.forEach((item) => years.add(yearOfInvoice(item)));
    bordereaux.forEach((item) => years.add(yearOfBoard(item)));
    journal.forEach((item) => years.add(yearOfIso(item.at)));
    receipts.forEach((item) => years.add((item.date || "").slice(0, 4)));
    (await readArchives()).forEach((item) => years.add(yearOfIso(item.at)));
    const list = [...years].filter((value) => /^\d{4}$/.test(value)).sort((a, b) => b.localeCompare(a));
    const select = byId("reset-year");
    const previous = select.value;
    select.replaceChildren(new Option("Toutes les années", ""), ...list.map((value) => new Option(value, value)));
    select.value = list.includes(previous) ? previous : "";
  }

  async function downloadBackup(info) {
    const backup = {
      sauvegardeDu: new Date().toISOString(),
      remarque: "Sauvegarde OSCAR sans les pièces jointes.",
      dossier: readDossierSettings(),
      parametresPes: readPesConfig(),
      membresBureau: readJson(bureauStorageKey),
      pieces: invoices.map(({ file, files, filename, ...data }) => ({ ...data, justificatifs: (files || []).map((item) => item.name) })),
      mandats: mandates,
      bordereaux,
      journal,
      recettes: receipts,
      archives: info.archives.map(({ files, pesXml, ...data }) => data),
      tiers: { personnalises: readJson(customSupplierStorageKey), beneficiaires: readJson(beneficiariesStorageKey) },
      brouillons: { cfu: readJson("asa-cfu-ordonnateur-v1"), bp: readJson("asa-bp-v1") },
    };
    const link = document.createElement("a");
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json;charset=utf-8" }));
    link.href = url;
    link.download = `sauvegarde_OSCAR_${isoDate(new Date())}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function filterDrafts(key, year) {
    const saved = readJson(key);
    if (!saved?.drafts) return;
    if (!year) localStorage.removeItem(key);
    else {
      delete saved.drafts[year];
      localStorage.setItem(key, JSON.stringify(saved));
    }
  }

  async function runReset() {
    const year = byId("reset-year").value;
    const info = await describe(year);
    const chosen = groups.filter((group) => selected.has(group.id));
    const message = `Seront supprimés (${year ? `année ${year}` : "toutes les années"}) :\n${chosen.map((group) => `• ${group.label}${info[group.id].count ? ` : ${info[group.id].count}` : ""}`).join("\n")}\n\nCette action est définitive.`;
    if (!await askConfirm("Réinitialiser la base OSCAR", message, "Supprimer définitivement")) return;
    byId("reset-run").disabled = true;
    try {
      if (byId("reset-backup").checked) await downloadBackup(info);
      const inYear = (value) => !year || value === year;
      if (selected.has("operations")) {
        const { invoiceIds, mandateIds, boardIds } = info.scope;
        invoices.splice(0, invoices.length, ...invoices.filter((item) => !invoiceIds.has(item.id)));
        mandates.splice(0, mandates.length, ...mandates.filter((item) => !mandateIds.has(item.id)));
        bordereaux.splice(0, bordereaux.length, ...bordereaux.filter((item) => !boardIds.has(item.id)));
        activeBordereauId = null;
        editingBordereauId = null;
        editingMandateId = null;
      }
      if (selected.has("historique")) {
        journal.splice(0, journal.length, ...journal.filter((item) => !inYear(yearOfIso(item.at))));
        const doomed = info.archives.filter((item) => inYear(yearOfIso(item.at)));
        await withStore("archives", "readwrite", (store) => doomed.forEach((item) => store.delete(item.id)));
      }
      if (selected.has("recettes")) receipts.splice(0, receipts.length, ...receipts.filter((item) => !inYear((item.date || "").slice(0, 4))));
      if (selected.has("brouillons")) {
        filterDrafts("asa-cfu-ordonnateur-v1", year);
        filterDrafts("asa-bp-v1", year);
      }
      if (selected.has("tiers")) {
        localStorage.removeItem(beneficiariesStorageKey);
        localStorage.removeItem(customSupplierStorageKey);
        localStorage.removeItem(deletedSuppliersStorageKey);
      }
      if (selected.has("parametres")) {
        localStorage.removeItem(pesConfigKey);
        localStorage.removeItem(bureauStorageKey);
        Object.values(dossierFieldIds).forEach((id) => { byId(id).value = byId(id).defaultValue; });
      }
      stateReady = true;
      await flushState();
      sessionStorage.setItem("oscar-reinit", "Réinitialisation effectuée.");
      location.reload();
    } catch (error) {
      showToast(`Réinitialisation interrompue : ${error.message}`);
      byId("reset-run").disabled = false;
    }
  }

  async function quit() {
    if (!await askConfirm("Fermer OSCAR", "Vos données sont enregistrées automatiquement sur cet appareil. Fermer l’application ?", "Fermer OSCAR")) return;
    try { await flushState(); } catch { }
    try { await fetch("/api/quitter", { method: "POST" }); } catch { }
    document.title = "OSCAR est fermé";
    document.body.innerHTML = '<div role="status" style="display:grid;place-items:center;min-height:100vh;font-family:Segoe UI,sans-serif;color:#022a57;text-align:center"><div><h1 style="font-family:Georgia,serif">OSCAR est fermé</h1><p>Vous pouvez fermer cette fenêtre.</p></div></div>';
    window.close();
  }

  byId("quit-app").addEventListener("click", quit);

  let tab = "dossier";
  function showTab(name) {
    tab = name;
    document.querySelectorAll("[data-settings-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.settingsPanel !== name));
    document.querySelectorAll("[data-settings-tab]").forEach((button) => button.setAttribute("aria-current", button.dataset.settingsTab === name ? "step" : "false"));
  }
  document.querySelectorAll("[data-settings-tab]").forEach((button) => button.addEventListener("click", () => showTab(button.dataset.settingsTab)));
  showTab(tab);
  document.querySelectorAll('#screen-summary [data-screen="settings"]').forEach((button) => button.addEventListener("click", () => showTab("pes")));
  byId("check-pes-update").addEventListener("click", () => checkUpdate("pes", byId("check-pes-update"), "pes-update-status", handlePes));
  byId("check-cfu-update").addEventListener("click", () => checkUpdate("cfu", byId("check-cfu-update"), "cfu-update-status", handleCfu));
  byId("reset-year").addEventListener("change", refreshReset);
  byId("reset-confirm").addEventListener("input", updateResetState);
  byId("reset-run").addEventListener("click", runReset);

  const pendingMessage = sessionStorage.getItem("oscar-reinit");
  if (pendingMessage) {
    sessionStorage.removeItem("oscar-reinit");
    setTimeout(() => showToast(pendingMessage), 800);
  }

  return {
    async open() {
      loadVersions();
      byId("reset-confirm").value = "";
      await fillResetYears();
      await refreshReset();
    },
    validateXsd,
  };
})();

// Liste déroulante « Imputation M57 » : comptes de classe 6 (charges) et 7 (produits) du plan de comptes M57 abrégé (m57-imputations.js).
(() => {
  const list = document.createElement("datalist");
  list.id = "m57-imputations";
  m57Imputations.forEach(([code, label]) => {
    const option = document.createElement("option");
    option.value = code;
    option.label = label;
    list.appendChild(option);
  });
  document.body.appendChild(list);
  ["supplier-nature", "ben-nature"].forEach((id) => document.getElementById(id).setAttribute("list", list.id));
})();
