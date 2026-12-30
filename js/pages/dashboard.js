import { icon } from "../utils/icons.js";
import { escapeHTML, formatMoney, formatQuantity } from "../utils/format.js";

function renderSalesChart(days, hasSales) {
  if (!hasSales) {
    return `
      <div class="empty-state">
        ${icon("chart", 24)}
        <strong>Ainda não há vendas registradas</strong>
        <p>Quando as vendas forem realizadas no PDV, o resumo real dos últimos sete dias aparecerá aqui.</p>
      </div>
    `;
  }

  const max = Math.max(1, ...days.map((day) => day.totalCents));
  return `
    <div class="sales-chart" role="img" aria-label="Vendas registradas nos últimos sete dias">
      ${days
        .map((day) => {
          const height =
            day.totalCents === 0
              ? 3
              : Math.max(7, Math.round((day.totalCents / max) * 100));
          return `
            <div class="chart-column" title="${escapeHTML(day.label)}: ${formatMoney(day.totalCents)}">
              <span class="chart-bar-track"><span class="chart-bar" style="height:${height}%"></span></span>
              <span class="chart-label">${escapeHTML(day.label)}</span>
            </div>`;
        })
        .join("")}
    </div>
  `;
}

export function dashboardPage(data) {
  return `
    <div class="page-stack">
      <section class="dashboard-hero">
        <div>
          <span class="eyebrow">${icon("dashboard", 16)} PAINEL DE CONTROLE</span>
          <h2>Visão geral do negócio</h2>
          <p>Indicadores calculados com os dados cadastrados neste dispositivo. Nenhuma venda demonstrativa foi adicionada.</p>
        </div>
        <div class="hero-date"><span>Hoje</span><strong>${new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long" }).format(new Date())}</strong></div>
      </section>

      <section class="metric-grid" aria-label="Indicadores do sistema">
        <article class="metric-card"><div class="metric-top"><span class="metric-label">Vendas de hoje</span><span class="metric-icon">${icon("pos", 18)}</span></div><strong class="metric-value">${formatMoney(data.todayTotalCents)}</strong><span class="metric-footnote">${data.todayTotalCents === 0 ? "Nenhuma venda registrada hoje" : "Total das vendas concluídas hoje"}</span></article>
        <article class="metric-card"><div class="metric-top"><span class="metric-label">Faturamento do mês</span><span class="metric-icon">${icon("wallet", 18)}</span></div><strong class="metric-value">${formatMoney(data.monthTotalCents)}</strong><span class="metric-footnote">Baseado nas vendas concluídas neste mês</span></article>
        <article class="metric-card"><div class="metric-top"><span class="metric-label">Produtos cadastrados</span><span class="metric-icon">${icon("products", 18)}</span></div><strong class="metric-value">${formatQuantity(data.productCount)}</strong><span class="metric-footnote">${data.productCount === 0 ? "Cadastre produtos para começar" : "Itens salvos no catálogo local"}</span></article>
        <article class="metric-card"><div class="metric-top"><span class="metric-label">Estoque baixo</span><span class="metric-icon">${icon("package", 18)}</span></div><strong class="metric-value">${formatQuantity(data.lowStockCount)}</strong><span class="metric-footnote">Produtos no mínimo ou abaixo dele</span></article>
      </section>

      <section class="dashboard-grid">
        <article class="panel">
          <header class="panel-heading"><div><h3>Vendas recentes</h3><p>Valores efetivamente registrados nos últimos sete dias.</p></div><span class="metric-icon">${icon("chart", 18)}</span></header>
          ${renderSalesChart(data.lastSevenDays, data.hasSales)}
        </article>
        <article class="panel">
          <header class="panel-heading"><div><h3>Resultado estimado</h3><p>Receita menos custo dos produtos vendidos neste mês.</p></div><span class="metric-icon">${icon("wallet", 18)}</span></header>
          <strong class="metric-value">${formatMoney(data.estimatedProfitCents)}</strong>
          <span class="metric-footnote">Estimativa local; não inclui despesas, impostos ou outras movimentações.</span>
          <div class="quick-list" style="margin-top:22px">
            <a class="quick-action" href="#/pos"><span class="metric-icon">${icon("pos", 18)}</span> Abrir frente de caixa</a>
            <a class="quick-action" href="#/products"><span class="metric-icon">${icon("plus", 18)}</span> Cadastrar produto</a>
          </div>
        </article>
      </section>
      <p class="field-hint">Armazenamento local: os dados não são enviados a um servidor e não possuem cópia de segurança automática.</p>
    </div>
  `;
}
