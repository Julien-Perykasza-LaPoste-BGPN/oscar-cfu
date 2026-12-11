const suivi = (() => {
  const byId = (id) => document.getElementById(id);
  let editingId = null;
  let year = "";

  const dayFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" });
  const dateText = (iso) => (iso ? dayFormat.format(new Date(`${iso}T12:00:00`)) : "Date à renseigner");
  const invoiceDate = (invoice) => invoice.date || (invoice.createdAt ? invoice.createdAt.slice(0, 10) : "");
  const yearOf = (iso) => (iso ? iso.slice(0, 4) : "");

  function parseAmount(text) {
    const clean = String(text ?? "").replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(clean)) return null;
    const value = Math.round(Number(clean) * 100);
    return value > 0 ? value : null;
  }

  function cell(row, text, className) {
    const node = row.insertCell();
    node.textContent = text ?? "";
    if (className) node.className = className;
    return node;
  }

  function expenses() {
    return invoices.filter((invoice) => yearOf(invoiceDate(invoice)) === year)
      .sort((a, b) => invoiceDate(a).localeCompare(invoiceDate(b)) || a.id.localeCompare(b.id));
  }

  function stateOf(invoice) {
    const mandate = mandates.find((item) => item.invoiceIds.includes(invoice.id));
    if (!mandate) return { text: "Saisie, pas encore mandatée", level: 0 };
    const board = mandate.bordereauId ? bordereaux.find((item) => item.id === mandate.bordereauId) : null;
    return board
      ? { text: `Mandat n° ${mandateNumber(mandate)} · bordereau n° ${board.num ?? board.id}`, level: 2 }
      : { text: `Mandat n° ${mandateNumber(mandate)}`, level: 1 };
  }

  function fillYears() {
    const years = new Set([document.getElementById("exercise").value.trim(), String(new Date().getFullYear())]);
    invoices.forEach((invoice) => years.add(yearOf(invoiceDate(invoice))));
    receipts.forEach((receipt) => years.add(yearOf(receipt.date)));
    const list = [...years].filter((value) => /^\d{4}$/.test(value)).sort((a, b) => b.localeCompare(a));
    const select = byId("budget-year");
    select.replaceChildren(...list.map((value) => new Option(value, value)));
    const exercise = document.getElementById("exercise").value.trim();
    year = list.includes(year) ? year : list.includes(exercise) ? exercise : list[0];
    select.value = year;
  }

  function metric(label, text, negative) {
    const node = document.createElement("div");
    node.className = "summary-metric";
    const caption = document.createElement("span");
    caption.textContent = label;
    const value = document.createElement("strong");
    value.textContent = text;
    if (negative) value.classList.add("amount-negative");
    node.append(caption, value);
    return node;
  }

  function render() {
    const rows = expenses();
    const body = byId("budget-expense-rows");
    body.replaceChildren();
    let cumulative = 0;
    const subtotal = [0, 0, 0];
    let admissions = 0;
    if (!rows.length) {
      const empty = cell(body.insertRow(), `Aucune dépense datée de ${year}`);
      empty.colSpan = 5;
      empty.className = "table-empty";
    }
    rows.forEach((invoice) => {
      const state = stateOf(invoice);
      const admission = isAdmissionNonValeur(invoice);
      const row = body.insertRow();
      cell(row, dateText(invoiceDate(invoice)));
      cell(row, `${admission ? "Admission en non-valeur · " : ""}${invoice.supplier}${invoice.reference ? ` · ${invoice.reference}` : ""}`);
      cell(row, state.text);
      cell(row, money.format(invoice.amount), "amount");
      if (admission) {
        admissions += Math.round(invoice.amount * 100);
        cell(row, "—", "amount");
      } else {
        const cents = Math.round(invoice.amount * 100);
        cumulative += cents;
        subtotal[state.level] += cents;
        cell(row, money.format(cumulative / 100), "amount");
      }
    });
    const expenseTotal = cumulative;
    const dueNote = `Dont sur bordereau : ${money.format(subtotal[2] / 100)} · mandatées : ${money.format(subtotal[1] / 100)} · non mandatées : ${money.format(subtotal[0] / 100)}.`;
    byId("budget-expense-total").textContent = `Total des dépenses ${year} : ${money.format(expenseTotal / 100)}. ${dueNote}${admissions ? ` Admissions en non-valeur (non décaissées) : ${money.format(admissions / 100)}.` : ""}`;

    const yearReceipts = receipts.filter((receipt) => yearOf(receipt.date) === year).sort((a, b) => a.date.localeCompare(b.date));
    const receiptBody = byId("budget-revenue-rows");
    receiptBody.replaceChildren();
    let receiptTotal = 0;
    if (!yearReceipts.length) {
      const empty = cell(receiptBody.insertRow(), `Aucune recette saisie pour ${year}`);
      empty.colSpan = 5;
      empty.className = "table-empty";
    }
    yearReceipts.forEach((receipt) => {
      receiptTotal += receipt.cents;
      const row = receiptBody.insertRow();
      cell(row, dateText(receipt.date));
      cell(row, receipt.label);
      cell(row, money.format(receipt.cents / 100), "amount");
      cell(row, money.format(receiptTotal / 100), "amount");
      const actions = row.insertCell();
      const buttons = document.createElement("div");
      buttons.className = "row-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "row-action edit";
      edit.textContent = "Modifier";
      edit.setAttribute("aria-label", `Modifier la recette ${receipt.label}`);
      edit.addEventListener("click", () => startEdit(receipt));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "row-action";
      remove.textContent = "Supprimer";
      remove.setAttribute("aria-label", `Supprimer la recette ${receipt.label}`);
      remove.addEventListener("click", () => removeReceipt(receipt));
      buttons.append(edit, remove);
      actions.appendChild(buttons);
    });
    byId("budget-revenue-total").textContent = `Total des recettes ${year} : ${money.format(receiptTotal / 100)}.`;

    const balance = receiptTotal - expenseTotal;
    byId("budget-metrics").replaceChildren(
      metric(`Recettes ${year}`, money.format(receiptTotal / 100)),
      metric(`Dépenses ${year}`, money.format(expenseTotal / 100)),
      metric("Solde (recettes − dépenses)", money.format(balance / 100), balance < 0),
      metric("Opérations de dépense", String(rows.length)),
    );
  }

  function resetForm() {
    editingId = null;
    byId("budget-revenue-form").reset();
    byId("receipt-error").textContent = "";
    byId("receipt-submit").textContent = "Ajouter la recette";
    byId("receipt-cancel").classList.add("hidden");
    const today = new Date().toISOString().slice(0, 10);
    byId("receipt-date").value = yearOf(today) === year ? today : `${year}-01-01`;
  }

  function startEdit(receipt) {
    editingId = receipt.id;
    byId("receipt-date").value = receipt.date;
    byId("receipt-amount").value = (receipt.cents / 100).toFixed(2).replace(".", ",");
    byId("receipt-label").value = receipt.label;
    byId("receipt-error").textContent = "";
    byId("receipt-submit").textContent = "Enregistrer la modification";
    byId("receipt-cancel").classList.remove("hidden");
    byId("receipt-label").focus();
  }

  async function removeReceipt(receipt) {
    if (!await askConfirm("Supprimer la recette", `Supprimer la recette « ${receipt.label} » de ${money.format(receipt.cents / 100)} ?`)) return;
    receipts.splice(receipts.indexOf(receipt), 1);
    saveState();
    if (editingId === receipt.id) resetForm();
    fillYears();
    render();
    showToast("Recette supprimée.");
  }

  byId("budget-revenue-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const date = byId("receipt-date").value;
    const cents = parseAmount(byId("receipt-amount").value);
    const label = byId("receipt-label").value.trim();
    const error = byId("receipt-error");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { error.textContent = "Indiquez la date de la recette."; return; }
    if (cents === null) { error.textContent = "Saisissez un montant supérieur à zéro, par exemple 1250 ou 1 250,50."; return; }
    if (!label) { error.textContent = "Indiquez à quoi correspond la recette."; return; }
    const existing = receipts.find((receipt) => receipt.id === editingId);
    if (existing) Object.assign(existing, { date, cents, label });
    else receipts.push({ id: `R-${Date.now().toString(36)}-${receipts.length}`, date, cents, label });
    saveState();
    year = yearOf(date);
    fillYears();
    render();
    resetForm();
    showToast(existing ? "Recette modifiée." : "Recette ajoutée.");
  });
  byId("receipt-cancel").addEventListener("click", resetForm);
  byId("budget-year").addEventListener("change", () => { year = byId("budget-year").value; resetForm(); render(); });

  return {
    open() {
      fillYears();
      resetForm();
      render();
    },
  };
})();
