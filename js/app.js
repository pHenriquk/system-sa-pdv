import { appShell, navigationItems } from "./components/layout.js";
import { authScreen } from "./pages/login.js";
import { dashboardPage } from "./pages/dashboard.js";
import { modulePlaceholderPage } from "./pages/module-placeholder.js";
import { bindPosPage, posPage } from "./pages/pos.js";
import { bindProductsPage, productsPage } from "./pages/products.js";
import {
  createFirstAdmin,
  getCurrentUser,
  hasUsers,
  signIn,
  signOut,
} from "./services/auth-service.js";
import { getDashboardData } from "./services/dashboard-service.js";
import { listProducts } from "./services/product-service.js";
import { escapeHTML } from "./utils/format.js";

const root = document.querySelector("#app");
let activeUser = null;
let renderSequence = 0;
const validRoutes = new Set(navigationItems.map((item) => item.route));

function showStartupError(error) {
  root.innerHTML = `
    <main class="boot-screen">
      <section class="auth-card" role="alert">
        <span class="brand-mark">SA</span>
        <h1>Não foi possível iniciar</h1>
        <p class="auth-intro">${escapeHTML(error.message)}</p>
        <p class="field-hint">Acesse o sistema por localhost ou HTTPS e confira se o navegador permite armazenamento local.</p>
      </section>
    </main>
  `;
}

function currentRoute() {
  const route = window.location.hash.replace(/^#\/?/, "").split("/")[0];
  return validRoutes.has(route) ? route : "dashboard";
}

function renderAuth(isSetup) {
  root.innerHTML = authScreen({ setup: isSetup });
  const form = root.querySelector("#auth-form");
  const submitButton = form.querySelector('button[type="submit"]');

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const password = String(formData.get("password") ?? "");
    const errorElement = form.querySelector("#auth-error");
    errorElement.textContent = "";
    submitButton.disabled = true;

    try {
      if (isSetup) {
        if (password !== formData.get("confirm")) {
          throw new Error("As senhas informadas não coincidem.");
        }
        activeUser = await createFirstAdmin({
          name: String(formData.get("name") ?? ""),
          email: String(formData.get("email") ?? ""),
          password,
        });
      } else {
        activeUser = await signIn(String(formData.get("email") ?? ""), password);
      }

      window.location.hash = "#/dashboard";
      await renderCurrentRoute();
    } catch (error) {
      errorElement.textContent =
        error.message || "Não foi possível validar sua conta.";
      submitButton.disabled = false;
    }
  });
}

function bindShell() {
  root.querySelector("#logout-button")?.addEventListener("click", () => {
    signOut();
    activeUser = null;
    renderAuth(false);
  });

  const sidebar = root.querySelector("#sidebar");
  const menuButton = root.querySelector("#mobile-menu-button");
  const scrim = root.querySelector("#sidebar-scrim");

  const closeMenu = () => {
    sidebar?.classList.remove("open");
    menuButton?.setAttribute("aria-expanded", "false");
    if (scrim) scrim.hidden = true;
  };

  menuButton?.addEventListener("click", () => {
    const open = !sidebar.classList.contains("open");
    sidebar.classList.toggle("open", open);
    menuButton.setAttribute("aria-expanded", String(open));
    if (scrim) scrim.hidden = !open;
  });
  scrim?.addEventListener("click", closeMenu);
  sidebar?.querySelectorAll(".nav-link").forEach((link) => {
    link.addEventListener("click", closeMenu);
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 800) closeMenu();
  });
}

async function renderCurrentRoute() {
  if (!activeUser) return;
  const sequence = ++renderSequence;
  const route = currentRoute();

  try {
    let content;
    if (route === "dashboard") {
      content = dashboardPage(await getDashboardData());
    } else if (route === "products") {
      content = productsPage(await listProducts());
    } else if (route === "pos") {
      content = await posPage();
    } else {
      content = modulePlaceholderPage(route);
    }

    if (sequence !== renderSequence) return;
    root.innerHTML = appShell(route, activeUser, content);
    bindShell();

    if (route === "products") {
      const products = await listProducts();
      bindProductsPage(products, renderCurrentRoute);
    } else if (route === "pos") {
      bindPosPage(renderCurrentRoute);
    }
  } catch (error) {
    showStartupError(error);
  }
}

window.addEventListener("hashchange", () => {
  if (activeUser) renderCurrentRoute();
});

async function start() {
  try {
    const [usersExist, currentUser] = await Promise.all([
      hasUsers(),
      getCurrentUser(),
    ]);

    if (currentUser) {
      activeUser = currentUser;
      if (!window.location.hash) window.location.hash = "#/dashboard";
      await renderCurrentRoute();
      return;
    }

    signOut();
    renderAuth(!usersExist);
  } catch (error) {
    showStartupError(error);
  }
}

start();
