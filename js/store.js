/**
 * Res Pecuniariae — Store offline-first (LocalStorage + fila de sincronização)
 */

const STORAGE_KEY = "res_pecuniariae_state_v1";

export const DEFAULT_ACCOUNTS = [
  { id: "acc_carteira", nome: "Carteira", tipo: "dinheiro", saldo_inicial: 0, cor: "#10B981", icone: "wallet", ativa: true },
  { id: "acc_banco", nome: "Conta Corrente", tipo: "banco", saldo_inicial: 0, cor: "#3B82F6", icone: "bank", ativa: true },
  { id: "acc_cartao", nome: "Cartão de Crédito", tipo: "cartao", saldo_inicial: 0, cor: "#8B5CF6", icone: "credit-card", ativa: true },
  { id: "acc_poupanca", nome: "Reserva / Poupança", tipo: "investimento", saldo_inicial: 0, cor: "#F59E0B", icone: "piggy-bank", ativa: true }
];

export const DEFAULT_CATEGORIES = [
  { id: "cat_alimentacao", nome: "Alimentação", tipo: "despesa", cor: "#EF4444", icone: "utensils", ativa: true },
  { id: "cat_moradia", nome: "Moradia", tipo: "despesa", cor: "#F97316", icone: "home", ativa: true },
  { id: "cat_transporte", nome: "Transporte", tipo: "despesa", cor: "#EAB308", icone: "car", ativa: true },
  { id: "cat_saude", nome: "Saúde", tipo: "despesa", cor: "#EC4899", icone: "heart", ativa: true },
  { id: "cat_educacao", nome: "Educação", tipo: "despesa", cor: "#6366F1", icone: "book", ativa: true },
  { id: "cat_lazer", nome: "Lazer", tipo: "despesa", cor: "#8B5CF6", icone: "gamepad", ativa: true },
  { id: "cat_compras", nome: "Compras", tipo: "despesa", cor: "#06B6D4", icone: "shopping-bag", ativa: true },
  { id: "cat_assinaturas", nome: "Assinaturas", tipo: "despesa", cor: "#14B8A6", icone: "repeat", ativa: true },
  { id: "cat_outros_desp", nome: "Outros", tipo: "despesa", cor: "#64748B", icone: "tag", ativa: true },
  { id: "cat_salario", nome: "Salário", tipo: "receita", cor: "#10B981", icone: "briefcase", ativa: true },
  { id: "cat_freelance", nome: "Freelance", tipo: "receita", cor: "#22C55E", icone: "laptop", ativa: true },
  { id: "cat_investimentos", nome: "Investimentos", tipo: "receita", cor: "#3B82F6", icone: "trending-up", ativa: true },
  { id: "cat_reembolso", nome: "Reembolso", tipo: "receita", cor: "#0EA5E9", icone: "rotate-ccw", ativa: true },
  { id: "cat_outros_rec", nome: "Outras Receitas", tipo: "receita", cor: "#84CC16", icone: "plus-circle", ativa: true }
];

export const SPREADSHEET_URL = "https://docs.google.com/spreadsheets/d/1Qbv8JlPlcaf0o48u79RDIAXS-gB5FOfAkxp7QQFy6mc/edit";

