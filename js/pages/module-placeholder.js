import { navigationItems } from "../components/layout.js";
import { icon } from "../utils/icons.js";

const details = {
  stock: "Entradas, saídas e ajustes de estoque ainda não estão habilitados.",
  customers: "O cadastro de clientes e o histórico de compras ainda não estão habilitados.",
  suppliers: "O cadastro de fornecedores ainda não está habilitado.",
  finance: "Contas a pagar, contas a receber e fluxo de caixa ainda não estão habilitados.",
  reports: "Relatórios detalhados ainda não estão habilitados.",
  users: "A gestão de usuários e permissões ainda não está habilitada.",
};

export function modulePlaceholderPage(route) {
  const item = navigationItems.find((navigation) => navigation.route === route);
  const title = item?.label ?? "Módulo";
  return `
    <div class="page-stack">
      <section class="page-heading"><div><h2>${title}</h2><p>Estrutura de navegação do SYSTEM SA.</p></div></section>
      <section class="placeholder-panel">
        <span class="metric-icon">${icon(item?.icon ?? "dashboard", 24)}</span>
        <h2>Módulo ainda não implementado</h2>
        <p>${details[route] ?? "Este módulo não faz parte da etapa atual."} Nenhuma operação ou dado é simulado nesta tela.</p>
        <span class="placeholder-tag">Indisponível nesta etapa</span>
      </section>
    </div>
  `;
}
