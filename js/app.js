/**
 * Res Pecuniariae — Controlador Principal da Interface (PWA)
 */

import {
  store,
  todayISO,
  currentMonthKey,
  formatBRL,
  formatDateBR,
  formatMonthLabel,
  shiftMonth
} from "./store.js";
import { isConfigured, testConnection, syncNow, scheduleAutoSync } from "./sync.js";
import { renderBarChart, renderDonutChart } from "./charts.js";

const ui = {
  view: "dashboard",
  month: currentMonthKey(),
  syncStatus: "idle", // idle | syncing | ok | error
  filters: {
    search: "",
    tipo: "todos",
    conta: "todas",
    categoria: "todas",
    status: "todos"
  },
  deferredInstallPrompt: null
};

const $view = document.getElementById("viewContainer");
const $monthLabel = document.getElementById("btnCurrentMonth");
const $syncPill = document.getElementById("btnSyncStatus");
const $themeBtn = document.getElementById("btnThemeToggle");
const $modalBackdrop = document.getElementById("modalBackdrop");
const $modalContent = document.getElementById("modalContent");
const $toastContainer = document.getElementById("toastContainer");
const $btnInstallDesktop = document.getElementById("btnInstallDesktop");

function esc(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function toast(message, type = "ok") {
  const el = document.createElement("div");
  el.className = `toast ${type === "error" ? "error" : ""}`;
  el.textContent = message;
  $toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

function setSyncUI(status, errorMsg) {
  ui.syncStatus = status;
  const dotText = $syncPill.querySelector(".sync-text");
  $syncPill.className = "sync-pill";

  if (!isConfigured()) {
    dotText.textContent = "Local";
    return;
  }
  if (status === "syncing") {
    $syncPill.classList.add("syncing");
    dotText.textContent = "Sincronizando...";
  } else if (status === "error") {
    $syncPill.classList.add("error");
    dotText.textContent = "Erro Sync";
    if (errorMsg) toast(errorMsg, "error");
  } else if (store.state.pendingOps.length > 0) {
    $syncPill.classList.add("pending");
    dotText.textContent = `Pendente (${store.state.pendingOps.length})`;
  } else {
    $syncPill.classList.add("synced");
    dotText.textContent = "Sincronizado";
  }
}

function triggerSyncAfterMutation() {
  setSyncUI("idle");
  scheduleAutoSync(setSyncUI);
}

function applyTheme() {
  const theme = store.state.settings.theme || "dark";
  document.documentElement.setAttribute("data-theme", theme);
  $themeBtn.textContent = theme === "dark" ? "☀️" : "🌙";
}

function getAccountName(id) {
  const acc = store.state.contas.find((a) => a.id === id || a.nome === id);
  return acc ? acc.nome : "Sem conta";
}

function getCategory(id) {
  return store.state.categorias.find((c) => c.id === id || c.nome === id) || {
    nome: "Outros",
    cor: "#64748B"
  };
}

// ---------- Modal Helpers ----------

function openModal(html) {
  $modalContent.innerHTML = html;
  $modalBackdrop.classList.remove("hidden");
}

function closeModal() {
  $modalBackdrop.classList.add("hidden");
  $modalContent.innerHTML = "";
}

$modalBackdrop.addEventListener("click", (e) => {
  if (e.target === $modalBackdrop) closeModal();
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$modalBackdrop.classList.contains("hidden")) {
    closeModal();
  }
});

// ---------- Navigation & Render ----------

function setView(viewName) {
  ui.view = viewName;
  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });
  render();
}

function render() {
  $monthLabel.textContent = formatMonthLabel(ui.month);
  setSyncUI(ui.syncStatus);

  if (ui.view === "dashboard") renderDashboard();
  else if (ui.view === "transacoes") renderTransactions();
  else if (ui.view === "recorrencias") renderRecurring();
  else if (ui.view === "contas") renderAccountsAndCategories();
  else if (ui.view === "config") renderConfig();
}

// ---------- View 1: Dashboard ----------

