const historique = (() => {
  const byId = (id) => document.getElementById(id);
  const typeLabel = { depense: "dépense", mandat: "mandat", bordereau: "bordereau" };
  const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });
  const dayFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" });
  let archives = [];
  let current = null;
  let objectUrls = [];

  const cell = (row, text, className) => {
    const node = row.insertCell();
    node.textContent = text ?? "";
    if (className) node.className = className;
    return node;
  };
  const when = (entry) => (entry.approx ? `≈ ${dayFormat.format(new Date(entry.at))}` : dateFormat.format(new Date(entry.at)));
  const latestArchive = (bordereauId) => archives.find((archive) => archive.bordereauId === bordereauId);

  async function loadArchives() {
    try {
      archives = (await withStore("archives", "readonly", (store) => store.getAll())) || [];
      archives.sort((a, b) => b.at.localeCompare(a.at));
    } catch {
      archives = [];
    }
  }

  // Les numéros affichés viennent des données actuelles quand elles existent encore, sinon de l'entrée du journal.
  function references(entry) {
    let mandate = entry.mandateId ? mandates.find((item) => item.id === entry.mandateId) : null;
    if (!mandate && entry.invoiceId) mandate = mandates.find((item) => item.invoiceIds.includes(entry.invoiceId));
    let board = entry.bordereauId ? bordereaux.find((item) => item.id === entry.bordereauId) : null;
    if (!board && mandate?.bordereauId) board = bordereaux.find((item) => item.id === mandate.bordereauId);
    const mandateNumbers = entry.mandateNumbers?.length ? entry.mandateNumbers : [mandate ? mandateNumber(mandate) : entry.mandateNumber].filter((value) => value !== undefined && value !== null);
    const boardNumber = board ? (board.num ?? board.id) : entry.bordereauNumber;
    return { mandateNumbers, boardNumber, boardId: board?.id ?? entry.bordereauId };
  }

  async function deleteEntry({ entry, refs }) {
    const label = [typeLabel[entry.type], entry.action, entry.reference || entry.supplier, refs.mandateNumbers.length ? `mandat ${refs.mandateNumbers.join(", ")}` : "", refs.boardNumber != null && entry.type === "bordereau" ? `bordereau n° ${refs.boardNumber}` : ""].filter(Boolean).join(" · ");
    if (!await askConfirm("Supprimer la ligne de l’historique", `Supprimer définitivement cette ligne (${label}, ${when(entry)}) de la base ? Cette action est irréversible. Les dépenses, mandats et bordereaux eux-mêmes ne sont pas modifiés.`)) return;
    const index = journal.findIndex((item) => item.id === entry.id);
    if (index === -1) return;
    journal.splice(index, 1);
    saveState();
    fillYearFilter();
    renderYears();
    showToast("Ligne supprimée de l’historique.");
  }

  async function deleteArchive(archive) {
    if (!await askConfirm("Supprimer l’archive", `Supprimer définitivement l’archive du bordereau n° ${archive.bordereauNumber} historisée le ${dateFormat.format(new Date(archive.at))} ? Cette action est irréversible. Le bordereau, ses mandats et ses pièces actuels ne sont pas modifiés.`)) return;
    await withStore("archives", "readwrite", (store) => store.delete(archive.id));
    logOperation({ type: "bordereau", action: "Suppression de l’archive", bordereauId: archive.bordereauId, bordereauNumber: archive.bordereauNumber, amount: archive.bordereau.amount });
    saveState();
    await open();
  }

  function renderYears() {
    const yearFilter = byId("history-year-filter").value;
    const typeFilter = byId("history-type-filter").value;
    const query = byId("history-search").value.trim().toLocaleLowerCase("fr-FR");
    const rows = journal.map((entry) => ({ entry, year: new Date(entry.at).getFullYear(), refs: references(entry) }))
      .filter(({ entry, year, refs }) => (!yearFilter || String(year) === yearFilter) && (!typeFilter || entry.type === typeFilter)
        && (!query || [entry.supplier, entry.reference, entry.detail, entry.action, ...refs.mandateNumbers, refs.boardNumber].filter((value) => value !== undefined && value !== null).join(" ").toLocaleLowerCase("fr-FR").includes(query)))
      .sort((a, b) => b.entry.at.localeCompare(a.entry.at));
    const dash = (value) => value || "—";
    const amountOf = (entry) => (typeof entry.amount === "number" ? money.format(entry.amount) : "");
    const blocks = {
      depense: (row, { entry, refs }) => {
        cell(row, entry.action);
        cell(row, dash([entry.reference, entry.supplier, entry.detail].filter(Boolean).join(" · ")));
        cell(row, dash(refs.mandateNumbers.join(", ")));
        cell(row, refs.boardNumber ?? "—");
        cell(row, amountOf(entry), "amount");
      },
      mandat: (row, { entry, refs }) => {
        cell(row, entry.action);
        cell(row, dash(refs.mandateNumbers.join(", ")));
        cell(row, dash([entry.supplier, entry.reference, entry.detail].filter(Boolean).join(" · ")));
        cell(row, refs.boardNumber ?? "—");
        cell(row, amountOf(entry), "amount");
      },
      bordereau: (row, { entry, refs }) => {
        cell(row, entry.action);
        cell(row, refs.boardNumber ?? "—");
        cell(row, dash(refs.mandateNumbers.join(", ")));
        cell(row, dash(entry.detail));
        cell(row, amountOf(entry), "amount");
        const archiveCell = row.insertCell();
        const archive = entry.action !== "Suppression" ? latestArchive(refs.boardId) : null;
        if (archive) {
          const badge = document.createElement("span");
          badge.className = "badge-archive";
          badge.textContent = "Historisé";
          const open = document.createElement("button");
          open.type = "button";
          open.className = "row-action edit";
          open.textContent = "Ouvrir";
          open.addEventListener("click", () => openArchive(archive));
          archiveCell.append(badge, open);
        } else archiveCell.textContent = "—";
      },
    };
    Object.entries(blocks).forEach(([type, fill]) => {
      const section = byId(`history-block-${type}`);
      section.hidden = Boolean(typeFilter) && typeFilter !== type;
      const body = byId(`history-${type}-rows`);
      body.replaceChildren();
      const items = rows.filter(({ entry }) => entry.type === type);
      byId(`history-${type}-count`).textContent = items.length ? `${items.length} opération${items.length > 1 ? "s" : ""}` : "";
      if (!items.length) {
        const empty = cell(body.insertRow(), "Aucune opération à afficher", "dashboard-empty");
        empty.colSpan = type === "bordereau" ? 8 : 7;
        return;
      }
      items.forEach((item) => {
        const row = body.insertRow();
        cell(row, when(item.entry));
        fill(row, item);
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "row-action";
        remove.textContent = "Supprimer";
        remove.setAttribute("aria-label", `Supprimer définitivement la ligne ${typeLabel[type]} du ${when(item.entry)}`);
        remove.addEventListener("click", () => deleteEntry(item));
        const actions = row.insertCell();
        actions.className = "row-actions";
        actions.appendChild(remove);
      });
    });
    byId("history-block-archives").hidden = Boolean(typeFilter) && typeFilter !== "bordereau";
  }

  function renderArchives() {
    const body = byId("history-archive-rows");
    body.replaceChildren();
    byId("history-archive-count").textContent = archives.length ? `${archives.length} archive${archives.length > 1 ? "s" : ""}` : "";
    if (!archives.length) {
      const row = body.insertRow();
      const empty = cell(row, "Aucun bordereau historisé");
      empty.colSpan = 6;
      empty.className = "table-empty";
      return;
    }
    archives.forEach((archive) => {
      const row = body.insertRow();
      cell(row, dateFormat.format(new Date(archive.at)));
      cell(row, `N° ${archive.bordereauNumber}`);
      cell(row, String(archive.mandates.length));
      cell(row, String(archive.invoices.length));
      cell(row, money.format(archive.bordereau.amount), "amount");
      const actions = row.insertCell();
      const open = document.createElement("button");
      open.type = "button";
      open.className = "row-action edit";
      open.textContent = "Ouvrir";
      open.addEventListener("click", () => openArchive(archive));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "row-action";
      remove.textContent = "Supprimer";
      remove.setAttribute("aria-label", `Supprimer définitivement l’archive du bordereau n° ${archive.bordereauNumber}`);
      remove.addEventListener("click", () => deleteArchive(archive));
      actions.className = "row-actions";
      actions.append(open, remove);
    });
  }

  function fillYearFilter() {
    const select = byId("history-year-filter");
    const previous = select.value;
    const years = [...new Set(journal.map((entry) => new Date(entry.at).getFullYear()))].sort((a, b) => b - a);
    select.replaceChildren(new Option("Toutes les années", ""), ...years.map((year) => new Option(String(year), String(year))));
    select.value = years.map(String).includes(previous) ? previous : "";
  }

  function download(content, name, type) {
    const link = document.createElement("a");
    const url = URL.createObjectURL(new Blob([content], { type }));
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function closeArchive() {
    byId("archive-modal").classList.remove("open");
    objectUrls.forEach((url) => URL.revokeObjectURL(url));
    objectUrls = [];
    current = null;
  }

  function openArchive(archive) {
    current = archive;
    byId("archive-title").textContent = `Bordereau n° ${archive.bordereauNumber}`;
    byId("archive-subtitle").textContent = `Historisé le ${dateFormat.format(new Date(archive.at))} · exercice ${archive.exercise} · ${money.format(archive.bordereau.amount)}`;
    const body = byId("archive-body");
    body.replaceChildren();
    const mandateTitle = document.createElement("h3");
    mandateTitle.textContent = `Mandats (${archive.mandates.length})`;
    const mandateTable = document.createElement("table");
    mandateTable.innerHTML = "<thead><tr><th>N° mandat</th><th>Tiers</th><th>Imputation</th><th class=\"amount\">Montant</th></tr></thead>";
    const mandateBody = mandateTable.createTBody();
    archive.mandates.forEach((mandate) => {
      const row = mandateBody.insertRow();
      cell(row, String(mandate.num ?? "—"));
      cell(row, mandate.supplier);
      cell(row, mandate.nature || "À confirmer");
      cell(row, money.format(mandate.amount), "amount");
    });
    const invoiceTitle = document.createElement("h3");
    invoiceTitle.textContent = `Pièces rattachées (${archive.invoices.length})`;
    const invoiceTable = document.createElement("table");
    invoiceTable.innerHTML = "<thead><tr><th>Mandat</th><th>Pièce</th><th>Tiers</th><th class=\"amount\">Montant</th><th>Justificatifs</th></tr></thead>";
    const invoiceBody = invoiceTable.createTBody();
    archive.invoices.forEach((invoice) => {
      const row = invoiceBody.insertRow();
      cell(row, String(invoice.mandateNumber ?? "—"));
      cell(row, invoice.reference || invoice.id);
      cell(row, invoice.supplier);
      cell(row, money.format(invoice.amount), "amount");
      const files = archive.files.find((item) => item.invoiceId === invoice.id)?.files || [];
      const fileCell = row.insertCell();
      if (!files.length) fileCell.textContent = "Aucun";
      files.forEach((file) => {
        const link = document.createElement("a");
        const url = URL.createObjectURL(file);
        objectUrls.push(url);
        link.href = url;
        link.download = file.name;
        link.textContent = file.name;
        link.style.display = "block";
        fileCell.appendChild(link);
      });
    });
    [[mandateTitle, mandateTable], [invoiceTitle, invoiceTable]].forEach(([title, table]) => {
      const wrap = document.createElement("div");
      wrap.className = "table-wrap";
      wrap.appendChild(table);
      body.append(title, wrap);
    });
    byId("archive-modal").classList.add("open");
  }

  function summaryOf(archive) {
    return JSON.stringify({
      bordereau: archive.bordereau,
      historiseLe: archive.at,
      exercice: archive.exercise,
      fichierPes: archive.pesFileName,
      mandats: archive.mandates,
      pieces: archive.invoices.map((invoice) => ({ ...invoice, justificatifs: (archive.files.find((item) => item.invoiceId === invoice.id)?.files || []).map((file) => file.name) })),
    }, null, 2);
  }

  async function archiveBordereau() {
    const bordereau = latestBordereau();
    if (!bordereau?.pes || bordereau.pesStale) return;
    const button = byId("archive-bordereau");
    const status = byId("archive-status");
    button.disabled = true;
    try {
      const plan = buildPesPlan(bordereau, readPesConfig());
      if (plan.errors.length) throw new Error(plan.errors[0]);
      const pjContents = new Map();
      for (const pj of plan.pjs) pjContents.set(pj.id, await gzipBase64(pj.file));
      const xml = buildPesXml(plan, pjContents);
      const boardMandates = mandates.filter((mandate) => bordereau.mandateIds.includes(mandate.id));
      const boardInvoices = boardMandates.flatMap((mandate) => mandate.invoiceIds.map((id) => invoices.find((invoice) => invoice.id === id)).filter(Boolean));
      const at = new Date().toISOString();
      const record = {
        id: `A-${bordereau.id}-${Date.now()}`,
        at,
        exercise: document.getElementById("exercise").value,
        bordereauId: bordereau.id,
        bordereauNumber: bordereau.pes.idBord ?? bordereau.num ?? bordereau.id,
        bordereau: structuredClone(bordereau),
        mandates: structuredClone(boardMandates),
        invoices: boardInvoices.map(({ file, files, filename, ...data }) => structuredClone(data)),
        files: boardInvoices.map((invoice) => ({ invoiceId: invoice.id, files: [...(invoice.files || [])] })),
        pesXml: xml,
        pesFileName: plan.fileName,
      };
      await withStore("archives", "readwrite", (store) => store.put(record, record.id));
      bordereau.archivedAt = at;
      bordereau.archiveCount = (bordereau.archiveCount || 0) + 1;
      logOperation({ type: "bordereau", action: "Historisation", bordereauId: bordereau.id, bordereauNumber: record.bordereauNumber, amount: bordereau.amount, mandateNumbers: boardMandates.map((mandate) => mandateNumber(mandate)), detail: `${boardInvoices.length} pièce(s) archivée(s)` });
      saveState();
      await loadArchives();
      showToast(`Bordereau n° ${record.bordereauNumber} historisé avec ses mandats et ses pièces.`);
    } catch (error) {
      status.textContent = `Historisation impossible : ${error.message}`;
    }
    refreshArchiveButton();
  }

  function refreshArchiveButton() {
    const button = byId("archive-bordereau");
    if (!button) return;
    const bordereau = latestBordereau();
    const ready = Boolean(bordereau?.pes) && !bordereau.pesStale;
    button.disabled = !ready;
    button.title = ready ? "Conserver une copie du bordereau, de ses mandats et de ses pièces dans l’historique" : "Générez d’abord le PES du bordereau (à jour) pour pouvoir l’historiser";
    byId("archive-status").textContent = bordereau?.archivedAt ? `Dernière historisation : ${dateFormat.format(new Date(bordereau.archivedAt))} (${bordereau.archiveCount} fois).` : "";
  }

  const baseRenderSummary = renderSummary;
  renderSummary = function () {
    baseRenderSummary();
    refreshArchiveButton();
  };

  byId("archive-bordereau").addEventListener("click", archiveBordereau);
  byId("archive-close").addEventListener("click", closeArchive);
  byId("archive-xml").addEventListener("click", () => current && download(current.pesXml, current.pesFileName, "application/xml;charset=utf-8"));
  byId("archive-json").addEventListener("click", () => current && download(summaryOf(current), `bordereau_${current.bordereauNumber}_archive.json`, "application/json;charset=utf-8"));
  byId("archive-delete").addEventListener("click", async () => {
    if (!current) return;
    const target = current;
    if (!await askConfirm("Supprimer l’archive", `Supprimer l’archive du bordereau n° ${target.bordereauNumber} historisée le ${dateFormat.format(new Date(target.at))} ? Le bordereau, ses mandats et ses pièces actuels ne sont pas modifiés.`)) return;
    await withStore("archives", "readwrite", (store) => store.delete(target.id));
    logOperation({ type: "bordereau", action: "Suppression de l’archive", bordereauId: target.bordereauId, bordereauNumber: target.bordereauNumber, amount: target.bordereau.amount });
    saveState();
    closeArchive();
    await open();
  });
  ["history-year-filter", "history-type-filter"].forEach((id) => byId(id).addEventListener("change", renderYears));
  let searchTimer;
  byId("history-search").addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderYears, 200); });

  async function open() {
    await loadArchives();
    fillYearFilter();
    renderYears();
    renderArchives();
  }

  return { open, refreshArchiveButton, reload: loadArchives };
})();
