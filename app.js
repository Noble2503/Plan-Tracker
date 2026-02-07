/* Plan Progress Tracker (LocalStorage + PWA-ready) */

const STORAGE_KEY = "plans_v1";

const el = (id) => document.getElementById(id);

const state = {
  plans: [],
  editingId: null,
  search: "",
  filter: "all",
  sort: "updated_desc",
};

function uid() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function nowISO() {
  return new Date().toISOString();
}

function loadPlans() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    state.plans = raw ? JSON.parse(raw) : [];
  } catch {
    state.plans = [];
  }
}

function savePlans() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.plans));
}

function parseDate(d) {
  if (!d) return null;
  const dt = new Date(d + "T00:00:00");
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function isOverdue(plan) {
  if (!plan.dueDate) return false;
  if (plan.status === "done") return false;
  const due = parseDate(plan.dueDate);
  if (!due) return false;
  const today = new Date();
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return due < t;
}

function statusLabel(s) {
  if (s === "not_started") return "Not started";
  if (s === "in_progress") return "In progress";
  return "Done";
}

function priorityLabel(p) {
  if (p === 3) return "High";
  if (p === 2) return "Medium";
  return "Low";
}

function computeStats(plans) {
  const total = plans.length;
  const done = plans.filter(p => p.status === "done").length;
  const overdue = plans.filter(p => isOverdue(p)).length;
  const avg = total ? Math.round(plans.reduce((a,p)=>a+(p.progress||0),0) / total) : 0;
  return { total, done, overdue, avg };
}

function applyQuery(plans) {
  const q = state.search.trim().toLowerCase();
  let out = plans;

  if (q) {
    out = out.filter(p => {
      const hay = `${p.title} ${p.category||""} ${p.notes||""}`.toLowerCase();
      return hay.includes(q);
    });
  }

  if (state.filter === "active") {
    out = out.filter(p => p.status !== "done");
  } else if (state.filter === "done") {
    out = out.filter(p => p.status === "done");
  } else if (state.filter === "overdue") {
    out = out.filter(p => isOverdue(p));
  }

  out = [...out].sort((a,b) => {
    if (state.sort === "updated_desc") return (b.updatedAt || "").localeCompare(a.updatedAt || "");
    if (state.sort === "due_asc") {
      const ad = parseDate(a.dueDate)?.getTime() ?? Infinity;
      const bd = parseDate(b.dueDate)?.getTime() ?? Infinity;
      return ad - bd;
    }
    if (state.sort === "progress_desc") return (b.progress||0) - (a.progress||0);
    if (state.sort === "priority_desc") return (b.priority||1) - (a.priority||1);
    return 0;
  });

  return out;
}

function render() {
  const list = el("list");
  list.innerHTML = "";

  const filtered = applyQuery(state.plans);

  const stats = computeStats(state.plans);
  el("stats").innerHTML = `
    <span class="badge">Total: <b>${stats.total}</b></span>
    <span class="badge">Done: <b>${stats.done}</b></span>
    <span class="badge">Overdue: <b>${stats.overdue}</b></span>
    <span class="badge">Average progress: <b>${stats.avg}%</b></span>
  `;

  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "card";
    empty.innerHTML = `<div style="color:var(--muted)">No plans found. Click <b>New Plan</b> to add one.</div>`;
    list.appendChild(empty);
    return;
  }

  filtered.forEach(plan => {
    const card = document.createElement("div");
    card.className = "card plan";

    const overdue = isOverdue(plan);
    const dueText = plan.dueDate ? `Target: ${plan.dueDate}` : "No target date";
    const startText = plan.startDate ? `Start: ${plan.startDate}` : null;

    let tagClass = "tag";
    let tagText = statusLabel(plan.status);
    if (plan.status === "done") { tagClass += " ok"; }
    else if (overdue) { tagClass += " danger"; tagText = "Overdue"; }
    else { tagClass += " warn"; }

    const metaParts = [
      plan.category ? `Category: ${escapeHTML(plan.category)}` : null,
      startText,
      dueText,
      `Priority: ${priorityLabel(plan.priority)}`
    ].filter(Boolean);

    card.innerHTML = `
      <div class="plan-top">
        <div>
          <div class="plan-title">${escapeHTML(plan.title)}</div>
          <div class="plan-meta">${metaParts.map((x,i)=>`
            <span>${x}</span>${i<metaParts.length-1?`<span class="meta-dot">•</span>`:""}
          `).join("")}</div>
        </div>
        <div class="row">
          <span class="${tagClass}">${tagText}</span>
          <button class="btn" data-edit="${plan.id}">Edit</button>
        </div>
      </div>

      <div class="row">
        <div class="progress-wrap">
          <div class="progress" aria-label="progress">
            <div style="width:${plan.progress||0}%"></div>
          </div>
        </div>
        <div class="pct">${plan.progress||0}%</div>
      </div>

      ${plan.notes ? `<div class="notes">${escapeHTML(plan.notes)}</div>` : ""}
    `;

    card.querySelector(`[data-edit="${plan.id}"]`).addEventListener("click", () => openModal(plan.id));
    list.appendChild(card);
  });
}