function renderDashboard() {
  const totalBalance = store.getTotalBalance();
  const summary = store.getMonthSummary(ui.month);
  const series = store.getLastMonthsSeries(ui.month, 6);
  const breakdown = store.getCategoryBreakdown(ui.month, "despesa");

  const monthTxs = store.state.transacoes
    .filter((t) => String(t.data).slice(0, 7) === ui.month)
    .sort((a, b) => String(b.data).localeCompare(String(a.data)))
    .slice(0, 6);

  const accountsHtml = store.state.contas
    .filter((a) => a.ativa !== false)
    .map((acc) => {
      const bal = store.getAccountBalance(acc.id);
      return `
        <div class="account-row">
          <div class="account-info">
            <span class="account-badge" style="background:${esc(acc.cor)}"></span>
            <div>
              <div class="account-name">${esc(acc.nome)}</div>
              <div class="account-type">${esc(acc.tipo)}</div>
            </div>
          </div>
          <strong class="${bal >= 0 ? "text-pos" : "text-neg"}">${formatBRL(bal)}</strong>
        </div>
      `;
    })
    .join("");

  const recentHtml = monthTxs.length
    ? monthTxs.map(renderTxItemHtml).join("")
    : `<div class="empty-state">Nenhum lançamento em ${esc(formatMonthLabel(ui.month))}. Clique em <strong>+ Novo Lançamento</strong> para começar.</div>`;

  $view.innerHTML = `
    ${!isConfigured() ? `
      <div class="card" style="border-color: rgba(16,185,129,0.4)">
        <div class="card-title-row">
          <div>
            <div class="card-title">☁️ Conecte sua planilha do Google Drive</div>
            <p style="font-size:13px;color:var(--text-muted);margin-top:4px">
              Seus lançamentos já funcionam offline neste dispositivo. Conecte ao Google Sheets para sincronizar entre Android e Desktop.
            </p>
          </div>
          <button class="btn btn-primary btn-sm" id="btnGoConfig">Configurar Sync</button>
        </div>
      </div>
    ` : ""}

    <section class="kpi-grid">
      <div class="kpi-card">
        <span class="kpi-label">Saldo Consolidado</span>
        <span class="kpi-value ${totalBalance >= 0 ? "text-pos" : "text-neg"}">${formatBRL(totalBalance)}</span>
        <span class="kpi-sub">Contas ativas (efetivado)</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Receitas do Mês</span>
        <span class="kpi-value text-pos">${formatBRL(summary.receitas)}</span>
        <span class="kpi-sub">${summary.receitasPendentes > 0 ? `Pendente: ${formatBRL(summary.receitasPendentes)}` : "Tudo recebido"}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Despesas do Mês</span>
        <span class="kpi-value text-neg">${formatBRL(summary.despesas)}</span>
        <span class="kpi-sub">${summary.despesasPendentes > 0 ? `A pagar: ${formatBRL(summary.despesasPendentes)}` : "Tudo pago"}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Balanço do Mês</span>
        <span class="kpi-value ${summary.balanco >= 0 ? "text-pos" : "text-neg"}">${formatBRL(summary.balanco)}</span>
        <span class="kpi-sub">${summary.count} lançamento(s)</span>
      </div>
    </section>

    <section class="grid-2">
      <div class="card">
        <div class="card-title-row">
          <h3 class="card-title">Receitas vs Despesas (6 meses)</h3>
        </div>
        <div id="barChartBox"></div>
      </div>
      <div class="card">
        <div class="card-title-row">
          <h3 class="card-title">Despesas por Categoria</h3>
        </div>
        <div id="donutChartBox"></div>
      </div>
    </section>

    <section class="grid-2">
      <div class="card">
        <div class="card-title-row">
          <h3 class="card-title">Saldos por Conta</h3>
          <button class="btn btn-secondary btn-sm" id="btnManageAccounts">Gerenciar</button>
        </div>
        <div class="account-list">${accountsHtml}</div>
      </div>
      <div class="card">
        <div class="card-title-row">
          <h3 class="card-title">Lançamentos do Mês</h3>
          <button class="btn btn-secondary btn-sm" id="btnSeeAllTx">Ver todos</button>
        </div>
        <div class="tx-list">${recentHtml}</div>
      </div>
    </section>
  `;

  renderBarChart(document.getElementById("barChartBox"), series);
  renderDonutChart(document.getElementById("donutChartBox"), breakdown);

  document.getElementById("btnGoConfig")?.addEventListener("click", () => setView("config"));
  document.getElementById("btnManageAccounts")?.addEventListener("click", () => setView("contas"));
  document.getElementById("btnSeeAllTx")?.addEventListener("click", () => setView("transacoes"));
  bindTxItemEvents($view);
}

// ---------- View 2: Transações ----------

function renderTxItemHtml(tx) {
  const cat = getCategory(tx.categoria);
  const accName = getAccountName(tx.conta);
  const isPaid = tx.status === "pago";
  const isIncome = tx.tipo === "receita";
  const parcBadge = tx.parcela_total > 1
    ? `<span class="pill pill-parc">${tx.parcela_atual}/${tx.parcela_total}</span>`
    : "";
  const statusBadge = !isPaid ? `<span class="pill pill-pending">Pendente</span>` : "";

  return `
    <div class="tx-item" data-tx-id="${esc(tx.id)}">
      <div class="tx-left">
        <button class="tx-status-btn ${isPaid ? "pago" : ""}" data-action="toggle-status" title="${isPaid ? "Marcar como pendente" : "Marcar como pago"}">
          ${isPaid ? "✓" : ""}
        </button>
        <div class="tx-meta">
          <div class="tx-title">
            <span class="dot" style="background:${esc(cat.cor)}"></span>
            <span>${esc(tx.descricao)}</span>
            ${parcBadge}
            ${statusBadge}
          </div>
          <div class="tx-sub">${formatDateBR(tx.data)} • ${esc(cat.nome)} • ${esc(accName)}</div>
        </div>
      </div>
      <div class="tx-right">
        <span class="tx-amount ${isIncome ? "text-pos" : "text-neg"}">
          ${isIncome ? "+" : "-"} ${formatBRL(tx.valor)}
        </span>
        <div class="tx-actions">
          <button class="icon-btn" data-action="edit-tx" title="Editar">✏️</button>
          <button class="icon-btn" data-action="delete-tx" title="Excluir">🗑️</button>
        </div>
      </div>
    </div>
  `;
}

function bindTxItemEvents(root) {
  root.querySelectorAll("[data-tx-id]").forEach((el) => {
    const id = el.dataset.txId;
    el.querySelector('[data-action="toggle-status"]')?.addEventListener("click", () => {
      store.toggleTransactionStatus(id);
      triggerSyncAfterMutation();
    });
    el.querySelector('[data-action="edit-tx"]')?.addEventListener("click", () => {
      const tx = store.state.transacoes.find((x) => x.id === id);
      if (tx) openTransactionModal(tx);
    });
    el.querySelector('[data-action="delete-tx"]')?.addEventListener("click", () => {
      if (confirm("Excluir este lançamento?")) {
        store.deleteTransaction(id);
        toast("Lançamento excluído.");
        triggerSyncAfterMutation();
      }
    });
  });
}

