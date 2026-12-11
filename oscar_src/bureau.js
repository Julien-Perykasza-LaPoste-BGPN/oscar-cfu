// Membres du bureau de l'ASA (Paramètres) : mémorisés sur cet appareil, comme les bénéficiaires.
const bureauStorageKey = "asa-bureau-membres-v1";

const bureau = (() => {
  const byId = (id) => document.getElementById(id);
  const roles = ["Président", "Vice-président", "Trésorier", "Secrétaire", "Membre du bureau"];
  let members = [];
  let writable = true;
  let editingId = null;

  try {
    const saved = JSON.parse(localStorage.getItem(bureauStorageKey) || "null");
    if (saved) {
      if (saved.version !== 1 || !Array.isArray(saved.members)) throw new Error("format non reconnu.");
      members = saved.members;
    }
  } catch (error) {
    writable = false;
    byId("bureau-summary").textContent = `Liste des membres illisible : ${error.message} Les données existantes ne seront pas écrasées.`;
  }

  const norm = (value) => String(value ?? "").trim().toLocaleLowerCase("fr-FR").replace(/\s+/g, " ");
  const fullName = (member) => `${member.firstName} ${member.lastName}`;

  function persist() {
    if (!writable) return false;
    try {
      localStorage.setItem(bureauStorageKey, JSON.stringify({ version: 1, members }));
      return true;
    } catch {
      return false;
    }
  }

  function validate(member) {
    const errors = [];
    if (!member.lastName) errors.push("Le nom est obligatoire.");
    if (!member.firstName) errors.push("Le prénom est obligatoire.");
    if (!member.role) errors.push("Le rôle est obligatoire.");
    ["lastName", "firstName", "role"].forEach((key) => { if (member[key].length > 100) errors.push("Nom, prénom et rôle : 100 caractères maximum."); });
    if (member.email && (member.email.length > 256 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(member.email))) errors.push("Courriel invalide (256 caractères maximum).");
    [["phonePrimary", "Téléphone principal"], ["phoneMobile", "Téléphone portable"]].forEach(([key, label]) => {
      if (member[key] && !/^[0-9+().\s-]{6,20}$/.test(member[key])) errors.push(`${label} invalide : 6 à 20 caractères (chiffres, espaces, + . - ( )).`);
    });
    if (member.lastName && member.firstName && members.some((other) => other.id !== member.id && norm(other.lastName) === norm(member.lastName) && norm(other.firstName) === norm(member.firstName))) {
      errors.push("Ce membre existe déjà dans la liste.");
    }
    return [...new Set(errors)];
  }

  function render() {
    const body = byId("bureau-rows");
    body.replaceChildren();
    if (!members.length) {
      const row = body.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 5;
      cell.className = "dashboard-empty";
      cell.textContent = "Aucun membre du bureau renseigné";
    }
    members.forEach((member) => {
      const row = body.insertRow();
      row.insertCell().textContent = `${member.lastName.toLocaleUpperCase("fr-FR")} ${member.firstName}`;
      row.insertCell().textContent = member.role;
      row.insertCell().textContent = member.email || "—";
      row.insertCell().textContent = [member.phonePrimary, member.phoneMobile].filter(Boolean).join(" · ") || "—";
      const actions = row.insertCell();
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "row-action edit";
      edit.textContent = "Modifier";
      edit.setAttribute("aria-label", `Modifier ${fullName(member)}`);
      edit.addEventListener("click", () => openForm(member.id));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "row-action";
      remove.textContent = "Supprimer";
      remove.setAttribute("aria-label", `Supprimer ${fullName(member)}`);
      remove.addEventListener("click", () => removeMember(member.id));
      actions.append(edit, remove);
    });
    const presidents = members.filter((member) => norm(member.role) === "président").length;
    byId("bureau-summary").textContent = `${members.length} membre(s) enregistré(s).${presidents > 1 ? " Attention : plusieurs présidents sont indiqués." : ""}`;
  }

  function closeForm() {
    editingId = null;
    byId("bureau-form").classList.add("hidden");
  }

  function openForm(id) {
    const member = members.find((item) => item.id === id);
    editingId = member ? id : null;
    byId("bureau-form-title").textContent = member ? `Modifier : ${fullName(member)}` : "Ajouter un membre du bureau";
    byId("bureau-lastname").value = member?.lastName || "";
    byId("bureau-firstname").value = member?.firstName || "";
    byId("bureau-role").value = member?.role || "";
    byId("bureau-email").value = member?.email || "";
    byId("bureau-phone").value = member?.phonePrimary || "";
    byId("bureau-mobile").value = member?.phoneMobile || "";
    byId("bureau-error").textContent = "";
    byId("bureau-form").classList.remove("hidden");
    byId("bureau-form").scrollIntoView({ block: "nearest" });
    byId("bureau-lastname").focus();
  }

  async function removeMember(id) {
    const member = members.find((item) => item.id === id);
    if (!member || !await askConfirm("Supprimer un membre", `Supprimer ${fullName(member)} de la liste du bureau ?`)) return;
    const previous = members;
    members = members.filter((item) => item.id !== id);
    if (!persist()) {
      members = previous;
      showToast("Enregistrement impossible sur cet appareil.");
      return;
    }
    if (editingId === id) closeForm();
    render();
    showToast("Membre supprimé.");
  }

  byId("bureau-add").addEventListener("click", () => openForm(null));
  byId("bureau-cancel").addEventListener("click", closeForm);
  byId("bureau-form").addEventListener("input", () => { byId("bureau-error").textContent = ""; });
  byId("bureau-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const value = (id) => byId(id).value.trim().replace(/\s+/g, " ");
    const member = {
      id: editingId || `B-${Date.now().toString(36)}-${members.length}`,
      lastName: value("bureau-lastname"),
      firstName: value("bureau-firstname"),
      role: value("bureau-role"),
      email: byId("bureau-email").value.trim(),
      phonePrimary: value("bureau-phone"),
      phoneMobile: value("bureau-mobile"),
    };
    const errors = validate(member);
    if (errors.length) {
      byId("bureau-error").textContent = errors.join(" ");
      return;
    }
    const previous = members;
    members = editingId ? members.map((item) => (item.id === editingId ? member : item)) : [...members, member];
    if (!persist()) {
      members = previous;
      byId("bureau-error").textContent = writable ? "Enregistrement impossible sur cet appareil." : "Liste illisible : enregistrement bloqué pour ne pas écraser les données existantes.";
      return;
    }
    closeForm();
    render();
    showToast("Membre du bureau enregistré.");
  });

  roles.forEach((role) => byId("bureau-roles").appendChild(new Option(role)));
  render();

  return { members: () => members.map((member) => ({ ...member })) };
})();