function escapeHTML(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

/* Modal logic */
function openModal(id = null) {
  state.editingId = id;

  const isEdit = !!id;
  el("modalTitle").textContent = isEdit ? "Edit Plan" : "New Plan";
  el("btnDelete").classList.toggle("hidden", !isEdit);

  const plan = isEdit ? state.plans.find(p => p.id === id) : null;

  el("fTitle").value = plan?.title || "";
  el("fCategory").value = plan?.category || "";
  el("fPriority").value = String(plan?.priority ?? 2);
  el("fStatus").value = plan?.status || "not_started";
  el("fStart").value = plan?.startDate || "";
  el("fDue").value = plan?.dueDate || "";
  el("fProgress").value = String(plan?.progress ?? 0);
  el("progressLabel").textContent = `${el("fProgress").value}%`;
  el("fNotes").value = plan?.notes || "";

  el("modalBackdrop").classList.remove("hidden");
  setTimeout(() => el("fTitle").focus(), 0);
}

function closeModal() {
  el("modalBackdrop").classList.add("hidden");
  state.editingId = null;
}

function upsertPlan(formData) {
  const id = state.editingId;
  const isEdit = !!id;

  const title = formData.title.trim();
  if (!title) return;

  const progress = clampInt(formData.progress, 0, 100);
  const status = formData.status;
  const normalizedStatus = (progress === 100) ? "done" : status;

  const payload = {
    id: isEdit ? id : uid(),
    title,
    category: formData.category.trim() || "",
    priority: clampInt(formData.priority, 1, 3),
    status: normalizedStatus,
    startDate: formData.startDate || "",
    dueDate: formData.dueDate || "",
    progress,
    notes: formData.notes.trim() || "",
    updatedAt: nowISO(),
    createdAt: isEdit ? (state.plans.find(p=>p.id===id)?.createdAt || nowISO()) : nowISO(),
  };

  if (isEdit) {
    const idx = state.plans.findIndex(p => p.id === id);
    if (idx >= 0) state.plans[idx] = payload;
  } else {
    state.plans.unshift(payload);
  }

  savePlans();
  render();
  closeModal();
}

function deletePlan() {
  const id = state.editingId;
  if (!id) return;
  const ok = confirm("Delete this plan?");
  if (!ok) return;
  state.plans = state.plans.filter(p => p.id !== id);
  savePlans();
  render();
  closeModal();
}

function clampInt(v, min, max) {
  const n = parseInt(v, 10);
  if (Number.isNaN(n)) return min;
  return Math.max(min, Math.min(max, n));
}

/* Export / Import */
function exportData() {
  const data = {
    version: 1,
    exportedAt: nowISO(),
    plans: state.plans
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `plans-export-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const json = JSON.parse(String(reader.result));
      const incoming = Array.isArray(json?.plans) ? json.plans : null;
      if (!incoming) throw new Error("Invalid file");
      // Merge by id
      const map = new Map(state.plans.map(p => [p.id, p]));
      incoming.forEach(p => {
        if (p && p.id) map.set(p.id, p);
      });
      state.plans = Array.from(map.values());
      savePlans();
      render();
      alert("Import successful.");
    } catch {
      alert("Could not import. Please select a valid export JSON file.");
    }
  };
  reader.readAsText(file);
}

/* PWA service worker */
async function registerSW() {
  if (!("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("./sw.js");
  } catch {
    // ignore
  }
}

/* Wire up */
function init() {
  loadPlans();
  render();
  registerSW();

  el("btnNew").addEventListener("click", () => openModal());
  el("btnClose").addEventListener("click", closeModal);
  el("btnCancel").addEventListener("click", closeModal);
  el("modalBackdrop").addEventListener("click", (e) => {
    if (e.target === el("modalBackdrop")) closeModal();
  });

  el("fProgress").addEventListener("input", () => {
    el("progressLabel").textContent = `${el("fProgress").value}%`;
    // Auto set status if 100%
    if (parseInt(el("fProgress").value, 10) === 100) el("fStatus").value = "done";
    if (parseInt(el("fProgress").value, 10) > 0 && el("fStatus").value === "not_started") el("fStatus").value = "in_progress";
  });

  el("planForm").addEventListener("submit", (e) => {
    e.preventDefault();
    upsertPlan({
      title: el("fTitle").value,
      category: el("fCategory").value,
      priority: el("fPriority").value,
      status: el("fStatus").value,
      startDate: el("fStart").value,
      dueDate: el("fDue").value,
      progress: el("fProgress").value,
      notes: el("fNotes").value,
    });
  });

  el("btnDelete").addEventListener("click", deletePlan);

  el("search").addEventListener("input", (e) => {
    state.search = e.target.value;
    render();
  });

  el("filter").addEventListener("change", (e) => {
    state.filter = e.target.value;
    render();
  });

  el("sort").addEventListener("change", (e) => {
    state.sort = e.target.value;
    render();
  });

  el("btnExport").addEventListener("click", exportData);

  el("fileImport").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) importData(file);
    e.target.value = "";
  });
}

init();
