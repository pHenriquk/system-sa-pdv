import { icon } from "../utils/icons.js";
import { escapeHTML, formatDate } from "../utils/format.js";

export const navigationItems = [
  { route: "dashboard", label: "Dashboard", icon: "dashboard" },
  { route: "pos", label: "Frente de caixa", icon: "pos" },
  { route: "products", label: "Produtos", icon: "products" },
  { route: "stock", label: "Estoque", icon: "stock" },
  { route: "customers", label: "Clientes", icon: "customers" },
  { route: "suppliers", label: "Fornecedores", icon: "suppliers" },
  { route: "finance", label: "Financeiro", icon: "finance" },
  { route: "reports", label: "Relatórios", icon: "reports" },
  { route: "users", label: "Usuários", icon: "users" },
];

export function appShell(route, user, content) {
  const activeItem = navigationItems.find((item) => item.route === route);
  const pageTitle = activeItem?.label ?? "SYSTEM SA";
  const name = escapeHTML(user.name);
  const initial = escapeHTML(user.name.trim().charAt(0).toLocaleUpperCase("pt-BR"));
  const menu = navigationItems
    .map(
      (item) => `
        <a class="nav-link${item.route === route ? " active" : ""}" href="#/${item.route}"${item.route === route ? ' aria-current="page"' : ""}>
          ${icon(item.icon, 19)}<span>${item.label}</span>
          ${["stock", "customers", "suppliers", "finance", "reports", "users"].includes(item.route) ? '<span class="nav-soon">EM BREVE</span>' : ""}
        </a>`,
    )
    .join("");

  return `
    <div class="app-shell">
      <aside class="sidebar" id="sidebar" aria-label="Navegação principal">
        <a class="brand" href="#/dashboard" aria-label="SYSTEM SA, início">
          <span class="brand-mark">SA</span>
          <span class="brand-copy"><strong>SYSTEM SA</strong><span>GESTÃO COMERCIAL</span></span>
        </a>
        <p class="nav-caption">Menu principal</p>
        <nav class="side-nav">${menu}</nav>
        <div class="sidebar-bottom">
          <div class="local-status">${icon("shield", 17)}<span>Dados locais neste dispositivo</span></div>
          <div class="sidebar-user">
            <span class="avatar" aria-hidden="true">${initial}</span>
            <span class="user-copy"><strong>${name}</strong><span>${escapeHTML(user.role)}</span></span>
            <button class="logout-button" id="logout-button" type="button" aria-label="Sair da conta" title="Sair">${icon("logout", 18)}</button>
          </div>
        </div>
      </aside>
      <div class="workspace">
        <header class="topbar">
          <button class="mobile-menu-button" id="mobile-menu-button" type="button" aria-label="Abrir menu" aria-expanded="false">${icon("menu", 20)}</button>
          <div class="topbar-title"><span>Gestão comercial</span><h1>${pageTitle}</h1></div>
          <div class="topbar-meta"><span class="today-label">${formatDate(new Date(), { weekday: "long" })}</span><span class="avatar" aria-hidden="true">${initial}</span></div>
        </header>
        <main class="content" id="main-content" tabindex="-1">${content}</main>
      </div>
    </div>
    <div class="sidebar-scrim" id="sidebar-scrim" hidden></div>
  `;
}
