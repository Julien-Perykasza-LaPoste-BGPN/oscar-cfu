const bp = (() => {
  const storageKey = "asa-bp-v1";
  const cfuStorageKey = "asa-cfu-ordonnateur-v1";
  const byId = (id) => document.getElementById(id);
  const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
  const titles = ["Préparer", "Dépenses de fonctionnement", "Recettes de fonctionnement", "Investissement", "Résultats de l’an dernier", "Signataires", "Vérifier et générer"];
  const sectionName = { F: "fonctionnement", I: "investissement" };
  const mandatorySheets = "I-A, I-B, I-C1, I-C2, I-C3, II-A, II-C1, II-C2, II-D1, II-D2, III-A, III-A1, III-A2.1, III-A2.2, III-A2.3, III-A3, III-B, III-B1, III-B2, IV-C1.1, IV-C1.2, IV-C1.3 et ARS (arrêté et signatures)";

  const accounts = new Map();
  bpPlan.accounts.forEach(([code, sense, chapter, label]) => accounts.set(`${sense}|${code}`, { code, sense, chapter, label, section: bpPlan.chapters[chapter][0] }));
  [["023", "D"], ["021", "R"]].forEach(([code, sense]) => accounts.set(`${sense}|${code}`, { code, sense, chapter: code, label: bpPlan.chapters[code][1], section: bpPlan.chapters[code][0] }));
  const reserved = new Set(["001", "002", "021", "023"]);

  // Postes courants d'une petite ASA d'espaces verts, avec le compte M57 abrégé déjà choisi.
  const catalogue = [
    ["F", "D", "61521", "Entretien des espaces verts et des terrains", "Tonte, taille, élagage, plantations, réparation de clôtures ou d’allées. Partez des factures de l’an dernier et ajoutez les devis connus."],
    ["F", "D", "611", "Entreprises de service (jardinier, nettoyage…)", "Contrats avec un prestataire qui intervient régulièrement pour l’ASA."],
    ["F", "D", "60611", "Eau (arrosage…)", "Factures d’eau de l’ASA, par exemple pour l’arrosage des espaces verts."],
    ["F", "D", "60612", "Électricité (éclairage…)", "Factures d’électricité de l’ASA."],
    ["F", "D", "60631", "Produits et fournitures d’entretien", "Produits, sacs, petites fournitures consommables."],
    ["F", "D", "60632", "Petit matériel et outillage", "Petit matériel qui ne dure pas (moins de 500 € environ par achat) : sécateur, tuyau, gants."],
    ["F", "D", "6161", "Assurance", "Prime annuelle du contrat d’assurance de l’ASA (responsabilité civile, multirisque)."],
    ["F", "D", "622", "Honoraires (comptable, avocat, expert…)", "Sommes versées à des professionnels pour un conseil ou un service."],
    ["F", "D", "623", "Annonces, convocations, publications", "Impression et diffusion des convocations, comptes rendus ou annonces légales."],
    ["F", "D", "626", "Courrier et télécommunications", "Timbres, envois recommandés, abonnement internet ou téléphone."],
    ["F", "D", "627", "Frais bancaires", "Frais de tenue de compte ou de services bancaires."],
    ["F", "D", "6281", "Cotisations (fédération, association…)", "Adhésion de l’ASA à une fédération ou à une association."],
    ["F", "D", "635", "Impôts et taxes", "Taxe foncière ou autres impôts payés par l’ASA."],
    ["F", "D", "65311", "Indemnité de fonction du président", "Seulement si l’assemblée a décidé d’indemniser le président ; sinon laissez vide."],
    ["F", "D", "6541", "Redevances impayées admises en non-valeur", "Redevances que le comptable n’a pas pu recouvrer et que l’ASA accepte d’abandonner."],
    ["F", "D", "6558", "Autres contributions obligatoires", "Contributions imposées par un texte (à confirmer avec le comptable)."],
    ["F", "D", "65888", "Autres charges diverses", "Petites dépenses de gestion qui ne rentrent dans aucune autre ligne."],
    ["F", "D", "66111", "Intérêts des emprunts", "Intérêts à payer en 2027 si l’ASA a un emprunt (tableau d’amortissement de la banque)."],
    ["F", "D", "022", "Dépenses imprévues", "Réserve pour un besoin non prévu. En M57, elle est en principe limitée à 2 % des dépenses réelles de la section."],
    ["F", "D", "023", "Virement vers l’investissement", "Part des recettes courantes mise de côté pour financer des achats durables. OSCAR la reporte automatiquement en recette d’investissement."],
    ["F", "R", "70686", "Redevances syndicales (cotisations des propriétaires)", "Total que l’ASA va appeler auprès des propriétaires pour 2027 : c’est la principale recette."],
    ["F", "R", "70688", "Autres prestations de services", "Services facturés à des tiers."],
    ["F", "R", "7088", "Autres produits d’activité", "Autres produits liés à l’activité de l’ASA."],
    ["F", "R", "74748", "Subvention d’une commune", "Subvention de fonctionnement versée par une commune (par exemple Orvault)."],
    ["F", "R", "7478", "Subvention d’un autre organisme", "Subvention de fonctionnement versée par un autre organisme public."],
    ["F", "R", "752", "Locations (revenus des immeubles)", "Loyers ou mises à disposition payants de terrains."],
    ["F", "R", "756", "Dons et legs reçus", "Dons reçus par l’ASA."],
    ["F", "R", "7584", "Recouvrement de redevances admises en non-valeur", "Somme finalement encaissée sur une redevance qui avait été abandonnée."],
    ["F", "R", "75888", "Autres produits divers (remboursements…)", "Remboursements d’assurance ou autres recettes occasionnelles."],
    ["F", "R", "7688", "Intérêts du compte et autres produits financiers", "Intérêts reçus sur les fonds placés."],
    ["I", "D", "212", "Aménagements de terrains (plantations, allées, jeux…)", "Travaux qui améliorent durablement les espaces : nouvelles plantations, cheminements, mobilier extérieur fixe."],
    ["I", "D", "2157", "Matériel et outillage technique", "Achat de matériel qui dure plusieurs années : tondeuse, taille-haie, tronçonneuse."],
    ["I", "D", "2183", "Matériel informatique", "Ordinateur, imprimante, logiciel durable."],
    ["I", "D", "2184", "Mobilier de bureau", "Mobilier acheté pour l’ASA."],
    ["I", "D", "2188", "Autres achats durables", "Autre bien qui dure plusieurs années et ne rentre pas dans les lignes ci-dessus."],
    ["I", "D", "1641", "Remboursement du capital des emprunts", "Capital (hors intérêts) à rembourser en 2027, d’après le tableau d’amortissement de la banque."],
    ["I", "D", "020", "Dépenses imprévues d’investissement", "Réserve pour un achat non prévu."],
    ["I", "R", "13148", "Subvention d’équipement d’une commune", "Subvention reçue pour financer un achat ou des travaux."],
    ["I", "R", "1318", "Autre subvention d’équipement", "Subvention d’un autre organisme pour un achat ou des travaux."],
    ["I", "R", "1641", "Nouvel emprunt", "Seulement si l’ASA emprunte en 2027 : montant que la banque versera."],
    ["I", "R", "10222", "FCTVA", "Remboursement partiel de TVA, seulement si l’ASA y est éligible (à demander au comptable)."],
    ["I", "R", "1068", "Excédent de fonctionnement mis en réserve", "Part du résultat de l’année passée affectée à l’investissement. Montant à confirmer avec le comptable."],
  ].filter(([, sense, code]) => accounts.has(`${sense}|${code}`)).map(([section, sense, code, title, help]) => ({ section, sense, code, title, help }));

  let drafts = {};
  let draft;
  let year = "";
  let step = 0;
  let rendered = null;
  let writable = true;
  let storageError = "";
  let sequence = 0;
  let xsdValidationPending = false;
  const inputs = {};

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (saved) {
      if (saved.version !== 1 || !saved.drafts || typeof saved.drafts !== "object") throw new Error("format non reconnu.");
      drafts = saved.drafts;
    }
  } catch (error) {
    writable = false;
    storageError = `Sauvegarde du BP illisible : ${error.message} Les données existantes ne seront pas écrasées.`;
  }

  function newDraft() {
    return { date: isoDate(new Date()), poste: "", nomenclature: TOTEM_NOMENCLATURE_DEFAULT, version: "118", amounts: {}, notes: {}, custom: [], reprise: { mode: "1", resultF: "", resultI: "" },     noInvestment: false, confirmed: false, signataires: null };
      }

      // Prérempli avec le nom de l'ordonnateur des Paramètres (« Prénom Nom, Fonction » : on garde le nom).
      function defaultSignataires() {
        const name = String(readDossierSettings().ordonnateur || "").split(",")[0].trim();
        return name ? [name] : [];
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function cents(value) {
    const text = String(value ?? "").replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
    if (text === "") return null;
    if (!/^[+-]?\d{1,12}(\.\d{1,2})?$/.test(text)) return NaN;
    return Math.round(Number(text) * 100);
  }
  const money = (value) => euro.format(value / 100);
  const decimal = (value) => (value / 100).toFixed(2);
  const keyOf = (section, sense, code) => `${section}|${sense}|${code}`;
  const chapterLabel = (chapter) => `${chapter} · ${bpPlan.chapters[chapter]?.[1] || ""}`;

  function entries() {
    return [...catalogue, ...draft.custom.map((item) => ({ ...item, title: item.label, custom: true }))];
  }

  function saveDraft() {
    if (year) drafts[year] = draft;
    if (writable && year) {
      try {
        localStorage.setItem(storageKey, JSON.stringify({ version: 1, drafts }));
        storageError = "";
      } catch (error) {
        storageError = `Sauvegarde impossible : ${error.message} Gardez cette fenêtre ouverte et téléchargez la fiche de préparation.`;
      }
    }
    const status = byId("bp-save-status");
    status.textContent = storageError || `Brouillon ${year} mémorisé automatiquement sur cet appareil.`;
    status.className = storageError ? "field-error" : "file-help";
  }

  // Résultats 2026 estimés d'après le CFU en cours de saisie, quand tous les montants sont connus.
  function estimatedResults() {
    try {
      const saved = JSON.parse(localStorage.getItem(cfuStorageKey) || "null");
      const previous = saved?.drafts?.[String(Number(year) - 1)];
      if (!previous || !Array.isArray(previous.lines)) return null;
      const result = {};
      for (const section of ["F", "I"]) {
        const report = cents(section === "F" ? previous.reportF : previous.reportI);
        const lines = previous.lines.filter((line) => line.section === section);
        const values = lines.map((line) => cents(line.fields?.MtReal));
        if (report === null || Number.isNaN(report) || !lines.length || values.some((value) => value === null || Number.isNaN(value))) { result[section] = null; continue; }
        result[section] = lines.reduce((sum, line, index) => sum + (line.fields.CodRD === "R" ? values[index] : -values[index]), report);
      }
      return result;
    } catch {
      return null;
    }
  }

  function previousBudget() {
    try {
      const saved = JSON.parse(localStorage.getItem(cfuStorageKey) || "null");
      const previous = saved?.drafts?.[String(Number(year) - 1)];
      if (!previous || !Array.isArray(previous.lines)) return null;
      const map = {};
      previous.lines.forEach((line) => {
        const base = cents(line.bp);
        const change = cents(line.change);
        const chapter = line.fields?.ContNat;
        if (!chapter || !bpPlan.chapters[chapter] || [base, change].some((value) => value === null || Number.isNaN(value))) return;
        const key = keyOf(line.section, line.fields.CodRD, chapter);
        map[key] = (map[key] || 0) + base + change;
      });
      return Object.keys(map).length ? map : null;
    } catch {
      return null;
    }
  }

  // Valeurs de l'année précédente : CFU en cours de saisie, à défaut le budget primitif voté.
  function previousYearDefaults() {
    const previousYear = String(Number(year) - 1);
    const found = {};
    const labelAccounts = new Map(PREVIOUS_BUDGET_2026.lines.map(([label, code, sense]) => [label, { code, sense }]));
    let reportF = "";
    let reportI = "";
    let poste = "";
    const add = (code, sense, value) => {
      const account = accounts.get(`${sense}|${code}`);
      if (!account || reserved.has(code) || !Number.isFinite(value) || value <= 0) return;
      const key = keyOf(account.section, sense, code);
      found[key] = { section: account.section, sense, code, cents: (found[key]?.cents || 0) + value };
    };
    try {
      const previous = JSON.parse(localStorage.getItem(cfuStorageKey) || "null")?.drafts?.[previousYear];
      if (previous && Array.isArray(previous.lines)) {
        poste = String(previous.header?.LibellePoste || "").trim();
        reportF = String(previous.reportF || "").trim();
        reportI = String(previous.reportI || "").trim();
        previous.lines.forEach((line) => {
          const sense = line.fields?.CodRD;
          const nature = String(line.fields?.Nature || "").trim();
          const guess = labelAccounts.get(line.label);
          const code = accounts.has(`${sense}|${nature}`) ? nature : (guess?.sense === sense ? guess.code : "");
          const base = cents(line.bp);
          const change = cents(line.change);
          if (code && [base, change].every((value) => value !== null && !Number.isNaN(value))) add(code, sense, base + change);
        });
      }
    } catch { }
    if (!Object.keys(found).length && previousYear === PREVIOUS_BUDGET_2026.year) {
      PREVIOUS_BUDGET_2026.lines.forEach(([, code, sense, amount]) => add(code, sense, cents(amount)));
    }
    if (previousYear === PREVIOUS_BUDGET_2026.year) {
      if (cents(reportF) === null || Number.isNaN(cents(reportF))) reportF = PREVIOUS_BUDGET_2026.reportF;
      if (cents(reportI) === null || Number.isNaN(cents(reportI))) reportI = PREVIOUS_BUDGET_2026.reportI;
    }
    return { found: Object.values(found), reportF, reportI, poste, previousYear };
  }

  // Comptes supprimés du plan de comptes de l'exercice (TotEM les refuse) et leur remplaçant.
  const renamedAccounts = { "D|6588": "65888", "R|7588": "75888" };

  function migrateRenamedAccounts() {
    Object.entries(renamedAccounts).forEach(([oldKey, newCode]) => {
      const [sense, oldCode] = oldKey.split("|");
      ["F", "I"].forEach((section) => {
        const from = keyOf(section, sense, oldCode);
        const to = keyOf(section, sense, newCode);
        [draft.amounts, draft.notes].forEach((store) => {
          if (from in store) {
            if (!(to in store) || String(store[to] ?? "").trim() === "") store[to] = store[from];
            delete store[from];
          }
        });
      });
      draft.custom = draft.custom.filter((item) => !(item.sense === sense && item.code === oldCode) || !catalogue.some((entry) => entry.section === item.section && entry.sense === sense && entry.code === newCode));
      draft.custom.forEach((item) => {
        if (item.sense === sense && item.code === oldCode && accounts.has(`${sense}|${newCode}`)) { item.code = newCode; item.label = accounts.get(`${sense}|${newCode}`).label; }
      });
    });
  }

  function applyPreviousYearDefaults() {
    if (draft.prefilled) return;
    draft.prefilled = true;
    if (Object.values(draft.amounts).some((value) => String(value ?? "").trim() !== "")) return;
    const defaults = previousYearDefaults();
    if (!defaults.found.length) return;
    defaults.found.forEach(({ section, sense, code, cents: value }) => {
      const key = keyOf(section, sense, code);
      draft.amounts[key] = decimal(value).replace(".", ",");
      if (!draft.notes[key]) draft.notes[key] = `Repris du budget ${defaults.previousYear}`;
      if (!catalogue.some((item) => item.section === section && item.sense === sense && item.code === code) && !draft.custom.some((item) => keyOf(item.section, item.sense, item.code) === key)) {
        draft.custom.push({ section, sense, code, label: accounts.get(`${sense}|${code}`).label });
      }
    });
    if (!defaults.found.some((item) => item.section === "I")) draft.noInvestment = true;
    const reportF = cents(defaults.reportF);
    const reportI = cents(defaults.reportI);
    const estimate = estimatedResults();
    if (estimate && estimate.F !== null && estimate.I !== null) {
      draft.reprise = { mode: "2", resultF: decimal(estimate.F).replace(".", ","), resultI: decimal(estimate.I).replace(".", ",") };
    } else if (reportF !== null && !Number.isNaN(reportF) && reportI !== null && !Number.isNaN(reportI)) {
      draft.reprise = { mode: "2", resultF: defaults.reportF.replace(".", ","), resultI: defaults.reportI.replace(".", ",") };
    }
    draft.confirmed = false;
  }

  function fieldError(meta, value) {
    const text = String(value ?? "").trim();
    if (!text) return meta.required ? "à renseigner" : "";
    if (meta.base === "xs:date") {
      const date = new Date(`${text}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== text) return "date invalide";
    }
    if (meta.maxLength && text.length > Number(meta.maxLength)) return `${meta.maxLength} caractères maximum`;
    if (meta.pattern && !new RegExp(`^(?:${meta.pattern})$`).test(text)) return "format incorrect";
    return "";
  }

  function identity() {
    const settings = readDossierSettings();
    const config = readPesConfig();
    return {
      settings,
      config,
      header: { DteStr: draft.date, LibellePoste: settings.comptable, IdPost: config.codique, LibelleColl: settings.name, IdColl: config.siret, NatCEPL: "Association syndicale autorisée", Departement: "44", CategColloc: "EPCA", TypeEtab: "ASA" },
      budget: { LibelleEtab: settings.budget, IdEtab: config.siret, CodColl: config.codCol, CodBud: config.codBud, Nomenclature: totemNomenclatureOrDefault(draft.nomenclature) },
      block: { NatDec: "01", Exer: year, ProjetBudget: "true", NatVote: "FcIc", BudgPrec: "1", ReprRes: draft.reprise.mode, NatFonc: "1", CodTypBud: "P" },
    };
  }

  function compute() {
    const errors = titles.map(() => []);
    const warnings = [];
    const lines = [];
    const stepOf = (item) => (item.section === "F" ? (item.sense === "D" ? 1 : 2) : 3);

    entries().forEach((item) => {
      const value = cents(draft.amounts[keyOf(item.section, item.sense, item.code)]);
      if (value === null) return;
      if (Number.isNaN(value)) { errors[stepOf(item)].push(`${item.title} : montant illisible. Écrivez par exemple 1250 ou 1 250,50.`); return; }
      if (value < 0) { errors[stepOf(item)].push(`${item.title} : un montant ne peut pas être négatif.`); return; }
      if (value === 0) return;
      const account = accounts.get(`${item.sense}|${item.code}`);
      lines.push({ section: account.section, sense: item.sense, code: item.code, chapter: account.chapter, label: item.title, cents: value, order: item.code === "023" });
    });

    const transfer = lines.find((line) => line.code === "023");
    if (transfer) lines.push({ section: "I", sense: "R", code: "021", chapter: "021", label: "Virement de la section de fonctionnement", cents: transfer.cents, order: true });

    if (draft.reprise.mode !== "1") {
      [["F", "resultF", "002", "Résultat de fonctionnement reporté"], ["I", "resultI", "001", "Solde d’investissement reporté"]].forEach(([section, field, code, label]) => {
        const value = cents(draft.reprise[field]);
        if (value === null) errors[4].push(`${label} : montant à renseigner (0 si le résultat est nul).`);
        else if (Number.isNaN(value)) errors[4].push(`${label} : montant illisible.`);
        else {
          if (value !== 0) lines.push({ section, sense: value > 0 ? "R" : "D", code, chapter: code, label, cents: Math.abs(value), report: true });
        }
      });
    }

    const totals = { F: { D: 0, R: 0 }, I: { D: 0, R: 0 } };
    lines.forEach((line) => { totals[line.section][line.sense] += line.cents; });
    const hasEntered = (section, sense) => lines.some((line) => line.section === section && line.sense === sense && !line.report && !line.order);
    const invested = hasEntered("I", "D") || hasEntered("I", "R");

    const { settings, header, budget, block } = identity();
    const names = { LibellePoste: "Service comptable (Paramètres)", Nomenclature: "Code de nomenclature", DteStr: "Date du document", IdColl: "SIRET de l’ASA (Paramètres)", IdPost: "Code du poste comptable (Paramètres)", CodColl: "Code collectivité (Paramètres)", CodBud: "Code budget (Paramètres)", LibelleColl: "Nom de l’ASA (Paramètres)", LibelleEtab: "Nom du budget (Paramètres)" };
    [["header", header], ["budget", budget], ["block", block]].forEach(([group, values]) => cfuSchema[group].forEach((meta) => {
      const message = fieldError(meta, values[meta.name]);
      if (message) errors[0].push(`${names[meta.name] || meta.label} : ${message}.`);
    }));
    if (!/^\d{4}$/.test(year) || Number(year) < 2001) errors[0].push("Choisissez un exercice valide dans Paramètres.");
    const nomenclatureMessage = totemNomenclatureError(draft.nomenclature, budget.CodColl);
    if (nomenclatureMessage) errors[0].push(`Code de nomenclature : ${nomenclatureMessage}.`);
    if (!/M57/i.test(settings.framework) || !/nature/i.test(settings.vote)) errors[0].push("Ce parcours concerne un budget principal M57 voté par nature. Vérifiez le référentiel dans Paramètres.");
    if (!/^[0-9a-zA-Z+_.]+$/.test(draft.version.trim())) errors[0].push("Version du schéma : format invalide.");

    if (!hasEntered("F", "D")) errors[1].push("Indiquez au moins une dépense de fonctionnement prévue en " + year + ".");
    if (!hasEntered("F", "R")) errors[2].push("Indiquez au moins une recette de fonctionnement prévue en " + year + " (en général les redevances syndicales).");
    if (!invested && !draft.noInvestment) errors[3].push("Indiquez vos investissements prévus, ou cochez « Aucun investissement prévu » si l’ASA n’achète ni ne rembourse rien de durable.");
    if (invested && draft.noInvestment) errors[3].push("Des montants d’investissement sont saisis : décochez « Aucun investissement prévu ».");

    ["F", "I"].forEach((section) => {
      const difference = totals[section].R - totals[section].D;
      const name = section === "F" ? "de fonctionnement" : "d’investissement";
      if (difference > 0) errors[6].push(`Section ${name} non équilibrée : les recettes dépassent les dépenses de ${money(difference)}. Le budget doit être voté en équilibre : ajoutez des dépenses${section === "F" ? " (par exemple un virement vers l’investissement)" : ""} ou réduisez des recettes.`);
      if (difference < 0) errors[6].push(`Section ${name} non équilibrée : il manque ${money(-difference)} de recettes (ou il y a trop de dépenses). Augmentez les recettes ou réduisez les dépenses.`);
    });
    draft.signataires.forEach((name, index) => {
      const message = fieldError({ maxLength: "100" }, name);
      if (message) errors[5].push(`Signataire ${index + 1} : ${message}.`);
    });
    if (!draft.confirmed) errors[6].push("Cochez la case de vérification finale avant de générer le fichier.");

    const unforeseen = ["F", "I"].map((section) => {
      const code = section === "F" ? "022" : "020";
      const reserve = lines.find((line) => line.section === section && line.code === code)?.cents || 0;
      const base = lines.filter((line) => line.section === section && line.sense === "D" && !line.order && !line.report && !["022", "020"].includes(line.code)).reduce((sum, line) => sum + line.cents, 0);
      return { section, reserve, base };
    });
    unforeseen.forEach(({ section, reserve, base }) => {
      if (reserve > 0 && reserve * 50 > base) warnings.push(`Dépenses imprévues de ${sectionName[section]} : ${money(reserve)}, soit plus de 2 % des dépenses réelles (${money(base)}). En M57, le plafond est en principe de 2 % : confirmez avec le comptable.`);
    });
    const previous = previousBudget();
    if (previous) {
      const current = {};
      lines.filter((line) => !line.report && !line.order).forEach((line) => { const key = keyOf(line.section, line.sense, line.chapter); current[key] = (current[key] || 0) + line.cents; });
      Object.entries(previous).forEach(([key, before]) => {
        const [section, sense, chapter] = key.split("|");
        const now = current[key] || 0;
        if (before > 0 && Math.abs(now - before) > 20000 && Math.abs(now - before) * 100 / before > 30) {
          warnings.push(`Chapitre ${chapterLabel(chapter)} (${sectionName[section]}, ${sense === "D" ? "dépenses" : "recettes"}) : ${money(now)} prévus contre ${money(before)} en ${Number(year) - 1}. Notez dans la case « D’où vient ce chiffre ? » pourquoi, pour pouvoir l’expliquer à l’assemblée.`);
        }
      });
    }
    if (bpPlan.exercise !== year) warnings.push(`Les comptes et chapitres proposés proviennent du plan de comptes M57 ${bpPlan.exercise}. TotEM utilise le plan de l’exercice ${year} ; le plan de l’année précédente n’est toléré que s’il n’est pas encore publié et si le BP est créé avant le 1er janvier ${year}. Lancez le contrôle de TotEM (« Aide au contrôle ») après l’import.`);
    if (draft.reprise.mode === "1") warnings.push(`Les résultats de ${Number(year) - 1} ne sont pas repris dans ce budget : ils seront ajoutés plus tard par un budget supplémentaire, après le vote du CFU.`);
    return { errors, warnings, lines, totals, previous };
  }

  let saveTimer = null;
  let refreshFrame = 0;
  // Frappe rapide : l'enregistrement est regroupé (400 ms) et le recalcul limité à une fois par image.
  function flushDraft() {
    if (saveTimer === null) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    saveDraft();
  }

  function change() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveTimer = null; saveDraft(); }, 400);
    if (!refreshFrame) refreshFrame = requestAnimationFrame(() => { refreshFrame = 0; refresh(); });
  }

  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushDraft(); });
  window.addEventListener("pagehide", flushDraft);
  byId("screen-bp").addEventListener("change", flushDraft);

  function textField(parent, label, value, onInput, options = {}) {
    const wrapper = element("div", undefined, `field${options.full ? " full" : ""}`);
    const id = `bp-field-${++sequence}`;
    const labelNode = element("label", label);
    labelNode.htmlFor = id;
    const input = element("input");
    input.id = id;
    input.type = options.type || "text";
    input.value = value;
    if (options.inputMode) input.inputMode = options.inputMode;
    if (options.placeholder) input.placeholder = options.placeholder;
    if (options.maxLength) input.maxLength = options.maxLength;
    input.addEventListener("input", () => onInput(input.value));
    wrapper.append(labelNode, input);
    if (options.hint) wrapper.appendChild(element("span", options.hint, "file-help"));
    parent.appendChild(wrapper);
    return input;
  }

  function selectField(parent, label, options, value, onChange, fieldOptions = {}) {
    const wrapper = element("div", undefined, `field${fieldOptions.full ? " full" : ""}`);
    const id = `bp-field-${++sequence}`;
    const labelNode = element("label", label);
    labelNode.htmlFor = id;
    const select = element("select");
    select.id = id;
    options.forEach(([code, text]) => select.appendChild(new Option(text, code)));
    select.value = value;
    select.addEventListener("change", () => onChange(select.value));
    wrapper.append(labelNode, select);
    if (fieldOptions.hint) wrapper.appendChild(element("span", fieldOptions.hint, "file-help"));
    parent.appendChild(wrapper);
    return select;
  }

  function box(parent, title, lines, className = "recipient-summary") {
    const node = element("div", undefined, className);
    if (title) node.appendChild(element("strong", title));
    lines.forEach((line) => node.appendChild(element("p", line)));
    parent.appendChild(node);
    return node;
  }

  function fold(parent, title, text) {
    const details = element("details");
    details.append(element("summary", title), element("p", text, "file-help"));
    parent.appendChild(details);
  }

  function renderStart(panel) {
    panel.replaceChildren();
    panel.appendChild(element("h2", `1. Préparer le budget ${year}`));
    const columns = element("div", undefined, "bp-two");
    const left = element("div");
    const right = element("div");
    columns.append(left, right);
    panel.appendChild(columns);
    box(left, "À quoi sert le budget primitif (BP) ?", [
      `Le BP est le plan financier de l’année ${year} : ce que l’ASA prévoit de dépenser et d’encaisser. Il est voté par l’assemblée avant d’être appliqué. Rien n’est payé en le saisissant : ce sont des prévisions.`,
    ]);
    const words = element("details");
    words.appendChild(element("summary", "Les mots utiles : fonctionnement, investissement, équilibre"));
    const glossary = element("ul", undefined, "check-list");
    [
      ["Fonctionnement", "la vie courante de l’année : entretien, assurance, honoraires, et les redevances encaissées. Cela revient chaque année."],
      ["Investissement", "ce qui dure plusieurs années : matériel, aménagements durables, et le remboursement du capital d’un emprunt."],
      ["Équilibre", "dans chacune des deux sections, le total des recettes doit être égal au total des dépenses. OSCAR indique l’écart en direct."],
      ["Compte, chapitre", "les « tiroirs » comptables : OSCAR a déjà choisi le bon compte pour chaque poste courant, il suffit de saisir des montants."],
    ].forEach(([term, text]) => {
      const item = element("li", undefined, "check-item");
      item.append(element("span", term, "check-icon"), element("span", ` ${text}`));
      glossary.appendChild(item);
    });
    words.appendChild(glossary);
    left.appendChild(words);
    fold(left, "À rassembler avant de commencer", `Le budget ${Number(year) - 1}, les factures des principaux fournisseurs, les devis et contrats prévus pour ${year}, le montant total des redevances à appeler auprès des propriétaires, le tableau d’amortissement d’un éventuel emprunt, et si possible le résultat estimé de ${Number(year) - 1}.`);
    const settings = readDossierSettings();
    const config = readPesConfig();
    box(right, "Votre dossier (repris des Paramètres)", [
      `${settings.name} · ${settings.budget} · ${settings.framework} · ${settings.vote}. Ordonnateur : ${settings.ordonnateur || "à renseigner"}. Service comptable : ${settings.comptable || "à renseigner"}. SIRET : ${config.siret || "à renseigner"}. Codes collectivité / budget : ${config.codCol || "?"} / ${config.codBud || "?"}. Budget ${year}, année qui suit l’exercice ${settings.exercise} des Paramètres.`,
    ]);
    const link = element("button", "Corriger l’identité ou les codes dans Paramètres", "row-action edit");
    link.type = "button";
    link.addEventListener("click", () => navigate("settings"));
    right.appendChild(link);
    const grid = element("div", undefined, "form-grid");
    textField(grid, "Date du document", draft.date, (value) => { draft.date = value; change(); }, { type: "date" });
    selectField(grid, "Code technique de la maquette TotEM", TOTEM_NOMENCLATURES, draft.nomenclature, (value) => { draft.nomenclature = value; change(); }, { full: true, hint: `Code reconnu par TotEM, proposé par défaut : ${TOTEM_NOMENCLATURE_DEFAULT}. Ce n’est pas le code collectivité des Paramètres.` });
    right.appendChild(grid);
    const details = element("details");
    details.appendChild(element("summary", "Réglages techniques (à ne modifier que sur demande)"));
    const advanced = element("div", undefined, "form-grid");
    textField(advanced, "Version du schéma budgétaire", draft.version, (value) => { draft.version = value; change(); }, { maxLength: 20, hint: "118 : schéma fourni avec OSCAR, à confirmer dans TotEM." });
    details.appendChild(advanced);
    right.appendChild(details);
    panel.appendChild(element("ul", undefined, "check-list cfu-step-errors")).dataset.bpErrors = 0;
  }

  function referenceTable(section, sense) {
    const container = element("div", undefined, "table-wrap");
    container.dataset.bpReference = `${section}|${sense}`;
    return container;
  }

  function renderRows(parent, section, sense) {
    const container = element("div", undefined, "bp-grid");
    entries().filter((item) => item.section === section && item.sense === sense).forEach((item) => {
      const account = accounts.get(`${item.sense}|${item.code}`);
      const key = keyOf(section, sense, item.code);
      const row = element("div", undefined, `bp-row${item.custom ? " custom" : ""}`);
      const text = element("div", undefined, "bp-row-text");
      const tip = window.createHelpTip(`${item.help || "Poste ajouté par vous : indiquez le montant prévu."} (Compte ${item.code}, chapitre ${chapterLabel(account.chapter)})`, `Aide : ${item.title}`);
      text.append(element("strong", item.title), tip);
      const input = element("input");
      input.inputMode = "decimal";
      input.placeholder = "Montant (€)";
      input.setAttribute("aria-label", `${item.title} : montant prévu en ${year} (€)`);
      input.value = draft.amounts[key] ?? "";
      input.addEventListener("input", () => { draft.amounts[key] = input.value; draft.confirmed = false; byId("bp-confirmed").checked = false; change(); });
      inputs[key] = input;
      const noteInput = element("input");
      noteInput.value = draft.notes[key] ?? "";
      noteInput.placeholder = "D’où vient ce chiffre ?";
      noteInput.setAttribute("aria-label", `${item.title} : origine du chiffre (facultatif)`);
      noteInput.addEventListener("input", () => { draft.notes[key] = noteInput.value; saveDraft(); });
      row.append(text, input, noteInput);
      if (item.custom) {
        const remove = element("button", "×", "row-action");
        remove.type = "button";
        remove.title = "Retirer ce poste";
        remove.setAttribute("aria-label", `Retirer le poste ${item.title}`);
        remove.addEventListener("click", async () => {
          if (!await askConfirm("Retirer le poste", `Retirer le poste « ${item.title} » et son montant ?`, "Retirer")) return;
          draft.custom = draft.custom.filter((entry) => keyOf(entry.section, entry.sense, entry.code) !== key);
          delete draft.amounts[key];
          draft.confirmed = false;
          renderPanels();
          change();
        });
        row.appendChild(remove);
      }
      container.appendChild(row);
    });
    parent.appendChild(container);
  }

  function renderCustomPicker(parent, section, sense) {
    const listId = `bp-list-${section}-${sense}`;
    const list = element("datalist");
    list.id = listId;
    [...accounts.values()].filter((account) => account.section === section && account.sense === sense && !reserved.has(account.code) && !catalogue.some((item) => item.section === section && item.sense === sense && item.code === account.code))
      .sort((a, b) => a.code.localeCompare(b.code, "fr", { numeric: true }))
      .forEach((account) => { const option = element("option"); option.value = account.code; option.label = account.label; list.appendChild(option); });
    const details = element("details");
    details.appendChild(element("summary", "Un poste manque dans la liste ? Ajoutez-en un"));
    details.appendChild(element("p", "Tapez un mot (par exemple « assurance ») ou un numéro de compte, puis choisissez dans la liste proposée. Si vous hésitez, laissez le poste de côté et demandez conseil au comptable.", "file-help"));
    const wrapper = element("div", undefined, "form-grid");
    const field = element("div", undefined, "field");
    const id = `bp-field-${++sequence}`;
    const label = element("label", "Compte à ajouter");
    label.htmlFor = id;
    const input = element("input");
    input.id = id;
    input.setAttribute("list", listId);
    input.placeholder = "Mot ou numéro de compte";
    const status = element("span", "", "field-error");
    field.append(label, input, status);
    const add = element("button", "Ajouter ce poste", "button button-outline");
    add.type = "button";
    add.addEventListener("click", () => {
      const code = input.value.trim().split(/\s+/)[0];
      const account = accounts.get(`${sense}|${code}`);
      if (!account || account.section !== section || reserved.has(code)) { status.textContent = "Compte inconnu pour cette liste : choisissez une proposition de la liste."; return; }
      if (entries().some((item) => item.section === section && item.sense === sense && item.code === code)) { status.textContent = "Ce poste est déjà dans la liste ci-dessus."; return; }
      draft.custom.push({ section, sense, code, label: account.label });
      input.value = "";
      status.textContent = "";
      renderPanels();
      change();
    });
    wrapper.append(field, add);
    details.append(list, wrapper);
    parent.appendChild(details);
  }

  function heading(panel, title) {
    panel.replaceChildren();
    panel.appendChild(element("h2", title));
  }

  function sectionBlock(panel, section, sense, heading) {
    panel.appendChild(element("h3", heading));
    panel.appendChild(referenceTable(section, sense));
    renderRows(panel, section, sense);
    renderCustomPicker(panel, section, sense);
    const total = element("div", undefined, "recipient-summary");
    total.dataset.bpTotal = `${section}|${sense}`;
    panel.appendChild(total);
  }

  function renderExpenses(panel) {
    heading(panel, `2. Dépenses de fonctionnement prévues en ${year}`);
    panel.appendChild(element("p", `Indiquez ce que l’ASA pense dépenser sur toute l’année ${year}. Laissez vide ce qui ne vous concerne pas : un montant raisonnable, appuyé sur une facture ou un devis, suffit.`));
    fold(panel, "Comment estimer ?", "Partez de ce qui a été payé l’an dernier (factures), puis ajoutez les hausses connues (nouveau contrat, augmentation de prime). Prévoyez un peu de marge sans surévaluer : toute dépense prévue doit être couverte par des recettes.");
    sectionBlock(panel, "F", "D", "Postes de dépenses");
    panel.appendChild(element("ul", undefined, "check-list cfu-step-errors")).dataset.bpErrors = 1;
  }

  function renderRevenue(panel) {
    heading(panel, `3. Recettes de fonctionnement prévues en ${year}`);
    panel.appendChild(element("p", `Indiquez ce que l’ASA compte encaisser en ${year}. Pour une ASA, l’essentiel vient des redevances syndicales : le total à appeler auprès des propriétaires.`));
    fold(panel, "Comment estimer ?", "Les redevances se calculent en général à partir du total des dépenses à couvrir, réparti entre les propriétaires selon le règlement de l’ASA. En cas d’hésitation, avancez : à l’étape finale, OSCAR indique exactement combien il manque ou combien il y a en trop.");
    sectionBlock(panel, "F", "R", "Postes de recettes");
    panel.appendChild(element("ul", undefined, "check-list cfu-step-errors")).dataset.bpErrors = 2;
  }

  function renderInvestment(panel) {
    heading(panel, `4. Investissement prévu en ${year}`);
    panel.appendChild(element("p", "L’investissement concerne les achats qui durent plusieurs années et le remboursement du capital d’un emprunt."));
    const none = element("label", undefined, "check-row");
    const checkbox = element("input");
    checkbox.type = "checkbox";
    checkbox.id = "bp-no-investment";
    checkbox.checked = draft.noInvestment;
    checkbox.addEventListener("change", () => { draft.noInvestment = checkbox.checked; draft.confirmed = false; byId("bp-confirmed").checked = false; change(); });
    none.htmlFor = checkbox.id;
    none.append(checkbox, element("span", "Aucun investissement prévu : l’ASA n’achète pas de bien durable et ne rembourse pas d’emprunt."));
    panel.appendChild(none);
    sectionBlock(panel, "I", "D", "Dépenses d’investissement");
    sectionBlock(panel, "I", "R", "Recettes d’investissement");
    const transfer = element("div", undefined, "recipient-summary");
    transfer.dataset.bpTransfer = "";
    panel.appendChild(transfer);
    panel.appendChild(element("ul", undefined, "check-list cfu-step-errors")).dataset.bpErrors = 3;
  }

  function renderReprise(panel) {
    panel.replaceChildren();
    const previousYear = Number(year) - 1;
    panel.appendChild(element("h2", `5. Résultats de ${previousYear} à reprendre ?`));
    panel.appendChild(element("p", `À la fin de ${previousYear}, l’ASA a soit un excédent (il lui reste de l’argent), soit un déficit. Ce résultat peut être repris dans le budget ${year}. Ce n’est ni le solde du compte bancaire ni une recette nouvelle.`));
    const options = [
      ["1", "Pas de reprise pour l’instant (le plus simple)", `Choisissez ceci si le CFU ${previousYear} n’est pas encore voté. Les résultats seront ajoutés plus tard, par un budget supplémentaire.`],
      ["2", "Reprise anticipée (avec une estimation)", `Vous reprenez dès maintenant le résultat estimé de ${previousYear}. Le comptable doit vous confirmer ces montants avant le vote.`],
      ["3", `Reprise après le vote du CFU ${previousYear}`, `Choisissez ceci seulement si le CFU ${previousYear} est déjà voté et que les résultats définitifs sont connus.`],
    ];
    options.forEach(([value, title, help]) => {
      const id = `bp-reprise-${value}`;
      const row = element("label", undefined, "check-row");
      row.htmlFor = id;
      const radio = element("input");
      radio.type = "radio";
      radio.name = "bp-reprise";
      radio.id = id;
      radio.value = value;
      radio.checked = draft.reprise.mode === value;
      radio.addEventListener("change", () => { draft.reprise.mode = value; draft.confirmed = false; byId("bp-confirmed").checked = false; toggleReprise(); change(); });
      const text = element("span");
      text.append(element("strong", title), element("br"), document.createTextNode(help));
      row.append(radio, text);
      panel.appendChild(row);
    });
    const fields = element("div", undefined, "form-grid");
    fields.id = "bp-reprise-fields";
    textField(fields, `Résultat de fonctionnement de ${previousYear} (€) : excédent positif, déficit négatif`, draft.reprise.resultF, (value) => { draft.reprise.resultF = value; draft.confirmed = false; byId("bp-confirmed").checked = false; change(); }, { inputMode: "decimal", placeholder: "0,00", hint: "Dépenses et recettes courantes de l’année, plus le report de l’année précédente." });
    textField(fields, `Solde d’investissement de ${previousYear} (€) : excédent positif, besoin négatif`, draft.reprise.resultI, (value) => { draft.reprise.resultI = value; draft.confirmed = false; byId("bp-confirmed").checked = false; change(); }, { inputMode: "decimal", placeholder: "0,00", hint: "Mettez 0 si l’ASA n’a pas d’investissement." });
    panel.appendChild(fields);
    const estimate = element("div", undefined, "recipient-summary");
    estimate.id = "bp-estimate";
    panel.appendChild(estimate);
    panel.appendChild(element("ul", undefined, "check-list cfu-step-errors")).dataset.bpErrors = 4;
  }

  function toggleReprise() {
    byId("bp-reprise-fields")?.classList.toggle("hidden", draft.reprise.mode === "1");
    byId("bp-estimate")?.classList.toggle("hidden", draft.reprise.mode === "1");
  }

  function renderSignataires(panel) {
    panel.replaceChildren();
    panel.appendChild(element("h2", "6. Qui signe l’arrêté du budget ?"));
    panel.appendChild(element("p", "Indiquez les noms et prénoms des personnes qui signeront l’arrêté du budget. OSCAR les place dans les annexes du fichier, à la rubrique « Signatures » (arrêté et signatures) de TotEM, pour que vous n’ayez pas à les ressaisir."));
    panel.appendChild(element("p", "Cette saisie n’appose aucune signature : la signature, le vote et le scellement restent à faire dans TotEM après la délibération. Sans nom, la rubrique reste à compléter dans TotEM.", "file-help"));
    const list = element("div");
    const draw = () => {
      list.replaceChildren();
      draft.signataires.forEach((name, index) => {
        const row = element("div", undefined, "cfu-line-card");
        const grid = element("div", undefined, "form-grid");
        textField(grid, `Nom et prénom du signataire ${index + 1}`, name, (value) => { draft.signataires[index] = value; change(); }, { maxLength: 100, full: true, hint: "Exemple : Julien Perykasza. Ajoutez la fonction seulement si la maquette l’affiche ainsi." });
        const remove = element("button", "Supprimer ce signataire", "row-action");
        remove.type = "button";
        remove.addEventListener("click", () => { draft.signataires.splice(index, 1); draw(); change(); });
        row.append(grid, remove);
        list.appendChild(row);
      });
      if (!draft.signataires.length) list.appendChild(element("p", "Aucun signataire : la rubrique restera vide dans le fichier.", "file-help"));
    };
    draw();
    panel.appendChild(list);
    const add = element("button", "Ajouter un signataire", "button button-outline");
    add.type = "button";
    add.addEventListener("click", () => { draft.signataires.push(""); draw(); change(); });
    panel.appendChild(add);
    panel.appendChild(element("ul", undefined, "check-list cfu-step-errors")).dataset.bpErrors = 5;
  }

  function renderCheck(panel) {
    panel.replaceChildren();
    panel.appendChild(element("h2", "7. Vérifier et générer le fichier"));
    panel.appendChild(element("p", "Voici le budget tel qu’OSCAR l’a compris. Les deux sections doivent être équilibrées pour pouvoir générer le fichier."));
    const summary = element("div", undefined, "table-wrap");
    summary.id = "bp-summary";
    panel.appendChild(summary);
    const helper = element("div");
    helper.id = "bp-helper";
    panel.appendChild(helper);
    panel.appendChild(element("h3", "Points d’attention"));
    const warningList = element("ul", undefined, "check-list");
    warningList.id = "bp-warnings";
    panel.appendChild(warningList);
    panel.appendChild(element("h3", "À corriger avant de continuer"));
    panel.appendChild(element("ul", undefined, "check-list cfu-step-errors")).dataset.bpErrors = 6;
    const confirmation = element("label", undefined, "check-row");
    const checkbox = element("input");
    checkbox.type = "checkbox";
    checkbox.id = "bp-confirmed";
    checkbox.checked = draft.confirmed;
    checkbox.addEventListener("change", () => { draft.confirmed = checkbox.checked; change(); });
    confirmation.htmlFor = checkbox.id;
    confirmation.append(checkbox, element("span", "J’ai relu les montants et vérifié qu’ils s’appuient sur des factures, devis, contrats ou décisions de l’ASA."));
    panel.appendChild(confirmation);
    const exportBox = element("div", undefined, "export-panel cfu-export");
    exportBox.appendChild(element("h2", "Générer les fichiers"));
    exportBox.appendChild(element("p", "Le fichier XML est une préparation : il n’est ni voté, ni signé, ni scellé. Importez-le dans TotEM pour le contrôler, produire la maquette, puis le faire voter, le valider et le sceller."));
    exportBox.appendChild(element("p", "Le scellement se fait dans TotEM uniquement après le vote : sans lui, le flux est rejeté par Actes budgétaires et Hélios. Transmission au préfet par un opérateur ACTES homologué : nature d’acte 5, matière 7.1, XML scellé en type de pièce 99, délibération signée en PDF en type 70.", "file-help"));
    const actions = element("div", undefined, "export-actions");
    const xml = element("button", "Télécharger le XML du BP", "button");
    xml.type = "button";
    xml.id = "bp-export-xml";
    xml.addEventListener("click", exportXml);
    const report = element("button", "Télécharger la fiche de présentation", "button button-outline");
    report.type = "button";
    report.id = "bp-export-report";
    report.addEventListener("click", exportReport);
    actions.append(xml, report);
    exportBox.appendChild(actions);
    const status = element("p", "", "file-help");
    status.id = "bp-export-status";
    exportBox.appendChild(status);
    panel.appendChild(exportBox);
  }

  function renderPanels() {
    const host = byId("bp-panels");
    host.replaceChildren();
    Object.keys(inputs).forEach((key) => delete inputs[key]);
    const renderers = [renderStart, renderExpenses, renderRevenue, renderInvestment, renderReprise, renderSignataires, renderCheck];
    renderers.forEach((render, index) => {
      const panel = element("section", undefined, `cfu-panel${index === step ? "" : " hidden"}`);
      panel.dataset.bpPanel = index;
      host.appendChild(panel);
      render(panel);
    });
    toggleReprise();
  }

  function refresh() {
    if (!draft) return;
    const result = compute();
    const { errors, warnings, lines, totals, previous } = result;
    document.querySelectorAll("[data-bp-total]").forEach((node) => {
      const [section, sense] = node.dataset.bpTotal.split("|");
      const sum = lines.filter((line) => line.section === section && line.sense === sense && !line.report && line.code !== "021").reduce((total, line) => total + line.cents, 0);
      node.textContent = `Total des ${sense === "D" ? "dépenses" : "recettes"} saisies ici : ${money(sum)}`;
    });
    document.querySelectorAll("[data-bp-reference]").forEach((node) => {
      const [section, sense] = node.dataset.bpReference.split("|");
      node.replaceChildren();
      if (!previous) {
        node.classList.add("hidden");
        return;
      }
      const keys = Object.keys(previous).filter((key) => key.startsWith(`${section}|${sense}|`));
      node.classList.toggle("hidden", !keys.length);
      if (!keys.length) return;
      const table = element("table");
      const head = element("tr");
      ["Chapitre", `Budget ${Number(year) - 1} (repère)`, `${year} d’après vos saisies`].forEach((text) => head.appendChild(element("th", text)));
      table.appendChild(element("thead")).appendChild(head);
      const body = element("tbody");
      keys.sort().forEach((key) => {
        const chapter = key.split("|")[2];
        const now = lines.filter((line) => line.section === section && line.sense === sense && line.chapter === chapter && !line.report && !line.order).reduce((total, line) => total + line.cents, 0);
        const row = element("tr");
        row.append(element("td", chapterLabel(chapter)), element("td", money(previous[key]), "amount"), element("td", money(now), "amount"));
        body.appendChild(row);
      });
      table.appendChild(body);
      node.appendChild(table);
    });
    const transfer = lines.find((line) => line.code === "023");
    const transferNode = document.querySelector("[data-bp-transfer]");
    if (transferNode) {
      transferNode.textContent = transfer
        ? `Virement reçu du fonctionnement (ajouté automatiquement en recette d’investissement) : ${money(transfer.cents)}.`
        : "Si vous prévoyez un « Virement vers l’investissement » en dépenses de fonctionnement, il apparaîtra ici automatiquement en recette d’investissement.";
    }
    const estimate = estimatedResults();
    const estimateNode = byId("bp-estimate");
    if (estimateNode) {
      estimateNode.replaceChildren();
      const usable = estimate && estimate.F !== null && estimate.I !== null;
      estimateNode.appendChild(element("p", usable
        ? `D’après le CFU ${Number(year) - 1} que vous préparez dans OSCAR : fonctionnement ${money(estimate.F)}, investissement ${money(estimate.I)} (avant restes à réaliser). Estimation à faire confirmer par le comptable.`
        : `OSCAR ne peut pas encore estimer ces résultats : le CFU ${Number(year) - 1} n’est pas assez avancé (réalisations manquantes). Demandez les résultats provisoires au comptable.`));
      if (usable) {
        const use = element("button", "Utiliser ces montants", "button button-outline");
        use.type = "button";
        use.addEventListener("click", () => {
          draft.reprise.resultF = decimal(estimate.F).replace(".", ",");
          draft.reprise.resultI = decimal(estimate.I).replace(".", ",");
          draft.confirmed = false;
          renderPanels();
          change();
        });
        estimateNode.appendChild(use);
      }
    }

    const summary = byId("bp-summary");
    if (summary) {
      summary.replaceChildren();
      const table = element("table");
      const head = element("tr");
      ["Section", "Dépenses", "Recettes", "Écart"].forEach((text) => head.appendChild(element("th", text)));
      table.appendChild(element("thead")).appendChild(head);
      const body = element("tbody");
      ["F", "I"].forEach((section) => {
        const difference = totals[section].R - totals[section].D;
        const row = element("tr");
        row.append(element("td", section === "F" ? "Fonctionnement" : "Investissement"), element("td", money(totals[section].D), "amount"), element("td", money(totals[section].R), "amount"), element("td", difference === 0 ? "Équilibrée" : `${difference > 0 ? "Trop de recettes : " : "Recettes manquantes : "}${money(Math.abs(difference))}`, "amount"));
        body.appendChild(row);
      });
      table.appendChild(body);
      summary.appendChild(table);
    }
    const helper = byId("bp-helper");
    if (helper) {
      helper.replaceChildren();
      const surplus = totals.F.R - totals.F.D;
      if (surplus > 0) {
        helper.appendChild(element("p", `Il reste ${money(surplus)} de recettes de fonctionnement non utilisées. Vous pouvez les mettre de côté pour l’investissement.`, "file-help"));
        const button = element("button", `Affecter ${money(surplus)} au virement vers l’investissement`, "button button-outline");
        button.type = "button";
        button.addEventListener("click", () => {
          const key = keyOf("F", "D", "023");
          const current = cents(draft.amounts[key]);
          draft.amounts[key] = decimal((Number.isNaN(current) || current === null ? 0 : current) + surplus).replace(".", ",");
          if (inputs[key]) inputs[key].value = draft.amounts[key];
          draft.confirmed = false;
          byId("bp-confirmed").checked = false;
          change();
        });
        helper.appendChild(button);
      }
    }
    const warningList = byId("bp-warnings");
    if (warningList) {
      warningList.replaceChildren(...warnings.map((message) => element("li", message, "check-item warn")));
      if (!warnings.length) warningList.appendChild(element("li", "Aucun point d’attention.", "check-item"));
    }
    document.querySelectorAll("[data-bp-errors]").forEach((list) => {
      const index = Number(list.dataset.bpErrors);
      const messages = index === titles.length - 1 ? errors.flatMap((items, itemStep) => items.map((message) => (itemStep === index ? message : `${titles[itemStep]} : ${message}`))) : errors[index];
      fillMessages(list, messages);
      if (!messages.length) list.appendChild(element("li", "Rien à corriger sur cette étape.", "check-item"));
    });
    const exportButton = byId("bp-export-xml");
    if (exportButton) exportButton.disabled = xsdValidationPending || errors.some((items) => items.length > 0);
    document.querySelectorAll("[data-bp-step]").forEach((button) => {
      button.dataset.state = errors[Number(button.dataset.bpStep)].length ? "todo" : "ok";
    });
  }

  function nodesFor(metas, record) {
    return metas.filter((meta) => !meta.children && record[meta.name] !== undefined && String(record[meta.name]).trim() !== "").map((meta) => xv(meta.name, String(record[meta.name]).trim()));
  }

  function budgetXml(result) {
    const values = identity();
    const signataires = draft.signataires.map((name) => name.trim()).filter(Boolean);
    // TotEM refuse NatVoteFonc/NatVoteInv à l'import (balises qu'il ajoute lui-même) : on émet NatVote, absent de cfuSchema.block.
    const blockMetas = cfuSchema.block.flatMap((meta) => (meta.name === "ProjetBudget" ? [meta, { name: "NatVote" }] : [meta]));
    // Projet de budget : TotEM lit MtPropNouv (et non MtPrev) pour les totaux, reports 001/002 compris. MtRARPrec est servi dès qu'il y a reprise des résultats.
    const rar = draft.reprise.mode !== "1" ? { MtRARPrec: "0" } : {};
    const budgetLines = [...result.lines].sort((a, b) => (a.section === b.section ? 0 : a.section === "F" ? -1 : 1) || (a.sense === b.sense ? 0 : a.sense === "D" ? -1 : 1) || a.code.localeCompare(b.code, "fr", { numeric: true })).map((line) => {
      const amount = decimal(line.cents);
      const record = line.report
        ? { Nature: line.code, LibCpte: line.label, CodRD: line.sense, ...rar, MtPropNouv: amount, MtPrev: amount, CredOuv: amount, OpBudg: "0" }
        : { Nature: line.code, LibCpte: line.label.slice(0, 100), ContNat: line.chapter, CodRD: line.sense, ...rar, MtPropNouv: amount, MtPrev: amount, CredOuv: amount, OpBudg: line.order ? "1" : "0", TypOpBudg: line.order ? "2" : "" };
      return xg("LigneBudget", nodesFor(cfuSchema.line, record));
    });
    return `<?xml version="1.0" encoding="UTF-8"?>\n${serializeXml(xg("DocumentBudgetaire", [
      xv("VersionSchema", draft.version.trim()),
      xg("EnTeteDocBudgetaire", nodesFor(cfuSchema.header, values.header)),
      xg("Budget", [
        xg("EnTeteBudget", nodesFor(cfuSchema.budget, values.budget)),
        xg("BlocBudget", nodesFor(blockMetas, values.block)),
        xg("InformationsGenerales", []),
        ...budgetLines,
        signataires.length ? xg("Annexes", [xg("DATA_SIGNATAIRE", signataires.map((name) => xg("SIGNATAIRE", [xv("Signataire", name)])))]) : null,
      ]),
    ], { xmlns: "http://www.minefi.gouv.fr/cp/demat/docbudgetaire" }))}`;
  }

  function download(text, name, mime = "application/xml;charset=utf-8") {
    const link = document.createElement("a");
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportXml() {
    const result = compute();
    const status = byId("bp-export-status");
    const blocking = result.errors.flat();
    if (blocking.length) {
      status.textContent = `Génération impossible : ${blocking[0]}`;
      return;
    }
    let xml;
    try {
      xml = budgetXml(result);
      if (new DOMParser().parseFromString(xml, "application/xml").getElementsByTagName("parsererror").length) throw new Error("un champ contient un caractère interdit en XML. Vérifiez les textes saisis.");
    } catch (error) {
      status.textContent = `Génération impossible : ${error.message}`;
      return;
    }
    xsdValidationPending = true;
    refresh();
    let validation;
    try {
      validation = await outils.validateXsd(xml, "budgetaire");
    } catch (error) {
      status.textContent = `Export bloqué : ${error.message}`;
      return;
    } finally {
      xsdValidationPending = false;
      refresh();
    }
    download(xml, `BP_${year}_preparation.xml`);
    const warning = validation.warning ? ` Avertissement : ${validation.warning}` : "";
    status.textContent = `XML de préparation généré et validé localement par le XSD 1.0.21. Importez-le dans TotEM pour le contrôler et compléter les états obligatoires avant le vote. Téléchargez aussi la fiche de présentation.${warning}`;
  }

  function exportReport() {
    const result = compute();
    const settings = readDossierSettings();
    const rows = (section, sense) => result.lines.filter((line) => line.section === section && line.sense === sense).sort((a, b) => a.code.localeCompare(b.code, "fr", { numeric: true }))
      .map((line) => `  ${line.code.padEnd(7)} ${line.label} (chapitre ${line.chapter}) : ${money(line.cents)}${draft.notes[keyOf(line.section, line.sense, line.code)] ? ` — ${draft.notes[keyOf(line.section, line.sense, line.code)]}` : ""}`);
    const report = [
      `BUDGET PRIMITIF ${year} — FICHE DE PRÉSENTATION POUR LE VOTE (préparation, non votée)`,
      `${settings.name} · ${settings.budget} · ${settings.framework} · ${settings.vote}`,
      `Établie le ${draft.date}.`,
      "",
      "SECTION DE FONCTIONNEMENT",
      " Dépenses :", ...rows("F", "D"), `  Total des dépenses : ${money(result.totals.F.D)}`,
      " Recettes :", ...rows("F", "R"), `  Total des recettes : ${money(result.totals.F.R)}`,
      "",
      "SECTION D’INVESTISSEMENT",
      " Dépenses :", ...rows("I", "D"), `  Total des dépenses : ${money(result.totals.I.D)}`,
      " Recettes :", ...rows("I", "R"), `  Total des recettes : ${money(result.totals.I.R)}`,
      "",
      `Reprise des résultats ${Number(year) - 1} : ${{ 1: "aucune pour l’instant (budget supplémentaire à prévoir)", 2: "reprise anticipée", 3: "après vote du CFU" }[draft.reprise.mode]}.`,
      "",
      ...result.warnings.map((message) => `ATTENTION : ${message}`),
      ...result.errors.flat().map((message) => `À CORRIGER : ${message}`),
      "",
      `États obligatoires de la maquette BP à contrôler ou compléter dans TotEM : ${mandatorySheets}.`,
      `Signataires préremplis par OSCAR dans l’arrêté : ${draft.signataires.map((name) => name.trim()).filter(Boolean).join(", ") || "aucun (à compléter dans TotEM)"}.`,
      "Le vote, la signature, le scellement et les transmissions restent à effectuer dans le circuit officiel.",
      "Scellement dans TotEM uniquement après le vote (sans lui, le flux est rejeté par Actes budgétaires et Hélios). Transmission au préfet par un opérateur ACTES homologué : nature d'acte 5, matière 7.1, XML scellé en type de pièce 99, délibération PDF signée en type 70.",
      storageError,
    ];
    download(report.join("\r\n"), `BP_${year}_fiche-presentation.txt`, "text/plain;charset=utf-8");
  }

  function showStep(index) {
    step = index;
    document.querySelectorAll("[data-bp-panel]").forEach((panel) => panel.classList.toggle("hidden", Number(panel.dataset.bpPanel) !== step));
    document.querySelectorAll("[data-bp-step]").forEach((button) => button.setAttribute("aria-current", Number(button.dataset.bpStep) === step ? "step" : "false"));
    byId("bp-previous").textContent = step === 0 ? "← Accueil" : "← Précédent";
    byId("bp-next").classList.toggle("hidden", step === titles.length - 1);
    refresh();
  }

  function renderSteps() {
    const nav = byId("bp-steps");
    nav.replaceChildren();
    titles.forEach((title, index) => {
      const button = element("button", `${index + 1}. ${title}`, "button button-outline");
      button.type = "button";
      button.dataset.bpStep = index;
      button.addEventListener("click", () => showStep(index));
      nav.appendChild(button);
    });
  }

  byId("bp-next").addEventListener("click", () => showStep(Math.min(titles.length - 1, step + 1)));
  byId("bp-previous").addEventListener("click", () => (step === 0 ? navigate("home") : showStep(step - 1)));
  renderSteps();

  return {
    open() {
      const exercise = Number(readDossierSettings().exercise);
      const target = Number.isInteger(exercise) ? String(exercise + 1) : "";
      if (rendered !== target) {
        year = target;
        draft = drafts[year] || (year ? (drafts[year] = newDraft()) : newDraft());
        draft.reprise = draft.reprise || { mode: "1", resultF: "", resultI: "" };
        draft.nomenclature = totemNomenclatureOrDefault(draft.nomenclature);
        draft.custom = draft.custom || [];
        draft.amounts = draft.amounts || {};
        draft.notes = draft.notes || {};
        if (!Array.isArray(draft.signataires)) draft.signataires = defaultSignataires();
        migrateRenamedAccounts();
        applyPreviousYearDefaults();
        rendered = target;
        step = 0;
        renderPanels();
      }
      byId("bp-exercise").textContent = year || "?";
      saveDraft();
      showStep(step);
    },
  };
})();