function renderTransactions() {
  const f = ui.filters;
  const filtered = store.state.transacoes
    .filter((t) => String(t.data).slice(0, 7) === ui.month)
    .filter((t) => f.tipo === "todos" || t.tipo === f.tipo)
    .filter((t) => f.conta === "todas" || t.conta === f.conta)
    .filter((t) => f.categoria === "todas" || t.categoria === f.categoria)
    .filter((t) => f.status === "todos" || t.status === f.status)
    .filter((t) => {
      if (!f.search) return true;
      const q = f.search.toLowerCase();
      return (
        String(t.descricao).toLowerCase().includes(q) ||
        String(t.observacoes || "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => String(b.data).localeCompare(String(a.data)));

  const totalFiltered = filtered.reduce(
    (acc, t) => acc + (t.tipo === "receita" ? Number(t.valor) : -Number(t.valor)),
    0
  );

  $view.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Transações — ${esc(formatMonthLabel(ui.month))}</h2>
        <p>${filtered.length} lançamento(s) • Saldo filtrado: <strong class="${totalFiltered >= 0 ? "text-pos" : "text-neg"}">${formatBRL(totalFiltered)}</strong></p>
      </div>
      <button class="btn btn-primary" id="btnAddTxInline">+ Novo Lançamento</button>
    </div>

    <div class="card">
      <div class="filters-bar">
        <input id="fSearch" class="input" type="search" placeholder="Buscar descrição..." value="${esc(f.search)}" />
        <select id="fTipo" class="select">
          <option value="todos" ${f.tipo === "todos" ? "selected" : ""}>Todos os tipos</option>
          <option value="despesa" ${f.tipo === "despesa" ? "selected" : ""}>Despesas</option>
          <option value="receita" ${f.tipo === "receita" ? "selected" : ""}>Receitas</option>
        </select>
        <select id="fConta" class="select">
          <option value="todas">Todas as contas</option>
          ${store.state.contas.map((a) => `<option value="${esc(a.id)}" ${f.conta === a.id ? "selected" : ""}>${esc(a.nome)}</option>`).join("")}
        </select>
        <select id="fCat" class="select">
          <option value="todas">Todas categorias</option>
          ${store.state.categorias.map((c) => `<option value="${esc(c.id)}" ${f.categoria === c.id ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}
        </select>
        <select id="fStatus" class="select">
          <option value="todos" ${f.status === "todos" ? "selected" : ""}>Pago e Pendente</option>
          <option value="pago" ${f.status === "pago" ? "selected" : ""}>Somente Pagos</option>
          <option value="pendente" ${f.status === "pendente" ? "selected" : ""}>Somente Pendentes</option>
        </select>
      </div>

      <div class="tx-list">
        ${filtered.length ? filtered.map(renderTxItemHtml).join("") : `<div class="empty-state">Nenhuma transação encontrada para os filtros selecionados.</div>`}
      </div>
    </div>
  `;

  document.getElementById("btnAddTxInline").addEventListener("click", () => openTransactionModal());
  document.getElementById("fSearch").addEventListener("input", (e) => { ui.filters.search = e.target.value; renderTransactions(); });
  document.getElementById("fTipo").addEventListener("change", (e) => { ui.filters.tipo = e.target.value; renderTransactions(); });
  document.getElementById("fConta").addEventListener("change", (e) => { ui.filters.conta = e.target.value; renderTransactions(); });
  document.getElementById("fCat").addEventListener("change", (e) => { ui.filters.categoria = e.target.value; renderTransactions(); });
  document.getElementById("fStatus").addEventListener("change", (e) => { ui.filters.status = e.target.value; renderTransactions(); });
  bindTxItemEvents($view);
}

// ---------- View 3: Recorrências & Fixas ----------

function renderRecurring() {
  const list = store.state.recorrencias;
  const fixedExpenses = list.filter((r) => r.ativa !== false && r.tipo === "despesa").reduce((s, r) => s + Number(r.valor || 0), 0);
  const fixedIncome = list.filter((r) => r.ativa !== false && r.tipo === "receita").reduce((s, r) => s + Number(r.valor || 0), 0);

  const itemsHtml = list.length
    ? list.map((rec) => {
        const cat = getCategory(rec.categoria);
        const isInc = rec.tipo === "receita";
        return `
          <div class="tx-item" data-rec-id="${esc(rec.id)}">
            <div class="tx-left">
              <span class="dot" style="background:${esc(cat.cor)}"></span>
              <div class="tx-meta">
                <div class="tx-title">
                  <span>${esc(rec.descricao)}</span>
                  <span class="pill">Dia ${rec.dia_vencimento} • ${esc(rec.frequencia)}</span>
                  ${rec.ativa === false ? `<span class="pill pill-pending">Pausada</span>` : ""}
                </div>
                <div class="tx-sub">${esc(cat.nome)} • ${esc(getAccountName(rec.conta))}</div>
              </div>
            </div>
            <div class="tx-right">
              <strong class="${isInc ? "text-pos" : "text-neg"}">${isInc ? "+" : "-"} ${formatBRL(rec.valor)}</strong>
              <div class="tx-actions">
                <button class="icon-btn" data-action="edit-rec" title="Editar">✏️</button>
                <button class="icon-btn" data-action="del-rec" title="Excluir">🗑️</button>
              </div>
            </div>
          </div>
        `;
      }).join("")
    : `<div class="empty-state">Cadastre suas contas fixas (aluguel, internet, assinaturas) e salário para gerar os lançamentos do mês com 1 clique.</div>`;

  $view.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Contas Fixas e Recorrentes</h2>
        <p>Receitas fixas: <strong class="text-pos">${formatBRL(fixedIncome)}</strong> • Despesas fixas: <strong class="text-neg">${formatBRL(fixedExpenses)}</strong></p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-secondary" id="btnGenRecurring">⚡ Gerar pendentes de ${esc(formatMonthLabel(ui.month))}</button>
        <button class="btn btn-primary" id="btnNewRecurring">+ Nova Recorrência</button>
      </div>
    </div>

    <div class="card">
      <div class="tx-list">${itemsHtml}</div>
    </div>
  `;

  document.getElementById("btnNewRecurring").addEventListener("click", () => openRecurringModal());
  document.getElementById("btnGenRecurring").addEventListener("click", () => {
    const created = store.generateRecurringForMonth(ui.month);
    if (created.length === 0) {
      toast("Todas as recorrências deste mês já foram geradas.");
    } else {
      toast(`${created.length} lançamento(s) gerado(s) para ${formatMonthLabel(ui.month)}!`);
      triggerSyncAfterMutation();
    }
  });

  $view.querySelectorAll("[data-rec-id]").forEach((el) => {
    const id = el.dataset.recId;
    el.querySelector('[data-action="edit-rec"]').addEventListener("click", () => {
      const rec = store.state.recorrencias.find((r) => r.id === id);
      if (rec) openRecurringModal(rec);
    });
    el.querySelector('[data-action="del-rec"]').addEventListener("click", () => {
      if (confirm("Remover esta regra de recorrência? (Lançamentos já gerados permanecem)")) {
        store.deleteRecurring(id);
        toast("Recorrência removida.");
        triggerSyncAfterMutation();
      }
    });
  });
}

// ---------- View 4: Contas & Categorias ----------

function renderAccountsAndCategories() {
  const accountsHtml = store.state.contas.map((acc) => {
    const bal = store.getAccountBalance(acc.id);
    return `
      <div class="account-row" data-acc-id="${esc(acc.id)}">
        <div class="account-info">
          <span class="account-badge" style="background:${esc(acc.cor)}"></span>
          <div>
            <div class="account-name">${esc(acc.nome)}</div>
            <div class="account-type">${esc(acc.tipo)} • Saldo inicial: ${formatBRL(acc.saldo_inicial)}</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <strong class="${bal >= 0 ? "text-pos" : "text-neg"}">${formatBRL(bal)}</strong>
          <button class="icon-btn" data-action="edit-acc" title="Editar">✏️</button>
          <button class="icon-btn" data-action="del-acc" title="Excluir">🗑️</button>
        </div>
      </div>
    `;
  }).join("");

  const catsHtml = store.state.categorias.map((cat) => `
    <div class="account-row" data-cat-id="${esc(cat.id)}">
      <div class="account-info">
        <span class="dot" style="background:${esc(cat.cor)};width:14px;height:14px"></span>
        <div>
          <div class="account-name">${esc(cat.nome)}</div>
          <div class="account-type">${cat.tipo === "receita" ? "Receita" : "Despesa"}</div>
        </div>
      </div>
      <div style="display:flex;gap:6px">
        <button class="icon-btn" data-action="edit-cat" title="Editar">✏️</button>
        <button class="icon-btn" data-action="del-cat" title="Excluir">🗑️</button>
      </div>
    </div>
  `).join("");

  $view.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Contas, Cartões e Categorias</h2>
        <p>Personalize onde seu dinheiro entra e sai.</p>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title-row">
          <h3 class="card-title">Contas e Cartões</h3>
          <button class="btn btn-primary btn-sm" id="btnNewAcc">+ Nova Conta</button>
        </div>
        <div class="account-list">${accountsHtml}</div>
      </div>

      <div class="card">
        <div class="card-title-row">
          <h3 class="card-title">Categorias</h3>
          <button class="btn btn-primary btn-sm" id="btnNewCat">+ Nova Categoria</button>
        </div>
        <div class="account-list">${catsHtml}</div>
      </div>
    </div>
  `;

  document.getElementById("btnNewAcc").addEventListener("click", () => openAccountModal());
  document.getElementById("btnNewCat").addEventListener("click", () => openCategoryModal());

  $view.querySelectorAll("[data-acc-id]").forEach((el) => {
    const id = el.dataset.accId;
    el.querySelector('[data-action="edit-acc"]').addEventListener("click", () => {
      openAccountModal(store.state.contas.find((a) => a.id === id));
    });
    el.querySelector('[data-action="del-acc"]').addEventListener("click", () => {
      if (confirm("Excluir esta conta?")) {
        store.deleteAccount(id);
        toast("Conta removida.");
        triggerSyncAfterMutation();
      }
    });
  });

  $view.querySelectorAll("[data-cat-id]").forEach((el) => {
    const id = el.dataset.catId;
    el.querySelector('[data-action="edit-cat"]').addEventListener("click", () => {
      openCategoryModal(store.state.categorias.find((c) => c.id === id));
    });
    el.querySelector('[data-action="del-cat"]').addEventListener("click", () => {
      if (confirm("Excluir esta categoria?")) {
        store.deleteCategory(id);
        toast("Categoria removida.");
        triggerSyncAfterMutation();
      }
    });
  });
}

// ---------- View 5: Configurações & Sync ----------

function safeColor(color, fallback = "#64748B") {
  return /^#[0-9a-fA-F]{3,8}$/.test(String(color || "").trim()) ? String(color).trim() : fallback;
}

function safeSpreadsheetUrl(url) {
  const clean = String(url || "").trim();
  return clean.startsWith("https://docs.google.com/spreadsheets/") ? clean : "";
}

function renderConfig() {
  const s = store.state.settings;
  const lastSync = s.lastSyncAt
    ? new Date(s.lastSyncAt).toLocaleString("pt-BR")
    : "Nunca sincronizado";
  const sheetLink = safeSpreadsheetUrl(s.spreadsheetUrl);

  $view.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Sincronização com Google Sheets</h2>
        <p>Última sincronização: <strong>${esc(lastSync)}</strong>${s.spreadsheetTitle ? ` • Planilha: ${esc(s.spreadsheetTitle)}` : ""}</p>
      </div>
      ${sheetLink ? `
        <a class="btn btn-secondary" href="${esc(sheetLink)}" target="_blank" rel="noopener noreferrer">
          📄 Abrir Planilha no Drive
        </a>
      ` : ""}
    </div>

    <div class="grid-2">
      <div class="card">
        <h3 class="card-title">Conexão Google Apps Script</h3>
        <form id="formSyncConfig" class="form-grid">
          <div class="form-field full">
            <label for="cfgUrl">URL do App da Web (Google Apps Script)</label>
            <input id="cfgUrl" class="input" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(s.scriptUrl)}" />
          </div>
          <div class="form-field full">
            <label for="cfgToken">Token de Segurança (recomendado — igual ao API_TOKEN no Code.gs)</label>
            <input id="cfgToken" class="input" type="password" placeholder="Defina uma senha forte no Code.gs e repita aqui" value="${esc(s.apiToken)}" />
          </div>
          <div class="form-field full">
            <label for="cfgSheetUrl">Link da sua Planilha no Drive (opcional — apenas atalho)</label>
            <input id="cfgSheetUrl" class="input" type="url" placeholder="https://docs.google.com/spreadsheets/d/..." value="${esc(s.spreadsheetUrl || "")}" />
          </div>
          <div class="form-field full" style="flex-direction:row;flex-wrap:wrap;gap:8px">
            <button type="submit" class="btn btn-primary">Salvar e Testar</button>
            <button type="button" id="btnManualSync" class="btn btn-secondary">🔄 Sincronizar Agora</button>
          </div>
        </form>
      </div>

      <div class="card">
        <h3 class="card-title">Como ativar a sincronização (2 minutos)</h3>
        <ol class="setup-steps">
          <li>Abra sua planilha <strong>Res Pecuniariae - Controle Financeiro</strong> clicando em "Abrir Planilha no Drive".</li>
          <li>No menu superior da planilha, clique em <strong>Extensões → Apps Script</strong>.</li>
          <li>Apague o código inicial, cole todo o conteúdo do arquivo <strong>google-apps-script/Code.gs</strong> e salve.</li>
          <li>Clique em <strong>Implantar → Nova implantação → App da Web</strong>.</li>
          <li>Em <em>Executar como</em> deixe <strong>Eu</strong>, e em <em>Quem pode acessar</em> escolha <strong>Qualquer pessoa</strong>.</li>
          <li>Copie a <strong>URL do App da Web</strong> gerada, cole ao lado e clique em <strong>Salvar e Testar</strong>.</li>
        </ol>
      </div>
    </div>

    <div class="card">
      <h3 class="card-title">Backup Local e Aplicativo</h3>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button id="btnExportJson" class="btn btn-secondary">⬇️ Exportar Backup JSON</button>
        <label class="btn btn-secondary" style="cursor:pointer">
          ⬆️ Importar Backup JSON
          <input id="inputImportJson" type="file" accept="application/json" class="hidden" />
        </label>
        <button id="btnInstallConfig" class="btn btn-primary ${ui.deferredInstallPrompt ? "" : "hidden"}">
          📲 Instalar como App (Android / Desktop)
        </button>
      </div>
    </div>
  `;

  document.getElementById("formSyncConfig").addEventListener("submit", async (e) => {
    e.preventDefault();
    const scriptUrl = document.getElementById("cfgUrl").value.trim();
    const apiToken = document.getElementById("cfgToken").value.trim();
    const spreadsheetUrl = safeSpreadsheetUrl(document.getElementById("cfgSheetUrl").value);
    store.updateSettings({ scriptUrl, apiToken, spreadsheetUrl });

    if (!scriptUrl) {
      toast("URL removida. Modo local ativado.");
      setSyncUI("idle");
      return;
    }

    try {
      setSyncUI("syncing");
      const info = await testConnection(scriptUrl, apiToken);
      store.updateSettings({ spreadsheetTitle: info.spreadsheetTitle || "" });
      toast(`Conectado à planilha "${info.spreadsheetTitle}"!`);
      await syncNow({ onStatus: setSyncUI });
      toast("Dados sincronizados com sucesso!");
    } catch (err) {
      setSyncUI("error", err.message);
    }
  });

  document.getElementById("btnManualSync").addEventListener("click", async () => {
    try {
      await syncNow({ onStatus: setSyncUI });
      toast("Sincronização concluída!");
    } catch (err) {
      toast(err.message, "error");
    }
  });

  document.getElementById("btnExportJson").addEventListener("click", () => {
    const blob = new Blob([store.exportBackupJSON()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `res-pecuniariae-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById("inputImportJson").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      store.importBackupJSON(text);
      toast("Backup importado com sucesso!");
      triggerSyncAfterMutation();
    } catch (err) {
      toast(err.message, "error");
    }
  });

  document.getElementById("btnInstallConfig")?.addEventListener("click", promptInstall);
}

// ---------- Modals ----------

function openTransactionModal(existing = null) {
  let tipo = existing?.tipo || "despesa";
  let modo = "unico"; // unico | parcelado | recorrente

  const renderCategoryOptions = (selectedTipo, selectedId) => {
    const cats = store.state.categorias.filter((c) => c.tipo === selectedTipo && c.ativa !== false);
    return cats
      .map((c) => `<option value="${esc(c.id)}" ${c.id === selectedId ? "selected" : ""}>${esc(c.nome)}</option>`)
      .join("");
  };

  openModal(`
    <div class="modal-header">
      <h3>${existing ? "Editar Lançamento" : "Novo Lançamento"}</h3>
      <button class="icon-btn" id="btnCloseModal" aria-label="Fechar">✕</button>
    </div>

    <div class="segmented" id="segTipo">
      <button type="button" data-tipo="despesa" class="${tipo === "despesa" ? "active despesa" : ""}">Despesa</button>
      <button type="button" data-tipo="receita" class="${tipo === "receita" ? "active receita" : ""}">Receita</button>
    </div>

    ${!existing ? `
      <div class="segmented cols-3" id="segModo">
        <button type="button" data-modo="unico" class="active">Único</button>
        <button type="button" data-modo="parcelado">Parcelado</button>
        <button type="button" data-modo="recorrente">Fixo/Mensal</button>
      </div>
    ` : ""}

    <form id="formTx" class="form-grid">
      <div class="form-field full">
        <label for="txDesc">Descrição</label>
        <input id="txDesc" class="input" required placeholder="Ex: Supermercado, Salário, Notebook..." value="${esc(existing?.descricao || "")}" />
      </div>

      <div class="form-field">
        <label for="txValor" id="lblTxValor">Valor (R$)</label>
        <input id="txValor" class="input" type="number" step="0.01" min="0.01" required placeholder="0,00" value="${existing ? existing.valor : ""}" />
      </div>

      <div class="form-field">
        <label for="txData">Data</label>
        <input id="txData" class="input" type="date" required value="${esc(existing?.data || todayISO())}" />
      </div>

      <div class="form-field">
        <label for="txCat">Categoria</label>
        <select id="txCat" class="select">${renderCategoryOptions(tipo, existing?.categoria)}</select>
      </div>

      <div class="form-field">
        <label for="txConta">Conta / Cartão</label>
        <select id="txConta" class="select">
          ${store.state.contas.filter((a) => a.ativa !== false).map((a) => `<option value="${esc(a.id)}" ${a.id === existing?.conta ? "selected" : ""}>${esc(a.nome)}</option>`).join("")}
        </select>
      </div>

      <div class="form-field">
        <label for="txStatus">Status</label>
        <select id="txStatus" class="select">
          <option value="pago" ${(existing?.status || "pago") === "pago" ? "selected" : ""}>Pago / Recebido</option>
          <option value="pendente" ${existing?.status === "pendente" ? "selected" : ""}>Pendente</option>
        </select>
      </div>

      <div class="form-field hidden" id="wrapParcelas">
        <label for="txParcelas">Nº de Parcelas</label>
        <input id="txParcelas" class="input" type="number" min="2" max="120" value="2" />
      </div>

      <div class="form-field full hidden" id="wrapSplitMode">
        <label for="txSplitMode">O valor informado acima é:</label>
        <select id="txSplitMode" class="select">
          <option value="total">Valor total da compra (dividir em parcelas)</option>
          <option value="parcela">Valor de cada parcela individual</option>
        </select>
      </div>

      <div class="form-field full">
        <label for="txObs">Observações (opcional)</label>
        <input id="txObs" class="input" placeholder="Detalhes adicionais..." value="${esc(existing?.observacoes || "")}" />
      </div>

      <div class="form-field full modal-actions">
        <button type="button" class="btn btn-secondary" id="btnCancelModal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar</button>
      </div>
    </form>
  `);

  document.getElementById("btnCloseModal").addEventListener("click", closeModal);
  document.getElementById("btnCancelModal").addEventListener("click", closeModal);

  const $catSelect = document.getElementById("txCat");
  const $wrapParc = document.getElementById("wrapParcelas");
  const $wrapSplit = document.getElementById("wrapSplitMode");

  document.querySelectorAll("#segTipo button").forEach((btn) => {
    btn.addEventListener("click", () => {
      tipo = btn.dataset.tipo;
      document.querySelectorAll("#segTipo button").forEach((b) => {
        b.className = b.dataset.tipo === tipo ? `active ${tipo}` : "";
      });
      $catSelect.innerHTML = renderCategoryOptions(tipo, "");
    });
  });

  document.querySelectorAll("#segModo button").forEach((btn) => {
    btn.addEventListener("click", () => {
      modo = btn.dataset.modo;
      document.querySelectorAll("#segModo button").forEach((b) => {
        b.classList.toggle("active", b.dataset.modo === modo);
      });
      $wrapParc.classList.toggle("hidden", modo !== "parcelado");
      $wrapSplit.classList.toggle("hidden", modo !== "parcelado");
    });
  });

  document.getElementById("formTx").addEventListener("submit", (e) => {
    e.preventDefault();
    const payload = {
      id: existing?.id,
      tipo,
      descricao: document.getElementById("txDesc").value.trim(),
      valor: Number(document.getElementById("txValor").value),
      data: document.getElementById("txData").value,
      categoria: document.getElementById("txCat").value,
      conta: document.getElementById("txConta").value,
      status: document.getElementById("txStatus").value,
      observacoes: document.getElementById("txObs").value.trim(),
      recorrencia_id: existing?.recorrencia_id || "",
      parcela_atual: existing?.parcela_atual || 0,
      parcela_total: existing?.parcela_total || 0
    };

    if (existing) {
      store.addTransactions([payload]);
      toast("Lançamento atualizado!");
    } else if (modo === "parcelado") {
      const n = Number(document.getElementById("txParcelas").value) || 2;
      const splitMode = document.getElementById("txSplitMode").value;
      store.createTransactionOrInstallments(payload, n, splitMode);
      toast(`${n} parcelas criadas!`);
    } else if (modo === "recorrente") {
      const day = Number(payload.data.slice(8, 10)) || 1;
      const rec = store.saveRecurring({
        descricao: payload.descricao,
        tipo: payload.tipo,
        valor: payload.valor,
        categoria: payload.categoria,
        conta: payload.conta,
        dia_vencimento: day,
        frequencia: "mensal",
        data_inicio: payload.data,
        ativa: true
      });
      store.addTransactions([{ ...payload, recorrencia_id: rec.id }]);
      toast("Lançamento fixo e recorrência criados!");
    } else {
      store.addTransactions([payload]);
      toast("Lançamento adicionado!");
    }

    closeModal();
    triggerSyncAfterMutation();
  });
}

function openRecurringModal(existing = null) {
  let tipo = existing?.tipo || "despesa";
  const renderCatOpts = (t, sel) =>
    store.state.categorias
      .filter((c) => c.tipo === t && c.ativa !== false)
      .map((c) => `<option value="${esc(c.id)}" ${c.id === sel ? "selected" : ""}>${esc(c.nome)}</option>`)
      .join("");

  openModal(`
    <div class="modal-header">
      <h3>${existing ? "Editar Recorrência" : "Nova Conta Fixa / Recorrente"}</h3>
      <button class="icon-btn" id="btnCloseModal">✕</button>
    </div>

    <div class="segmented" id="segRecTipo">
      <button type="button" data-tipo="despesa" class="${tipo === "despesa" ? "active despesa" : ""}">Despesa Fixa</button>
      <button type="button" data-tipo="receita" class="${tipo === "receita" ? "active receita" : ""}">Receita Fixa</button>
    </div>

    <form id="formRec" class="form-grid">
      <div class="form-field full">
        <label>Descrição</label>
        <input id="recDesc" class="input" required placeholder="Ex: Aluguel, Internet, Salário..." value="${esc(existing?.descricao || "")}" />
      </div>
      <div class="form-field">
        <label>Valor (R$)</label>
        <input id="recVal" class="input" type="number" step="0.01" min="0.01" required value="${existing ? existing.valor : ""}" />
      </div>
      <div class="form-field">
        <label>Dia do Vencimento (1-31)</label>
        <input id="recDia" class="input" type="number" min="1" max="31" required value="${existing?.dia_vencimento || 5}" />
      </div>
      <div class="form-field">
        <label>Categoria</label>
        <select id="recCat" class="select">${renderCatOpts(tipo, existing?.categoria)}</select>
      </div>
      <div class="form-field">
        <label>Conta / Cartão</label>
        <select id="recConta" class="select">
          ${store.state.contas.map((a) => `<option value="${esc(a.id)}" ${a.id === existing?.conta ? "selected" : ""}>${esc(a.nome)}</option>`).join("")}
        </select>
      </div>
      <div class="form-field">
        <label>Frequência</label>
        <select id="recFreq" class="select">
          <option value="mensal" ${(existing?.frequencia || "mensal") === "mensal" ? "selected" : ""}>Mensal</option>
          <option value="anual" ${existing?.frequencia === "anual" ? "selected" : ""}>Anual</option>
        </select>
      </div>
      <div class="form-field">
        <label>Status</label>
        <select id="recAtiva" class="select">
          <option value="true" ${existing?.ativa !== false ? "selected" : ""}>Ativa</option>
          <option value="false" ${existing?.ativa === false ? "selected" : ""}>Pausada</option>
        </select>
      </div>
      <div class="form-field full modal-actions">
        <button type="button" class="btn btn-secondary" id="btnCancelModal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar</button>
      </div>
    </form>
  `);

  document.getElementById("btnCloseModal").addEventListener("click", closeModal);
  document.getElementById("btnCancelModal").addEventListener("click", closeModal);
  const $cat = document.getElementById("recCat");

  document.querySelectorAll("#segRecTipo button").forEach((btn) => {
    btn.addEventListener("click", () => {
      tipo = btn.dataset.tipo;
      document.querySelectorAll("#segRecTipo button").forEach((b) => {
        b.className = b.dataset.tipo === tipo ? `active ${tipo}` : "";
      });
      $cat.innerHTML = renderCatOpts(tipo, "");
    });
  });

  document.getElementById("formRec").addEventListener("submit", (e) => {
    e.preventDefault();
    store.saveRecurring({
      id: existing?.id,
      tipo,
      descricao: document.getElementById("recDesc").value.trim(),
      valor: Number(document.getElementById("recVal").value),
      dia_vencimento: Number(document.getElementById("recDia").value),
      categoria: document.getElementById("recCat").value,
      conta: document.getElementById("recConta").value,
      frequencia: document.getElementById("recFreq").value,
      data_inicio: existing?.data_inicio || todayISO(),
      ativa: document.getElementById("recAtiva").value === "true"
    });
    closeModal();
    toast("Recorrência salva!");
    triggerSyncAfterMutation();
  });
}

function openAccountModal(existing = null) {
  openModal(`
    <div class="modal-header">
      <h3>${existing ? "Editar Conta" : "Nova Conta / Cartão"}</h3>
      <button class="icon-btn" id="btnCloseModal">✕</button>
    </div>
    <form id="formAcc" class="form-grid">
      <div class="form-field full">
        <label>Nome</label>
        <input id="accNome" class="input" required placeholder="Ex: Nubank, Itaú, Carteira..." value="${esc(existing?.nome || "")}" />
      </div>
      <div class="form-field">
        <label>Tipo</label>
        <select id="accTipo" class="select">
          <option value="banco" ${(existing?.tipo || "banco") === "banco" ? "selected" : ""}>Banco / Conta Corrente</option>
          <option value="cartao" ${existing?.tipo === "cartao" ? "selected" : ""}>Cartão de Crédito</option>
          <option value="dinheiro" ${existing?.tipo === "dinheiro" ? "selected" : ""}>Dinheiro / Carteira</option>
          <option value="investimento" ${existing?.tipo === "investimento" ? "selected" : ""}>Reserva / Investimento</option>
        </select>
      </div>
      <div class="form-field">
        <label>Saldo Inicial (R$)</label>
        <input id="accSaldo" class="input" type="number" step="0.01" value="${existing ? existing.saldo_inicial : 0}" />
      </div>
      <div class="form-field">
        <label>Cor</label>
        <input id="accCor" class="input" type="color" style="height:42px;padding:4px" value="${esc(existing?.cor || "#3B82F6")}" />
      </div>
      <div class="form-field full modal-actions">
        <button type="button" class="btn btn-secondary" id="btnCancelModal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar</button>
      </div>
    </form>
  `);

  document.getElementById("btnCloseModal").addEventListener("click", closeModal);
  document.getElementById("btnCancelModal").addEventListener("click", closeModal);
  document.getElementById("formAcc").addEventListener("submit", (e) => {
    e.preventDefault();
    store.saveAccount({
      id: existing?.id,
      nome: document.getElementById("accNome").value.trim(),
      tipo: document.getElementById("accTipo").value,
      saldo_inicial: Number(document.getElementById("accSaldo").value) || 0,
      cor: document.getElementById("accCor").value
    });
    closeModal();
    toast("Conta salva!");
    triggerSyncAfterMutation();
  });
}

function openCategoryModal(existing = null) {
  openModal(`
    <div class="modal-header">
      <h3>${existing ? "Editar Categoria" : "Nova Categoria"}</h3>
      <button class="icon-btn" id="btnCloseModal">✕</button>
    </div>
    <form id="formCat" class="form-grid">
      <div class="form-field full">
        <label>Nome</label>
        <input id="catNome" class="input" required placeholder="Ex: Academia, Pets, Dividendos..." value="${esc(existing?.nome || "")}" />
      </div>
      <div class="form-field">
        <label>Tipo</label>
        <select id="catTipo" class="select">
          <option value="despesa" ${(existing?.tipo || "despesa") === "despesa" ? "selected" : ""}>Despesa</option>
          <option value="receita" ${existing?.tipo === "receita" ? "selected" : ""}>Receita</option>
        </select>
      </div>
      <div class="form-field">
        <label>Cor</label>
        <input id="catCor" class="input" type="color" style="height:42px;padding:4px" value="${esc(existing?.cor || "#10B981")}" />
      </div>
      <div class="form-field full modal-actions">
        <button type="button" class="btn btn-secondary" id="btnCancelModal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar</button>
      </div>
    </form>
  `);

  document.getElementById("btnCloseModal").addEventListener("click", closeModal);
  document.getElementById("btnCancelModal").addEventListener("click", closeModal);
  document.getElementById("formCat").addEventListener("submit", (e) => {
    e.preventDefault();
    store.saveCategory({
      id: existing?.id,
      nome: document.getElementById("catNome").value.trim(),
      tipo: document.getElementById("catTipo").value,
      cor: document.getElementById("catCor").value
    });
    closeModal();
    toast("Categoria salva!");
    triggerSyncAfterMutation();
  });
}

// ---------- PWA Install Prompt & Service Worker ----------

async function promptInstall() {
  if (!ui.deferredInstallPrompt) return;
  ui.deferredInstallPrompt.prompt();
  await ui.deferredInstallPrompt.userChoice;
  ui.deferredInstallPrompt = null;
  $btnInstallDesktop.classList.add("hidden");
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  ui.deferredInstallPrompt = e;
  $btnInstallDesktop.classList.remove("hidden");
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

// ---------- Global Event Bindings ----------

document.querySelectorAll("[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => setView(btn.dataset.view));
});

document.getElementById("btnPrevMonth").addEventListener("click", () => {
  ui.month = shiftMonth(ui.month, -1);
  render();
});

document.getElementById("btnNextMonth").addEventListener("click", () => {
  ui.month = shiftMonth(ui.month, 1);
  render();
});

document.getElementById("btnCurrentMonth").addEventListener("click", () => {
  ui.month = currentMonthKey();
  render();
});

document.getElementById("btnNewTxDesktop").addEventListener("click", () => openTransactionModal());
document.getElementById("btnNewTxMobile").addEventListener("click", () => openTransactionModal());
$btnInstallDesktop.addEventListener("click", promptInstall);

$themeBtn.addEventListener("click", () => {
  const next = store.state.settings.theme === "dark" ? "light" : "dark";
  store.updateSettings({ theme: next });
  applyTheme();
});

$syncPill.addEventListener("click", async () => {
  if (!isConfigured()) {
    setView("config");
    return;
  }
  try {
    await syncNow({ onStatus: setSyncUI });
    toast("Sincronizado com Google Sheets!");
  } catch (err) {
    toast(err.message, "error");
  }
});

window.addEventListener("online", () => {
  if (isConfigured() && store.state.pendingOps.length > 0) {
    syncNow({ silent: true, onStatus: setSyncUI });
  }
});

store.subscribe(() => render());

// Boot
applyTheme();
render();
if (isConfigured() && navigator.onLine) {
  syncNow({ silent: true, onStatus: setSyncUI });
}
