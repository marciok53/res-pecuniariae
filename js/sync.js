/**
 * Res Pecuniariae — Cliente de Sincronização com Google Apps Script
 * Usa Content-Type: text/plain;charset=utf-8 no POST para evitar preflight CORS no Apps Script.
 */

import { store } from "./store.js";

let syncing = false;
let autoSyncTimer = null;

async function postToScript(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
    redirect: "follow"
  });
  if (!response.ok) {
    throw new Error(`Erro HTTP ${response.status} ao comunicar com Google Sheets.`);
  }
  const data = await response.json();
  if (!data || data.ok === false) {
    throw new Error((data && data.error) || "Erro desconhecido retornado pelo Apps Script.");
  }
  return data;
}

export function isConfigured() {
  return Boolean(store.state.settings.scriptUrl && store.state.settings.scriptUrl.trim());
}

export async function testConnection(url, token = "") {
  const cleanUrl = (url || "").trim();
  if (!cleanUrl) throw new Error("Informe a URL do App da Web (Google Apps Script).");
  return postToScript(cleanUrl, { action: "ping", token });
}

export async function syncNow({ silent = false, onStatus } = {}) {
  if (!isConfigured()) {
    if (!silent) throw new Error("Configure a URL do Google Apps Script em Configurações.");
    return null;
  }
  if (!navigator.onLine) {
    if (!silent) throw new Error("Sem conexão com a internet. Alterações salvas localmente.");
    return null;
  }
  if (syncing) return null;

  syncing = true;
  onStatus?.("syncing");

  try {
    const { scriptUrl, apiToken } = store.state.settings;
    const ops = store.state.pendingOps.slice();

    let res;
    if (ops.length > 0) {
      res = await postToScript(scriptUrl.trim(), {
        action: "batch",
        token: apiToken || "",
        operations: ops,
        returnData: true
      });
    } else {
      res = await postToScript(scriptUrl.trim(), {
        action: "sync",
        token: apiToken || ""
      });
    }

    if (res.data) {
      store.applyServerData(res.data);
    }
    onStatus?.("ok");
    return res.data;
  } catch (err) {
    onStatus?.("error", err.message);
    if (!silent) throw err;
    return null;
  } finally {
    syncing = false;
  }
}

export function scheduleAutoSync(onStatus) {
  if (!isConfigured() || !navigator.onLine) return;
  clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(() => {
    syncNow({ silent: true, onStatus });
  }, 900);
}
