/**
 * Res Pecuniariae — Gráficos SVG responsivos (100% offline, zero dependências)
 */

import { formatBRL } from "./store.js";

export function renderBarChart(container, series) {
  if (!container) return;
  const maxVal = Math.max(
    100,
    ...series.map((s) => Math.max(s.receitas, s.despesas))
  );

  const width = 560;
  const height = 220;
  const padLeft = 16;
  const padRight = 16;
  const padTop = 24;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const groupW = plotW / series.length;
  const barW = Math.min(22, groupW * 0.28);
  const gap = 6;

  let gridLines = "";
  for (let i = 0; i <= 3; i++) {
    const y = padTop + (plotH * i) / 3;
    gridLines += `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" class="chart-grid" />`;
  }

  let bars = "";
  series.forEach((s, idx) => {
    const cx = padLeft + groupW * idx + groupW / 2;
    const hRec = (s.receitas / maxVal) * plotH;
    const hDesp = (s.despesas / maxVal) * plotH;
    const yRec = padTop + plotH - hRec;
    const yDesp = padTop + plotH - hDesp;

    bars += `
      <g class="chart-group">
        <rect x="${cx - barW - gap / 2}" y="${yRec}" width="${barW}" height="${Math.max(hRec, 2)}" rx="5" fill="#10B981">
          <title>${s.label} — Receitas: ${formatBRL(s.receitas)}</title>
        </rect>
        <rect x="${cx + gap / 2}" y="${yDesp}" width="${barW}" height="${Math.max(hDesp, 2)}" rx="5" fill="#F43F5E">
          <title>${s.label} — Despesas: ${formatBRL(s.despesas)}</title>
        </rect>
        <text x="${cx}" y="${height - 10}" text-anchor="middle" class="chart-axis-label">${s.label}</text>
      </g>
    `;
  });

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" class="svg-chart" role="img" aria-label="Gráfico de receitas e despesas dos últimos 6 meses">
      ${gridLines}
      ${bars}
    </svg>
    <div class="chart-legend-inline">
      <span><i style="background:#10B981"></i> Receitas</span>
      <span><i style="background:#F43F5E"></i> Despesas</span>
    </div>
  `;
}

export function renderDonutChart(container, breakdown) {
  if (!container) return;
  const { items, total } = breakdown;

  if (!items.length || total <= 0) {
    container.innerHTML = `
      <div class="empty-chart">
        <p>Sem despesas registradas neste mês.</p>
      </div>
    `;
    return;
  }

  const size = 180;
  const cx = size / 2;
  const cy = size / 2;
  const r = 64;
  const circumference = 2 * Math.PI * r;
  let offset = 0;

  const segments = items.map((item) => {
    const pct = item.valor / total;
    const dash = pct * circumference;
    const color = safeHexColor(item.cor);
    const seg = `
      <circle
        cx="${cx}" cy="${cy}" r="${r}"
        fill="none"
        stroke="${color}"
        stroke-width="24"
        stroke-dasharray="${dash} ${circumference - dash}"
        stroke-dashoffset="${-offset}"
        transform="rotate(-90 ${cx} ${cy})"
      >
        <title>${escapeHtml(item.nome)}: ${formatBRL(item.valor)} (${Math.round(pct * 100)}%)</title>
      </circle>
    `;
    offset += dash;
    return seg;
  }).join("");

  const legend = items.slice(0, 6).map((item) => {
    const pct = Math.round((item.valor / total) * 100);
    const color = safeHexColor(item.cor);
    return `
      <div class="donut-legend-row">
        <span class="donut-legend-name">
          <i class="dot" style="background:${color}"></i>
          ${escapeHtml(item.nome)}
        </span>
        <span class="donut-legend-val">${formatBRL(item.valor)} <small>(${pct}%)</small></span>
      </div>
    `;
  }).join("");

  container.innerHTML = `
    <div class="donut-wrap">
      <div class="donut-svg-box">
        <svg viewBox="0 0 ${size} ${size}" class="donut-svg" role="img" aria-label="Despesas por categoria">
          ${segments}
        </svg>
        <div class="donut-center">
          <small>Total</small>
          <strong>${formatBRL(total)}</strong>
        </div>
      </div>
      <div class="donut-legend">${legend}</div>
    </div>
  `;
}

function safeHexColor(color, fallback = "#64748B") {
  return /^#[0-9a-fA-F]{3,8}$/.test(String(color || "").trim()) ? String(color).trim() : fallback;
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
