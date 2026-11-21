const cfu = (() => {
  const ns = {
    cfu: "http://www.minefi.gouv.fr/cp/demat/doccfu",
    budget: "http://www.minefi.gouv.fr/cp/demat/docbudgetaire",
    accounting: "http://www.minefi.gouv.fr/cp/demat/doccomptable",
  };
  const storageKey = "asa-cfu-ordonnateur-v1";
  const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
  const byId = (id) => document.getElementById(id);
  const titles = ["Mon dossier", "Dépenses et recettes", "Résultats et reports", "Annexes", "Vérifier et générer"];
  const annexHelp = {
    DATA_MEMBRESASA: ["Membres de l’ASA", "Une fiche par propriétaire : commune, nom et superficie de ses propriétés en hectares. Ne confondez pas nombre de lots et nombre de membres."],
    DATA_PATRIMOINE: ["Patrimoine", "Décrivez les biens acquis ou cédés dans l’année : terrains, voirie, équipements. Rapprochez les valeurs de l’inventaire et du comptable."],
    DATA_EMPRUNT: ["Emprunts", "À renseigner si l’ASA rembourse un prêt, même si aucun nouvel emprunt n’a été souscrit. Utilisez le tableau d’amortissement de la banque."],
    DATA_PERSONNEL: ["Personnel", "Concerne les emplois salariés. Une facture d’un prestataire ou l’indemnité du président n’est pas à elle seule un emploi salarié."],
    DATA_AUTRE_ENGAGEMENT: ["Autres engagements", "Contrats, garanties ou obligations restant à honorer au-delà des opérations de l’année : partez des contrats signés."],
    DATA_CONCOURS: ["Subventions et aides accordées", "Indiquez les aides accordées à d’autres organismes, pas les factures de fournisseurs."],
    DATA_PROVISION: ["Risques et provisions", "Sommes prévues pour un risque identifié ou une créance douteuse. Utilisez les délibérations et les indications du comptable."],
    DATA_SIGNATURE: ["Vote et délibération", "Recopiez le procès-verbal : membres de l’organe délibérant, présents, votes et dates. Ce ne sont pas automatiquement les 167 propriétaires de l’ASA."],
    DATA_SIGNATAIRE: ["Signataires", "Noms et prénoms figurant sur la page d’arrêté. Cette saisie n’appose aucune signature électronique."],
    DATA_SOMMAIRE: ["Sommaire réglementaire", "Les codes d’états dépendent de la maquette TotEM. Ne saisissez pas un code inventé : complétez dans TotEM si vous ne disposez pas des codes."],
  };
  const labels = {
    LibellePoste: "Nom du service comptable (à demander au comptable)",
    Nomenclature: "Code technique de la maquette TotEM",
    DteStr: "Date de préparation du document",
    ReprRes: "Comment les résultats antérieurs ont-ils été repris au budget ?",
    PresentationSimplifiee: "Maquette simplifiée (à confirmer avec le comptable)",
    NatVote: "À quel niveau les crédits ont-ils été votés ?",
  };
  const moneyMeta = { base: "xs:decimal", fractionDigits: "2", totalDigits: "14" };
  let drafts = {};
  let draft;
  let year;
  let step = 0;
  let sequence = 0;
  let accounting = null;
  let importSequence = 0;
  let storageError = "";
  let writable = true;

  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.version !== 1 || !parsed.drafts || typeof parsed.drafts !== "object" || Array.isArray(parsed.drafts)) {
        throw new Error("Format de sauvegarde CFU non reconnu.");
      }
      const valid = Object.values(parsed.drafts).every((item) => item && item.header && item.budget && item.block && item.annexes &&
        Array.isArray(item.info) && item.info.every((info) => info && typeof info.Code === "string" && typeof info.V === "string") &&
        Object.values(item.annexes).every((annex) => annex && Array.isArray(annex.rows) && annex.rows.every((row) => row && typeof row === "object")) &&
        Array.isArray(item.lines) && item.lines.every((line) => line && line.fields && typeof line.label === "string"));
      if (!valid) throw new Error("Un brouillon enregistré est incomplet ou incohérent.");
      drafts = parsed.drafts;
    }
  } catch (error) {
    writable = false;
    storageError = `Sauvegarde CFU illisible : ${error.message} Les données existantes ne seront pas écrasées.`;
  }

  function newDraft(exercise) {
    const is2026 = exercise === "2026";
    const seeded = [
      ["Voirie et entretien", "011", "12883"],
      ["Assurance", "011", "280"],
      ["Honoraires", "011", "2000"],
      ["Indemnité de fonction", "65", "662,48"],
      ["Autres contributions obligatoires", "65", "40"],
      ["Créances admises en non-valeur", "65", "80"],
      ["Autres charges de gestion", "65", "30"],
      ["Redevances syndicales", "70", "7515"],
    ];
    return {
      header: { DteStr: isoDate(new Date()), LibellePoste: "", NatCEPL: "Association syndicale autorisée", Departement: "44", CategColloc: "EPCA", TypeEtab: "ASA" },
      budget: { Nomenclature: "" },
      block: { NatDec: "10", BudgPrec: "2", ReprRes: is2026 ? "2" : "", NatFonc: "1", CodTypBud: "P", NatVote: "FcIc" },
      version: "118",
      reportF: is2026 ? "8460,48" : "",
      reportI: is2026 ? "0" : "",
      verified: false,
      noInvestment: false,
      info: [],
      lines: is2026 ? seeded.map(([label, chapter, bp], i) => ({
        label, bp, change: "0", section: "F", fields: { Nature: "", ContNat: chapter, CodRD: i === 7 ? "R" : "D", OpBudg: "0", MtReal: "", MtRAR3112: "", MtRARPrec: "0" },
      })) : [],
      annexes: {},
    };
  }

  function valueOf(value) {
    return typeof value === "string" ? value.trim() : "";
  }

  function numeric(value, digits = 2) {
    const text = valueOf(value);
    if (!/^[+-]?\d+(?:[.,]\d+)?$/.test(text.replace(/[\s\u00a0\u202f]/g, ""))) return null;
    if (/\s/.test(text.replace(/^[+-]/, "").split(/[.,]/)[0]) &&
        !/^[+-]?\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?$/.test(text)) return null;
    const clean = text.replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
    const fraction = clean.split(".")[1] || "";
    if (fraction.length > digits || !Number.isFinite(Number(clean))) return null;
    return clean;
  }

  function cents(value) {
    const clean = numeric(value);
    if (clean === null || Math.abs(Number(clean)) >= 1e12) return null;
    return Math.round(Number(clean) * 100);
  }

  const amount = (value) => value === null ? "À compléter" : euro.format(value / 100);
  const decimal = (value) => (value / 100).toFixed(2);
  const annexTitle = (meta) => annexHelp[meta.name]?.[0] || meta.label;

  function save() {
    if (writable) {
      try {
        localStorage.setItem(storageKey, JSON.stringify({ version: 1, drafts }));
        storageError = "";
      } catch (error) {
        storageError = `Sauvegarde CFU impossible : ${error.message} Gardez cette fenêtre ouverte et téléchargez le rapport de préparation.`;
      }
    }
    byId("cfu-save-status").textContent = storageError || `Brouillon ${year} mémorisé sur cet appareil. Les fichiers du comptable doivent être réimportés après fermeture.`;
    byId("cfu-save-status").className = storageError ? "field-error" : "file-help";
  }

  function changed() {
    byId("cfu-source-consistent").checked = false;
    byId("cfu-export-status").textContent = "";
    save();
    refresh();
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function field(meta, record, parent, change = changed) {
    if (meta.children) throw new Error(`Champ composite non pris en charge : ${meta.name}`);
    const wrapper = element("div", undefined, "field");
    const id = `cfu-field-${++sequence}`;
    const label = element("label", `${labels[meta.name] || meta.label}${meta.required ? " *" : ""}`);
    label.htmlFor = id;
    const options = meta.options || (meta.base === "xs:boolean" ? [{ value: "true", label: "Oui" }, { value: "false", label: "Non" }] : null);
    const input = element(options ? "select" : "input");
    input.id = id;
    input.dataset.cfuField = meta.name;
    if (options) {
      input.appendChild(new Option("À renseigner", ""));
      options.forEach((option) => input.appendChild(new Option(option.label, option.value)));
    } else {
      input.type = meta.base === "xs:date" ? "date" : "text";
      if (meta.base === "xs:decimal" || /xs:(int|integer|gYear)/.test(meta.base)) input.inputMode = "decimal";
      if (meta.maxLength) input.maxLength = Number(meta.maxLength);
    }
    input.value = valueOf(record[meta.name]);
    input.required = meta.required;
    const update = () => {
      record[meta.name] = input.value;
      if (["bp", "change"].includes(meta.name)) {
        draft.verified = false;
        byId("cfu-budget-verified").checked = false;
      }
      change();
    };
    input.addEventListener(options || input.type === "date" ? "change" : "input", update);
    wrapper.append(label, input);
    parent.appendChild(wrapper);
    return input;
  }

  function scalarFields(metas, record, parent) {
    metas.forEach((meta) => field(meta, record, parent));
  }

  function selectField(name, label, options, record, parent) {
    return field({ name, label, required: true, options: options.map(([value, text]) => ({ value, label: text })) }, record, parent);
  }

  function renderIdentity() {
    const settings = readDossierSettings();
    const config = readPesConfig();
    byId("cfu-dossier-summary").textContent = `${settings.name} · ${settings.budget} · ${year} · ${settings.framework} · ${settings.vote}. Ordonnateur : ${settings.ordonnateur || "à renseigner"}. SIRET : ${config.siret || "à renseigner"}. Codes collectivité / budget : ${config.codCol || "?"} / ${config.codBud || "?"}.`;
    byId("cfu-budget-origin").textContent = year === "2026"
      ? "Base proposée : BP 2026 analysé — dépenses 15 975,48 €, recettes nouvelles 7 515,00 €, report R002 8 460,48 €. Les originaux et leurs éventuelles corrections restent à vérifier."
      : `Aucun budget de référence fourni pour ${year}. Les crédits 2026 ne sont pas repris automatiquement.`;
    const main = byId("cfu-header-fields");
    const extra = byId("cfu-extra-fields");
    main.replaceChildren();
    extra.replaceChildren();
    field({ name: "version", label: "Version du schéma budgétaire (118 : schéma local, à confirmer dans TotEM)", required: true, maxLength: "20" }, draft, main);
    cfuSchema.header.filter((meta) => ["DteStr", "LibellePoste"].includes(meta.name)).forEach((meta) => field(meta, draft.header, main));
    field(cfuSchema.budget.find((meta) => meta.name === "Nomenclature"), draft.budget, main);
    const hint = element("p", "Recopiez le code complet de nomenclature du XML du budget ou de TotEM : « M57 abrégée » est un libellé, pas nécessairement son code technique.", "file-help");
    main.appendChild(hint);
    scalarFields(cfuSchema.header.filter((meta) => ["FinJur", "Departement"].includes(meta.name)), draft.header, extra);
    scalarFields(cfuSchema.budget.filter((meta) => ["SpecifBudget", "CodInseeColl"].includes(meta.name)), draft.budget, extra);
    scalarFields(cfuSchema.block.filter((meta) => !["NatDec", "Exer", "CodTypBud", "BudgPrec", "NatFonc", "IdEtabPal", "LibelleEtabPal", "DepFoncN2", "RecFoncN2", "DepInvN2", "RecInvN2"].includes(meta.name)), draft.block, extra);
    byId("cfu-budget-verified").checked = draft.verified;
  }

  function renderLines() {
    const container = byId("cfu-lines");
    container.replaceChildren();
    draft.lines.forEach((line, index) => {
      const card = element("section", undefined, "cfu-line-card");
      card.dataset.lineIndex = index;
      card.appendChild(element("h3", `Ligne ${index + 1} — ${line.label || "nouvelle opération"}`));
      const grid = element("div", undefined, "form-grid");
      field({ name: "label", label: "À quoi correspond cette ligne ?", required: true, maxLength: "100" }, line, grid);
      selectField("section", "Type de budget", [["F", "Fonctionnement : gestion courante"], ["I", "Investissement : biens durables / financement"]], line, grid);
      selectField("CodRD", "Sens", [["D", "Dépense : mandat émis"], ["R", "Recette : titre émis"]], line.fields, grid);
      const nature = field({ ...cfuSchema.line.find((meta) => meta.name === "Nature"), label: "Compte exact / article du budget", required: true }, line.fields, grid);
      nature.setAttribute("list", "m57-accounts");
      field({ ...cfuSchema.line.find((meta) => meta.name === "ContNat"), label: "Chapitre de vote (ex. 011, 65, 70)", required: true }, line.fields, grid);
      field({ ...moneyMeta, name: "bp", label: "Budget initial (€)", required: true }, line, grid);
      field({ ...moneyMeta, name: "change", label: "Modifications votées (+ ou − en €)", required: true }, line, grid);
      field({ ...moneyMeta, name: "MtReal", label: "Réalisé net des annulations (€)", required: true }, line.fields, grid);
      field({ ...moneyMeta, name: "MtRAR3112", label: "Restant à réaliser au 31 décembre (€)", required: true }, line.fields, grid);
      const detail = element("details");
      detail.appendChild(element("summary", "Opérations d’ordre, reports antérieurs et autres précisions"));
      const detailGrid = element("div", undefined, "form-grid");
      scalarFields(cfuSchema.line.filter((meta) => ["Fonction", "Operation", "ArtSpe", "ContFon", "ContOp", "MtBudgPrec", "MtRARPrec", "OpBudg", "TypOpBudg", "OpeCpteTiers", "TxReal3112"].includes(meta.name)), line.fields, detailGrid);
      detail.appendChild(element("p", "Une opération d’ordre est une écriture comptable sans mouvement d’argent (ex. amortissement). Demandez au comptable son type et son chapitre ; les lignes réelles restent à 0 « opération réelle ».", "file-help"));
      detail.appendChild(detailGrid);
      const remove = element("button", "Supprimer cette ligne", "row-action");
      remove.type = "button";
      remove.addEventListener("click", () => {
        if (!confirm(`Supprimer la ligne « ${line.label || index + 1} » et tous ses montants ?`)) return;
        draft.lines.splice(index, 1);
        renderLines();
        changed();
      });
      card.append(grid, detail, remove);
      const opened = element("p", "", "recipient-summary");
      opened.dataset.cfuOpened = index;
      card.appendChild(opened);
      container.appendChild(card);
    });
  }

  function renderReports() {
    const container = byId("cfu-report-fields");
    container.replaceChildren();
    field({ ...moneyMeta, name: "reportF", label: "Résultat de fonctionnement repris (R002 positif / D002 négatif, en €)", required: true }, draft, container);
    field({ ...moneyMeta, name: "reportI", label: "Solde d’investissement repris (R001 positif / D001 négatif, en €)", required: true }, draft, container);
  }

  function renderGeneralInfo() {
    const container = byId("cfu-general-info");
    container.replaceChildren();
    draft.info.forEach((info, index) => {
      const row = element("div", undefined, "form-grid");
      field({ name: "Code", label: "Code exact de l’information dans TotEM", required: true, maxLength: "30" }, info, row);
      field({ name: "V", label: "Valeur de l’information", required: true, maxLength: "100" }, info, row);
      const remove = element("button", "Supprimer l’information", "row-action");
      remove.type = "button";
      remove.addEventListener("click", () => { draft.info.splice(index, 1); renderGeneralInfo(); changed(); });
      row.appendChild(remove);
      container.appendChild(row);
    });
  }

  function renderAnnex(meta, parent) {
    const state = draft.annexes[meta.name] || (draft.annexes[meta.name] = { status: "", rows: [] });
    const details = element("details", undefined, "cfu-annex");
    details.dataset.annex = meta.name;
    details.appendChild(element("summary", annexTitle(meta)));
    details.appendChild(element("p", annexHelp[meta.name]?.[1] || meta.label, "file-help"));
    const select = selectField("status", "Cette rubrique concerne-t-elle l’ASA cette année ?", [
      ["none", "Sans objet (vérifié)"], ["edit", "À renseigner dans OSCAR"], ["totem", "À compléter dans TotEM avant finalisation"],
    ], state, details);
    const body = element("div");
    const renderRows = () => {
      body.replaceChildren();
      if (state.status !== "edit") return;
      const rowMeta = meta.children[0];
      state.rows.forEach((row, index) => {
        const card = element("div", undefined, "cfu-line-card");
        card.appendChild(element("h4", `Fiche ${index + 1}`));
        const grid = element("div", undefined, "form-grid");
        scalarFields(rowMeta.children.filter((field) => field.required), row, grid);
        const optional = element("details");
        optional.appendChild(element("summary", "Autres précisions de cette fiche (si applicables)"));
        const optionalGrid = element("div", undefined, "form-grid");
        scalarFields(rowMeta.children.filter((field) => !field.required), row, optionalGrid);
        optional.appendChild(optionalGrid);
        const remove = element("button", "Supprimer la fiche", "row-action");
        remove.type = "button";
        remove.addEventListener("click", () => {
          if (!confirm("Supprimer cette fiche d’annexe ?")) return;
          state.rows.splice(index, 1);
          renderRows();
          changed();
        });
        card.append(grid, optional, remove);
        body.appendChild(card);
      });
      if (rowMeta.max === "unbounded" || state.rows.length === 0) {
        const add = element("button", "Ajouter une fiche", "button button-outline");
        add.type = "button";
        add.addEventListener("click", () => {
          const row = {};
          if (meta.name === "DATA_MEMBRESASA") row.Commune = "Orvault";
          if (meta.name === "DATA_SIGNATURE") Object.assign(row, { LibPresentPar: "le président", LibPresentLieu: "Orvault", LibDelibPar: "l’assemblée délibérante", LibDelibLieu: "Orvault" });
          state.rows.push(row);
          renderRows();
          changed();
        });
        body.appendChild(add);
      }
    };
    select.addEventListener("change", renderRows);
    details.appendChild(body);
    renderRows();
    parent.appendChild(details);
  }

  function renderAnnexes() {
    const container = byId("cfu-annexes");
    container.replaceChildren();
    const other = element("details");
    other.appendChild(element("summary", "Autres annexes de la maquette (à examiner également)"));
    cfuSchema.annexes.forEach((meta) => renderAnnex(meta, annexHelp[meta.name] ? container : other));
    const markOther = element("button", "Déclarer sans objet les autres rubriques encore non examinées", "button button-outline");
    markOther.type = "button";
    markOther.addEventListener("click", () => {
      const remaining = cfuSchema.annexes.filter((meta) => !annexHelp[meta.name] && !draft.annexes[meta.name].status);
      if (!remaining.length) { showToast("Toutes ces rubriques ont déjà un statut."); return; }
      if (!confirm(`Après examen, confirmez que ces ${remaining.length} rubriques ne concernent pas l’ASA :\n\n${remaining.map(annexTitle).join("\n")}`)) return;
      remaining.forEach((meta) => { draft.annexes[meta.name].status = "none"; });
      renderAnnexes();
      changed();
    });
    other.appendChild(markOther);
    container.appendChild(other);
  }

  function errorFor(meta, value, required = meta.required) {
    const text = valueOf(value);
    if (!text) return required ? "à renseigner" : "";
    if (meta.options && !meta.options.some((option) => option.value === text)) return "choix non reconnu";
    if (meta.base === "xs:boolean" && !["true", "false", "0", "1"].includes(text)) return "choisissez oui ou non";
    if (meta.base === "xs:date") {
      const date = new Date(`${text}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== text) return "date invalide";
    }
    if (/^xs:(decimal|int|integer|gYear)$/.test(meta.base)) {
      const number = numeric(text, meta.base === "xs:decimal" ? Number(meta.fractionDigits ?? 12) : 0);
      if (number === null) return "nombre invalide (utilisez une virgule ou un point pour les décimales)";
      if (meta.totalDigits && number.replace(/[^0-9]/g, "").replace(/^0+/, "").length > Number(meta.totalDigits)) return "montant trop grand";
      if (meta.minInclusive !== undefined && Number(number) < Number(meta.minInclusive)) return `minimum ${meta.minInclusive}`;
      if (meta.maxInclusive !== undefined && Number(number) > Number(meta.maxInclusive)) return `maximum ${meta.maxInclusive}`;
      if (meta.base === "xs:int" && (Number(number) < -2147483648 || Number(number) > 2147483647)) return "entier hors limites";
    }
    if (meta.maxLength && text.length > Number(meta.maxLength)) return `${meta.maxLength} caractères maximum`;
    if (meta.minLength && text.length < Number(meta.minLength)) return `${meta.minLength} caractères minimum`;
    if (meta.pattern && !new RegExp(`^(?:${meta.pattern})$`).test(text)) return "format incorrect";
    return "";
  }

  function identityValues() {
    const settings = readDossierSettings();
    const config = readPesConfig();
    return {
      header: { ...draft.header, LibelleColl: settings.name, IdColl: config.siret, IdPost: config.codique },
      budget: { ...draft.budget, LibelleEtab: settings.budget, IdEtab: config.siret, CodColl: config.codCol, CodBud: config.codBud },
      block: { ...draft.block, Exer: year },
    };
  }

  function validate() {
    const errors = [[], [], [], [], []];
    const identity = identityValues();
    ["header", "budget", "block"].forEach((group) => {
      cfuSchema[group].forEach((meta) => {
        const message = errorFor(meta, identity[group][meta.name]);
        if (message) errors[0].push(`${labels[meta.name] || meta.label} : ${message}.`);
      });
    });
    if (!/^\d{4}$/.test(year) || Number(year) < 2000) errors[0].push("Choisissez un exercice valide dans Paramètres.");
    const settings = readDossierSettings();
    if (!/M57/i.test(settings.framework) || !/nature/i.test(settings.vote)) errors[0].push("Ce parcours concerne un budget principal M57 voté par nature. Vérifiez le référentiel dans Paramètres.");
    if (!/^[0-9a-zA-Z+_.]+$/.test(valueOf(draft.version))) errors[0].push("Version du schéma : format invalide.");
    if (!draft.verified) errors[0].push("Confirmez la vérification des crédits et du budget voté à l’étape 1.");
    if (!draft.lines.length) errors[1].push("Ajoutez au moins une ligne de dépense ou de recette.");
    const hasInvestment = draft.lines.some((line) => line.section === "I");
    if (!hasInvestment && !draft.noInvestment) errors[1].push("Ajoutez les opérations d’investissement ou confirmez leur absence.");
    if (hasInvestment && draft.noInvestment) errors[1].push("Des lignes d’investissement existent : décochez la déclaration d’absence d’investissement.");
    const keys = new Set();
    draft.lines.forEach((line, index) => {
      const prefix = `Ligne ${index + 1} (${line.label || "sans libellé"})`;
      if (!line.label.trim()) errors[1].push(`${prefix} : indiquez à quoi correspond la ligne.`);
      if (!["F", "I"].includes(line.section)) errors[1].push(`${prefix} : section à choisir.`);
      cfuSchema.line.filter((meta) => !meta.children && meta.base).forEach((meta) => {
        const message = errorFor(meta, line.fields[meta.name], ["Nature", "ContNat", "CodRD", "OpBudg", "MtReal", "MtRAR3112"].includes(meta.name) || meta.required);
        if (message) errors[1].push(`${prefix} — ${meta.name} : ${message}.`);
      });
      const bp = cents(line.bp);
      const change = cents(line.change);
      if (bp === null || bp < 0 || change === null || bp + change < 0 || bp + change >= 1e14) errors[1].push(`${prefix} : budget initial / modifications invalides ou crédits ouverts négatifs.`);
      if (cents(line.fields.MtReal) === null || cents(line.fields.MtRAR3112) === null) errors[1].push(`${prefix} : réalisé et restes à réaliser doivent être renseignés et inférieurs à 1 000 milliards d’euros en valeur absolue.`);
      if (cents(line.fields.MtRAR3112) < 0) errors[1].push(`${prefix} : les restes à réaliser ne peuvent pas être négatifs.`);
      const nature = valueOf(line.fields.Nature);
      if (["001", "002"].includes(nature)) errors[1].push(`${prefix} : saisissez les reports 001 / 002 uniquement à l’étape 3.`);
      else if (nature && ((line.section === "F" && !/^[67]/.test(nature)) || (line.section === "I" && !/^[1-5]/.test(nature)))) errors[1].push(`${prefix} : le compte ne correspond pas à la section choisie.`);
      if (line.section === "F" && ((/^6/.test(nature) && line.fields.CodRD !== "D") || (/^7/.test(nature) && line.fields.CodRD !== "R"))) errors[1].push(`${prefix} : vérifiez le sens dépense / recette de ce compte.`);
      if (line.fields.OpBudg === "1" && !["1", "2"].includes(line.fields.TypOpBudg)) errors[1].push(`${prefix} : précisez le type de l’opération d’ordre.`);
      const key = ["section", "CodRD", "Nature", "OpBudg", "TypOpBudg", "Fonction", "Operation", "OpeCpteTiers"].map((name) => line[name] || line.fields[name] || "").join("|");
      if (nature && keys.has(key)) errors[1].push(`${prefix} : compte déjà saisi avec les mêmes caractéristiques ; regroupez les montants pour éviter les doublons.`);
      keys.add(key);
    });
    ["reportF", "reportI"].forEach((key) => { if (cents(draft[key]) === null) errors[2].push(`${key === "reportF" ? "Résultat de fonctionnement" : "Solde d’investissement"} : montant à renseigner, même s’il est nul.`); });
    cfuSchema.annexes.forEach((meta) => {
      const state = draft.annexes[meta.name];
      if (!state?.status) errors[3].push(`${annexTitle(meta)} : choisissez sans objet, saisie ou complément dans TotEM.`);
      if (state?.status !== "edit") return;
      if (!state.rows.length) errors[3].push(`${annexTitle(meta)} : ajoutez une fiche ou changez le statut.`);
      state.rows.forEach((row, i) => meta.children[0].children.forEach((field) => {
        const message = errorFor(field, row[field.name]);
        if (message) errors[3].push(`${annexTitle(meta)}, fiche ${i + 1} — ${field.label} : ${message}.`);
      }));
      if (meta.name === "DATA_SIGNATURE") {
        const row = state.rows[0];
        if (row && ["NbrVotePour", "NbrVoteContre", "NbrSuffExprime"].every((key) => /^\d+$/.test(row[key] || "")) &&
            Number(row.NbrVotePour) + Number(row.NbrVoteContre) !== Number(row.NbrSuffExprime)) errors[3].push("Vote : pour + contre doivent correspondre aux suffrages exprimés (hors abstentions).");
        if (row && Number(row.NbrMembPresent) > Number(row.NbrMembExer)) errors[3].push("Vote : les présents dépassent les membres en exercice.");
      }
    });
    const infoCodes = new Set();
    draft.info.forEach((info, index) => {
      if (!valueOf(info.Code) || !valueOf(info.V) || infoCodes.has(info.Code.trim())) errors[3].push(`Information générale ${index + 1} : code et valeur obligatoires, sans code dupliqué.`);
      infoCodes.add(valueOf(info.Code));
    });
    errors[4].push(...accountingErrors());
    if (!byId("cfu-source-consistent").checked) errors[4].push("Confirmez le rapprochement avec le comptable.");
    return errors;
  }

  function accountingErrors() {
    if (!accounting) return ["Importez le fichier XML du comptable pour assembler le CFU."];
    const infos = accounting.getElementsByTagNameNS(ns.accounting, "Infos")[0];
    const exercise = infos?.getElementsByTagNameNS(ns.accounting, "Exercice")[0]?.getAttribute("V");
    const budgets = Array.from(accounting.getElementsByTagNameNS(ns.accounting, "BudgetComptable"));
    const collectivity = infos?.getElementsByTagNameNS(ns.accounting, "Collectivite")[0];
    const nomenclature = infos?.getElementsByTagNameNS(ns.accounting, "Nomenclature")[0]?.getAttribute("V");
    const codique = infos?.getElementsByTagNameNS(ns.accounting, "Tresorerie")[0]?.getAttribute("Codique");
    const siret = readPesConfig().siret;
    const errors = [];
    if (exercise !== year) errors.push(`États du comptable : exercice ${exercise || "absent"} différent de ${year}.`);
    if (budgets.length !== 1 || budgets[0].getAttribute("SIRET") !== siret) errors.push("États du comptable : un seul budget, avec le SIRET de l’ASA, est attendu. Demandez l’extraction correspondante au comptable.");
    if (collectivity?.getAttribute("Siret") !== siret || collectivity?.getAttribute("TypeBC") !== "BP") errors.push("États du comptable : l’en-tête doit identifier le budget principal de l’ASA.");
    if (nomenclature !== "M57" || codique !== readPesConfig().codique) errors.push("États du comptable : nomenclature M57 et codique identique aux Paramètres attendus.");
    return errors;
  }

  function totals(section) {
    const rows = draft.lines.filter((line) => line.section === section);
    if (!rows.length && !(section === "I" && draft.noInvestment)) {
      return { dep: null, rec: null, report: cents(section === "F" ? draft.reportF : draft.reportI), result: null, closing: null, rarD: null, rarR: null, after: null };
    }
    const sum = (sense, read) => {
      const values = rows.filter((line) => line.fields.CodRD === sense).map(read);
      return values.some((value) => value === null) ? null : values.reduce((a, b) => a + b, 0);
    };
    const dep = sum("D", (line) => cents(line.fields.MtReal));
    const rec = sum("R", (line) => cents(line.fields.MtReal));
    const rarD = sum("D", (line) => cents(line.fields.MtRAR3112));
    const rarR = sum("R", (line) => cents(line.fields.MtRAR3112));
    const report = cents(section === "F" ? draft.reportF : draft.reportI);
    const result = dep === null || rec === null ? null : rec - dep;
    const closing = result === null || report === null ? null : result + report;
    const after = closing === null || rarD === null || rarR === null ? null : closing + rarR - rarD;
    return { dep, rec, report, result, closing, rarD, rarR, after };
  }

  function refresh() {
    if (!draft) return;
    const f = totals("F");
    const i = totals("I");
    byId("cfu-results").innerHTML = `<table><thead><tr><th>Situation</th><th>Fonctionnement</th><th>Investissement</th></tr></thead><tbody>${[
      ["Dépenses réalisées", "dep"], ["Recettes réalisées", "rec"], ["Résultat de l’année", "result"], ["Report antérieur", "report"],
      ["Résultat cumulé hors restes à réaliser", "closing"], ["Restes à réaliser : dépenses", "rarD"], ["Restes à réaliser : recettes", "rarR"], ["Solde après restes à réaliser", "after"],
    ].map(([label, key]) => `<tr><td>${label}</td><td>${amount(f[key])}</td><td>${amount(i[key])}</td></tr>`).join("")}</tbody></table>`;
    document.querySelectorAll("[data-cfu-opened]").forEach((node) => {
      const line = draft.lines[Number(node.dataset.cfuOpened)];
      const bp = cents(line.bp);
      const change = cents(line.change);
      node.textContent = `Crédits ouverts après modifications : ${amount(bp === null || change === null ? null : bp + change)}`;
    });
    const creditRows = ["F", "I"].flatMap((section) => ["D", "R"].map((sense) => {
      const rows = draft.lines.filter((line) => line.section === section && line.fields.CodRD === sense);
      const sum = (get) => {
        const values = rows.map(get);
        return values.some((value) => value === null) ? null : values.reduce((a, b) => a + b, 0);
      };
      return `<tr><td>${section === "F" ? "Fonctionnement" : "Investissement"} — ${sense === "D" ? "dépenses" : "recettes"}</td><td>${amount(sum((line) => cents(line.bp)))}</td><td>${amount(sum((line) => { const bp = cents(line.bp); const change = cents(line.change); return bp === null || change === null ? null : bp + change; }))}</td></tr>`;
    }));
    byId("cfu-credit-totals").innerHTML = `<table><thead><tr><th>Hors reports 001 / 002</th><th>Budget initial</th><th>Crédits ouverts</th></tr></thead><tbody>${creditRows.join("")}</tbody></table>`;
    const errors = validate();
    document.querySelectorAll("[data-cfu-errors]").forEach((list) => {
      const index = Number(list.dataset.cfuErrors);
      const messages = index === 4 ? errors.flatMap((items, itemStep) => items.map((message) => `${titles[itemStep]} : ${message}`)) : errors[index];
      list.replaceChildren(...messages.map((message) => element("li", message, "check-item failed")));
      if (!messages.length) list.appendChild(element("li", "Contrôles de saisie satisfaits pour cette étape.", "check-item"));
      if (index === 1 || index === 4) warnings().forEach((message) => list.appendChild(element("li", message, "check-item warn")));
    });
    const budgetValid = errors.slice(0, 4).every((items) => items.length === 0);
    byId("cfu-export-budget").disabled = !budgetValid;
    byId("generate-cfu").disabled = !budgetValid || errors[4].length > 0;
  }

  function warnings() {
    const groups = new Map();
    draft.lines.forEach((line) => {
      const key = `${line.section} / ${line.fields.ContNat}`;
      if (!groups.has(key)) groups.set(key, []);
      if (line.fields.CodRD === "D") groups.get(key).push(line);
    });
    const messages = [];
    groups.forEach((lines, chapter) => {
      if (!lines.length) return;
      const values = lines.map((line) => [cents(line.bp), cents(line.change), cents(line.fields.MtReal), cents(line.fields.MtRAR3112)]);
      if (values.some((row) => row.some((value) => value === null))) return;
      const total = values.reduce((sum, row) => sum + row[2] + row[3] - row[0] - row[1], 0);
      if (total > 0) messages.push(`Chapitre ${chapter} : dépenses réalisées + restes à réaliser supérieurs aux crédits ouverts de ${amount(total)}. Vérifiez les modifications et les imputations.`);
    });
    const deferred = cfuSchema.annexes.filter((meta) => draft.annexes[meta.name]?.status === "totem");
    if (deferred.length) messages.push(`${deferred.length} annexe(s) laissée(s) à compléter dans TotEM : export de préparation incomplet, voir le rapport.`);
    return messages;
  }

  function showStep(index) {
    step = index;
    document.querySelectorAll("[data-cfu-panel]").forEach((panel) => panel.classList.toggle("hidden", Number(panel.dataset.cfuPanel) !== step));
    document.querySelectorAll("[data-cfu-step]").forEach((button) => button.setAttribute("aria-current", Number(button.dataset.cfuStep) === step ? "step" : "false"));
    byId("cfu-previous").textContent = step === 0 ? "← Accueil" : "← Précédent";
    byId("cfu-next").classList.toggle("hidden", step === 4);
    refresh();
  }

  function normalize(meta, value) {
    return /^xs:(decimal|int|integer)$/.test(meta.base) ? numeric(value, Number(meta.fractionDigits ?? 12)) : valueOf(value);
  }

  function nodesFor(metas, record) {
    return metas.filter((meta) => !meta.children && valueOf(record[meta.name]) !== "").map((meta) => xv(meta.name, normalize(meta, record[meta.name])));
  }

  function budgetXml() {
    const identity = identityValues();
    const lines = draft.lines.map((line) => ({
      ...line.fields, LibCpte: line.label, CredOuv: decimal(cents(line.bp) + cents(line.change)),
    }));
    [["002", draft.reportF], ["001", draft.reportI]].forEach(([nature, value]) => {
      const report = cents(value);
      if (report !== 0) lines.push({ Nature: nature, CodRD: report > 0 ? "R" : "D", CredOuv: decimal(Math.abs(report)), MtReal: decimal(Math.abs(report)), OpBudg: "0" });
    });
    const annexes = cfuSchema.annexes.filter((meta) => draft.annexes[meta.name]?.status === "edit").map((meta) => {
      const rowMeta = meta.children[0];
      return xg(meta.name, draft.annexes[meta.name].rows.map((row) => xg(rowMeta.name, nodesFor(rowMeta.children, row))));
    });
    return `<?xml version="1.0" encoding="UTF-8"?>\n${serializeXml(xg("DocumentBudgetaire", [
      xv("VersionSchema", draft.version),
      xg("EnTeteDocBudgetaire", nodesFor(cfuSchema.header, identity.header)),
      xg("Budget", [
        xg("EnTeteBudget", nodesFor(cfuSchema.budget, identity.budget)),
        xg("BlocBudget", nodesFor(cfuSchema.block, identity.block)),
        xg("InformationsGenerales", draft.info.map((info) => ({ tag: "Information", attrs: { Code: info.Code.trim(), V: info.V.trim() } }))),
        ...lines.map((line) => xg("LigneBudget", nodesFor(cfuSchema.line, line))),
        annexes.length ? xg("Annexes", annexes) : null,
      ]),
    ], { xmlns: ns.budget }))}`;
  }

  function download(text, suffix, mime = "application/xml;charset=utf-8") {
    const link = document.createElement("a");
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    link.href = url;
    link.download = `CFU_${year}_${suffix}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportXml(complete) {
    const errors = validate().slice(0, complete ? 5 : 4).flat();
    if (errors.length) {
      byId("cfu-export-status").textContent = `Export bloqué : ${errors[0]}`;
      refresh();
      return;
    }
    try {
      let xml = budgetXml();
      const budgetDocument = new DOMParser().parseFromString(xml, "application/xml");
      if (budgetDocument.getElementsByTagName("parsererror").length) throw new Error("Un champ contient un caractère interdit en XML. Vérifiez les textes saisis.");
      if (complete) {
        const output = document.implementation.createDocument(ns.cfu, "CompteFinancierUnique", null);
        const root = output.documentElement;
        root.appendChild(output.importNode(accounting, true));
        root.appendChild(output.importNode(budgetDocument.documentElement, true));
        const signatures = output.createElementNS(ns.cfu, "Signatures");
        signatures.appendChild(output.createElementNS(ns.cfu, "PageSignatures"));
        root.appendChild(signatures);
        xml = `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(output)}`;
      }
      download(xml, complete ? "assemble_brouillon.xml" : "ordonnateur_brouillon.xml");
      byId("cfu-export-status").textContent = "XML de préparation généré. Validez la maquette et complétez les annexes différées dans TotEM. Téléchargez aussi le rapport de préparation.";
    } catch (error) {
      byId("cfu-export-status").textContent = `Génération impossible : ${error.message}`;
    }
  }

  async function importAccounting() {
    const currentImport = ++importSequence;
    const currentYear = year;
    accounting = null;
    byId("cfu-source-consistent").checked = false;
    const file = byId("cfu-accounting-file").files[0];
    const status = byId("cfu-accounting-status");
    status.classList.remove("error");
    status.textContent = file ? "Lecture des états du comptable…" : "Aucun document comptable sélectionné.";
    refresh();
    if (!file) return;
    try {
      const text = await file.text();
      if (currentImport !== importSequence || currentYear !== year) return;
      if (/<!DOCTYPE/i.test(text)) throw new Error("Les déclarations DTD ne sont pas acceptées.");
      const parsed = new DOMParser().parseFromString(text, "application/xml");
      if (parsed.getElementsByTagName("parsererror").length) throw new Error("XML mal formé.");
      const root = parsed.documentElement;
      const isAccounting = root.localName === "DocumentComptable" && root.namespaceURI === ns.accounting;
      const matches = isAccounting ? [root] : root.localName === "CompteFinancierUnique" && root.namespaceURI === ns.cfu
        ? Array.from(root.children).filter((node) => node.localName === "DocumentComptable" && node.namespaceURI === ns.accounting) : [];
      if (matches.length !== 1) throw new Error("DocumentComptable ou CFU contenant une seule partie comptable attendu.");
      if (!matches[0].getElementsByTagNameNS(ns.accounting, "LigneComptable").length) throw new Error("Le document ne contient aucune ligne comptable.");
      accounting = matches[0].cloneNode(true);
      const errors = accountingErrors();
      if (errors.length) throw new Error(errors.join(" "));
      status.textContent = `${file.name} reconnu : exercice et SIRET concordants. Les montants restent à rapprocher avec le comptable.`;
    } catch (error) {
      if (currentImport !== importSequence || currentYear !== year) return;
      accounting = null;
      status.textContent = `Import refusé : ${error.message}`;
      status.classList.add("error");
    }
    refresh();
  }

  byId("cfu-accounting-file").addEventListener("change", importAccounting);
  byId("cfu-source-consistent").addEventListener("change", refresh);
  byId("cfu-budget-verified").addEventListener("change", () => { draft.verified = byId("cfu-budget-verified").checked; changed(); });
  byId("cfu-no-investment").addEventListener("change", () => { draft.noInvestment = byId("cfu-no-investment").checked; changed(); });
  byId("cfu-add-info").addEventListener("click", () => { draft.info.push({ Code: "", V: "" }); renderGeneralInfo(); changed(); });
  byId("cfu-add-line").addEventListener("click", () => {
    draft.lines.push({ label: "", bp: "", change: "0", section: "F", fields: { CodRD: "D", Nature: "", ContNat: "", OpBudg: "0", MtReal: "", MtRAR3112: "", MtRARPrec: "0" } });
    renderLines();
    changed();
  });
  document.querySelectorAll("[data-cfu-step]").forEach((button) => button.addEventListener("click", () => showStep(Number(button.dataset.cfuStep))));
  byId("cfu-next").addEventListener("click", () => showStep(Math.min(4, step + 1)));
  byId("cfu-previous").addEventListener("click", () => step === 0 ? navigate("home") : showStep(step - 1));
  byId("cfu-export-budget").addEventListener("click", () => exportXml(false));
  byId("generate-cfu").addEventListener("click", () => exportXml(true));
  byId("cfu-export-report").addEventListener("click", () => {
    const report = [
      `CFU ${year} — RAPPORT DE PRÉPARATION, NON VALIDÉ`,
      byId("cfu-dossier-summary").textContent,
      byId("cfu-budget-origin").textContent,
      "Crédits préremplis à vérifier ; les réalisations ne proviennent pas automatiquement des factures OSCAR.",
      `Résultat de fonctionnement : ${amount(totals("F").result)} ; cumulé : ${amount(totals("F").closing)}.`,
      `Résultat d’investissement : ${amount(totals("I").result)} ; cumulé : ${amount(totals("I").closing)}.`,
      ...draft.lines.map((line) => `${line.label} — ${line.fields.CodRD} ${line.section} ${line.fields.Nature || "compte à compléter"} ; BP ${line.bp} ; modifications ${line.change} ; réalisé ${line.fields.MtReal || "à compléter"} ; RAR ${line.fields.MtRAR3112 || "à compléter"}.`),
      ...cfuSchema.annexes.map((meta) => `${annexTitle(meta)} : ${({ none: "sans objet déclaré", edit: `${draft.annexes[meta.name]?.rows.length} fiche(s) saisie(s)`, totem: "À COMPLÉTER DANS TOTEM — NON EXPORTÉE" })[draft.annexes[meta.name]?.status] || "À EXAMINER"}`),
      "",
      "Copie des saisies du brouillon (hors fichier du comptable) :",
      JSON.stringify(draft, null, 2),
      "",
      ...validate().flatMap((messages, index) => messages.map((message) => `${titles[index]} : ${message}`)),
      ...warnings().map((message) => `ATTENTION : ${message}`),
      storageError,
      "La validation XML réglementaire, le vote, les signatures, le scellement et les transmissions restent à effectuer dans le circuit officiel.",
    ];
    download(report.join("\r\n"), "rapport-preparation.txt", "text/plain;charset=utf-8");
  });

  return {
    open() {
      const selectedYear = byId("exercise").value.trim();
      if (year !== selectedYear) {
        year = selectedYear;
        draft = drafts[year];
        if (!draft) draft = drafts[year] = newDraft(year);
        accounting = null;
        importSequence++;
        byId("cfu-accounting-file").value = "";
        byId("cfu-accounting-status").textContent = "Aucun document comptable sélectionné.";
        byId("cfu-source-consistent").checked = false;
        step = 0;
      }
      byId("cfu-exercise").textContent = year;
      byId("cfu-source-consistent").checked = false;
      renderIdentity();
      renderLines();
      renderReports();
      renderAnnexes();
      renderGeneralInfo();
      byId("cfu-no-investment").checked = draft.noInvestment;
      save();
      showStep(step);
    },
  };
})();