export function uid(prefix = "id") {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function currentMonthKey() {
  return todayISO().slice(0, 7); // YYYY-MM
}

export function formatBRL(value) {
  const num = Number(value) || 0;
  return num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatDateBR(iso) {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function formatMonthLabel(monthKey) {
  const [y, m] = monthKey.split("-").map(Number);
  const date = new Date(y, m - 1, 1);
  const label = date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function shiftMonth(monthKey, delta) {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function addMonthsToDate(isoDate, monthsToAdd) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const targetMonthIndex = (m - 1) + monthsToAdd;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(d, maxDay);
  return `${targetYear}-${String(targetMonth + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

function createInitialState() {
  return {
    transacoes: [],
    contas: structuredClone(DEFAULT_ACCOUNTS),
    categorias: structuredClone(DEFAULT_CATEGORIES),
    recorrencias: [],
    pendingOps: [],
    settings: {
      scriptUrl: "",
      apiToken: "",
      theme: "dark",
      lastSyncAt: null,
      spreadsheetTitle: ""
    }
  };
}

class Store {
  constructor() {
    this.state = this._load();
    this.listeners = new Set();
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      const base = createInitialState();
      return {
        ...base,
        ...parsed,
        contas: Array.isArray(parsed.contas) && parsed.contas.length ? parsed.contas : base.contas,
        categorias: Array.isArray(parsed.categorias) && parsed.categorias.length ? parsed.categorias : base.categorias,
        transacoes: Array.isArray(parsed.transacoes) ? parsed.transacoes : [],
        recorrencias: Array.isArray(parsed.recorrencias) ? parsed.recorrencias : [],
        pendingOps: Array.isArray(parsed.pendingOps) ? parsed.pendingOps : [],
        settings: { ...base.settings, ...(parsed.settings || {}) }
      };
    } catch {
      return createInitialState();
    }
  }

  _save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    this.listeners.forEach((fn) => fn(this.state));
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  enqueue(op) {
    this.state.pendingOps.push({ ...op, queuedAt: new Date().toISOString() });
  }

  updateSettings(patch) {
    this.state.settings = { ...this.state.settings, ...patch };
    this._save();
  }

  // ---------- Transações ----------

  addTransactions(items) {
    const now = new Date().toISOString();
    const normalized = items.map((t) => ({
      id: t.id || uid("tx"),
      data: t.data || todayISO(),
      tipo: t.tipo || "despesa",
      descricao: (t.descricao || "").trim(),
      valor: Number(t.valor) || 0,
      categoria: t.categoria || "",
      conta: t.conta || "",
      status: t.status || "pago",
      recorrencia_id: t.recorrencia_id || "",
      parcela_atual: Number(t.parcela_atual) || 0,
      parcela_total: Number(t.parcela_total) || 0,
      observacoes: (t.observacoes || "").trim(),
      atualizado_em: now
    }));

    for (const tx of normalized) {
      const idx = this.state.transacoes.findIndex((x) => x.id === tx.id);
      if (idx >= 0) {
        this.state.transacoes[idx] = tx;
      } else {
        this.state.transacoes.push(tx);
      }
    }

    this.enqueue({ type: "upsert", sheet: "Transacoes", items: normalized });
    this._save();
    return normalized;
  }

  /**
   * Cria transação única ou parcelada (Nx)
   * @param {object} data
   * @param {number} installments
   * @param {'total'|'parcela'} splitMode
   */
  createTransactionOrInstallments(data, installments = 1, splitMode = "total") {
    const count = Math.max(1, Math.min(120, Number(installments) || 1));
    if (count === 1) {
      return this.addTransactions([{ ...data, parcela_atual: 0, parcela_total: 0 }]);
    }

    const totalVal = Number(data.valor) || 0;
    const baseParcela = splitMode === "total"
      ? Math.floor((totalVal / count) * 100) / 100
      : Math.round(totalVal * 100) / 100;
    const remainder = splitMode === "total"
      ? Math.round((totalVal - baseParcela * count) * 100) / 100
      : 0;

    const groupId = uid("parc");
    const items = [];
    for (let i = 0; i < count; i++) {
      const val = i === 0 ? Math.round((baseParcela + remainder) * 100) / 100 : baseParcela;
      const dateISO = addMonthsToDate(data.data, i);
      items.push({
        ...data,
        id: uid("tx"),
        data: dateISO,
        valor: val,
        status: i === 0 ? (data.status || "pago") : "pendente",
        recorrencia_id: groupId,
        parcela_atual: i + 1,
        parcela_total: count
      });
    }
    return this.addTransactions(items);
  }

  toggleTransactionStatus(id) {
    const tx = this.state.transacoes.find((x) => x.id === id);
    if (!tx) return null;
    const updated = {
      ...tx,
      status: tx.status === "pago" ? "pendente" : "pago",
      atualizado_em: new Date().toISOString()
    };
    return this.addTransactions([updated])[0];
  }

  deleteTransaction(id) {
    this.state.transacoes = this.state.transacoes.filter((x) => x.id !== id);
    this.enqueue({ type: "delete", sheet: "Transacoes", ids: [id] });
    this._save();
  }

  // ---------- Recorrências ----------

  saveRecurring(rec) {
    const item = {
      id: rec.id || uid("rec"),
      descricao: (rec.descricao || "").trim(),
      tipo: rec.tipo || "despesa",
      valor: Number(rec.valor) || 0,
      categoria: rec.categoria || "",
      conta: rec.conta || "",
      dia_vencimento: Math.max(1, Math.min(31, Number(rec.dia_vencimento) || 1)),
      frequencia: rec.frequencia || "mensal",
      data_inicio: rec.data_inicio || todayISO(),
      data_fim: rec.data_fim || "",
      ativa: rec.ativa !== false
    };
    const idx = this.state.recorrencias.findIndex((r) => r.id === item.id);
    if (idx >= 0) this.state.recorrencias[idx] = item;
    else this.state.recorrencias.push(item);

    this.enqueue({ type: "upsert", sheet: "Recorrencias", items: [item] });
    this._save();
    return item;
  }

  deleteRecurring(id) {
    this.state.recorrencias = this.state.recorrencias.filter((r) => r.id !== id);
    this.enqueue({ type: "delete", sheet: "Recorrencias", ids: [id] });
    this._save();
  }

  /**
   * Gera lançamentos pendentes no mês escolhido para todas as recorrências ativas
   * que ainda não foram geradas naquele mês.
   */
  generateRecurringForMonth(monthKey) {
    const [year, month] = monthKey.split("-").map(Number);
    const maxDay = new Date(year, month, 0).getDate();
    const toCreate = [];

    for (const rec of this.state.recorrencias) {
      if (rec.ativa === false) continue;
      const startMonth = (rec.data_inicio || "1900-01-01").slice(0, 7);
      const endMonth = rec.data_fim ? rec.data_fim.slice(0, 7) : "9999-12";
      if (monthKey < startMonth || monthKey > endMonth) continue;

      // Frequência anual: só gera no mesmo mês de data_inicio
      if (rec.frequencia === "anual") {
        const startM = Number((rec.data_inicio || "2000-01-01").slice(5, 7));
        if (startM !== month) continue;
      }

      const alreadyExists = this.state.transacoes.some(
        (t) => t.recorrencia_id === rec.id && String(t.data).slice(0, 7) === monthKey
      );
      if (alreadyExists) continue;

      const day = Math.min(Number(rec.dia_vencimento) || 1, maxDay);
      const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      toCreate.push({
        id: uid("tx"),
        data: iso,
        tipo: rec.tipo,
        descricao: rec.descricao,
        valor: rec.valor,
        categoria: rec.categoria,
        conta: rec.conta,
        status: "pendente",
        recorrencia_id: rec.id,
        parcela_atual: 0,
        parcela_total: 0,
        observacoes: "Gerado automaticamente (recorrência)"
      });
    }

    if (toCreate.length > 0) {
      this.addTransactions(toCreate);
    }
    return toCreate;
  }

  // ---------- Contas & Categorias ----------

  saveAccount(acc) {
    const item = {
      id: acc.id || uid("acc"),
      nome: (acc.nome || "").trim(),
      tipo: acc.tipo || "banco",
      saldo_inicial: Number(acc.saldo_inicial) || 0,
      cor: acc.cor || "#3B82F6",
      icone: acc.icone || "bank",
      ativa: acc.ativa !== false
    };
    const idx = this.state.contas.findIndex((a) => a.id === item.id);
    if (idx >= 0) this.state.contas[idx] = item;
    else this.state.contas.push(item);

    this.enqueue({ type: "upsert", sheet: "Contas", items: [item] });
    this._save();
    return item;
  }

  deleteAccount(id) {
    this.state.contas = this.state.contas.filter((a) => a.id !== id);
    this.enqueue({ type: "delete", sheet: "Contas", ids: [id] });
    this._save();
  }

  saveCategory(cat) {
    const item = {
      id: cat.id || uid("cat"),
      nome: (cat.nome || "").trim(),
      tipo: cat.tipo || "despesa",
      cor: cat.cor || "#6366F1",
      icone: cat.icone || "tag",
      ativa: cat.ativa !== false
    };
    const idx = this.state.categorias.findIndex((c) => c.id === item.id);
    if (idx >= 0) this.state.categorias[idx] = item;
    else this.state.categorias.push(item);

    this.enqueue({ type: "upsert", sheet: "Categorias", items: [item] });
    this._save();
    return item;
  }

  deleteCategory(id) {
    this.state.categorias = this.state.categorias.filter((c) => c.id !== id);
    this.enqueue({ type: "delete", sheet: "Categorias", ids: [id] });
    this._save();
  }

  // ---------- Sync Merge & Backup ----------

  applyServerData(serverData) {
    if (!serverData) return;
    if (Array.isArray(serverData.transacoes)) this.state.transacoes = serverData.transacoes;
    if (Array.isArray(serverData.contas) && serverData.contas.length > 0) this.state.contas = serverData.contas;
    if (Array.isArray(serverData.categorias) && serverData.categorias.length > 0) this.state.categorias = serverData.categorias;
    if (Array.isArray(serverData.recorrencias)) this.state.recorrencias = serverData.recorrencias;

    this.state.pendingOps = [];
    this.state.settings.lastSyncAt = serverData.syncedAt || new Date().toISOString();
    if (serverData.spreadsheetTitle) {
      this.state.settings.spreadsheetTitle = serverData.spreadsheetTitle;
    }
    this._save();
  }

  exportBackupJSON() {
    const { transacoes, contas, categorias, recorrencias } = this.state;
    return JSON.stringify(
      { exportedAt: new Date().toISOString(), transacoes, contas, categorias, recorrencias },
      null,
      2
    );
  }

  importBackupJSON(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!Array.isArray(parsed.transacoes)) throw new Error("Arquivo de backup inválido.");
    this.state.transacoes = parsed.transacoes;
    if (Array.isArray(parsed.contas) && parsed.contas.length) this.state.contas = parsed.contas;
    if (Array.isArray(parsed.categorias) && parsed.categorias.length) this.state.categorias = parsed.categorias;
    if (Array.isArray(parsed.recorrencias)) this.state.recorrencias = parsed.recorrencias;

    this.enqueue({ type: "upsert", sheet: "Contas", items: this.state.contas });
    this.enqueue({ type: "upsert", sheet: "Categorias", items: this.state.categorias });
    this.enqueue({ type: "upsert", sheet: "Recorrencias", items: this.state.recorrencias });
    this.enqueue({ type: "upsert", sheet: "Transacoes", items: this.state.transacoes });
    this._save();
  }

  // ---------- Cálculos & Resumos ----------

  getAccountBalance(accountId) {
    const acc = this.state.contas.find((a) => a.id === accountId);
    let balance = Number(acc?.saldo_inicial) || 0;
    for (const tx of this.state.transacoes) {
      if (tx.conta !== accountId || tx.status !== "pago") continue;
      if (tx.tipo === "receita") balance += Number(tx.valor) || 0;
      else if (tx.tipo === "despesa") balance -= Number(tx.valor) || 0;
    }
    return Math.round(balance * 100) / 100;
  }

  getTotalBalance() {
    let total = 0;
    for (const acc of this.state.contas) {
      if (acc.ativa === false) continue;
      total += this.getAccountBalance(acc.id);
    }
    return Math.round(total * 100) / 100;
  }

  getMonthSummary(monthKey) {
    let receitas = 0;
    let despesas = 0;
    let receitasPagas = 0;
    let despesasPagas = 0;
    let receitasPendentes = 0;
    let despesasPendentes = 0;

    const list = this.state.transacoes.filter((t) => String(t.data).slice(0, 7) === monthKey);
    for (const tx of list) {
      const v = Number(tx.valor) || 0;
      if (tx.tipo === "receita") {
        receitas += v;
        if (tx.status === "pago") receitasPagas += v;
        else receitasPendentes += v;
      } else {
        despesas += v;
        if (tx.status === "pago") despesasPagas += v;
        else despesasPendentes += v;
      }
    }

    return {
      receitas,
      despesas,
      balanco: receitas - despesas,
      receitasPagas,
      despesasPagas,
      receitasPendentes,
      despesasPendentes,
      count: list.length
    };
  }

  getLastMonthsSeries(endMonthKey, count = 6) {
    const result = [];
    for (let i = count - 1; i >= 0; i--) {
      const mk = shiftMonth(endMonthKey, -i);
      const summary = this.getMonthSummary(mk);
      const [y, m] = mk.split("-").map(Number);
      const shortLabel = new Date(y, m - 1, 1)
        .toLocaleDateString("pt-BR", { month: "short" })
        .replace(".", "");
      result.push({
        monthKey: mk,
        label: shortLabel.charAt(0).toUpperCase() + shortLabel.slice(1),
        receitas: summary.receitas,
        despesas: summary.despesas
      });
    }
    return result;
  }

  getCategoryBreakdown(monthKey, tipo = "despesa") {
    const totals = new Map();
    for (const tx of this.state.transacoes) {
      if (tx.tipo !== tipo) continue;
      if (String(tx.data).slice(0, 7) !== monthKey) continue;
      const key = tx.categoria || "sem_cat";
      totals.set(key, (totals.get(key) || 0) + (Number(tx.valor) || 0));
    }

    const items = [];
    let grandTotal = 0;
    for (const [catId, valor] of totals.entries()) {
      const cat = this.state.categorias.find((c) => c.id === catId || c.nome === catId);
      grandTotal += valor;
      items.push({
        id: catId,
        nome: cat ? cat.nome : "Outros",
        cor: cat ? cat.cor : "#64748B",
        valor
      });
    }

    items.sort((a, b) => b.valor - a.valor);
    return { items, total: grandTotal };
  }
}

export const store = new Store();
