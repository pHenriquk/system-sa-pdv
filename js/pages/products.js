import { showModal, closeModal } from "../components/modal.js";
import { showToast } from "../components/toast.js";
import { removeProduct, saveProduct } from "../services/product-service.js";
import { icon } from "../utils/icons.js";
import {
  escapeHTML,
  formatMoney,
  formatQuantity,
  parseMoneyToCents,
} from "../utils/format.js";

function formatInputMoney(cents) {
  return (Number(cents || 0) / 100).toFixed(2).replace(".", ",");
}

function productRows(products) {
  if (products.length === 0) {
    return `<tr><td colspan="8"><div class="empty-state">${icon("products", 24)}<strong>Nenhum produto encontrado</strong><p>Cadastre um produto ou ajuste sua pesquisa.</p></div></td></tr>`;
  }

  return products
    .map((product) => {
      const stockClass =
        product.stock === 0
          ? "out"
          : product.stock <= product.minStock
            ? "low"
            : "";
      const category = product.category
        ? escapeHTML(product.category)
        : "Sem categoria";
      const margin =
        product.priceCents > 0
          ? `${new Intl.NumberFormat("pt-BR", {
              maximumFractionDigits: 1,
            }).format(
              ((product.priceCents - product.costCents) /
                product.priceCents) *
                100,
            )}%`
          : "—";
      return `
        <tr>
          <td><span class="product-primary"><strong>${escapeHTML(product.name)}</strong><span>${category}</span></span></td>
          <td>${product.barcode ? escapeHTML(product.barcode) : "—"}</td>
          <td>${formatMoney(product.costCents)}</td>
          <td><strong>${formatMoney(product.priceCents)}</strong></td>
          <td>${margin}</td>
          <td><span class="stock-pill ${stockClass}">${formatQuantity(product.stock)} un.</span></td>
          <td>${formatQuantity(product.minStock)} un.</td>
          <td class="actions-cell"><span class="table-actions">
            <button class="button button-secondary button-small" type="button" data-edit-product="${product.id}" aria-label="Editar ${escapeHTML(product.name)}">${icon("edit", 15)} Editar</button>
            <button class="button button-danger button-small" type="button" data-delete-product="${product.id}" aria-label="Excluir ${escapeHTML(product.name)}">${icon("trash", 15)}</button>
          </span></td>
        </tr>`;
    })
    .join("");
}

function productForm(product = null) {
  const editing = product !== null;
  const value = (key, fallback = "") =>
    escapeHTML(product?.[key] ?? fallback);
  return `
    <form id="product-form">
      <div class="form-grid">
        <div class="field field-span"><label for="product-name">Nome do produto *</label><input id="product-name" name="name" required maxlength="120" value="${value("name")}" /></div>
        <div class="field"><label for="product-barcode">Código de barras</label><input id="product-barcode" name="barcode" maxlength="64" inputmode="numeric" value="${value("barcode")}" /></div>
        <div class="field"><label for="product-category">Categoria</label><input id="product-category" name="category" maxlength="80" value="${value("category")}" /></div>
        <div class="field"><label for="product-cost">Preço de custo (R$) *</label><input id="product-cost" name="cost" required inputmode="decimal" placeholder="0,00" value="${editing ? formatInputMoney(product.costCents) : ""}" /></div>
        <div class="field"><label for="product-price">Preço de venda (R$) *</label><input id="product-price" name="price" required inputmode="decimal" placeholder="0,00" value="${editing ? formatInputMoney(product.priceCents) : ""}" /></div>
        <div class="field"><label for="product-stock">Quantidade em estoque *</label><input id="product-stock" name="stock" type="number" min="0" step="1" required value="${value("stock", "0")}" /></div>
        <div class="field"><label for="product-min-stock">Estoque mínimo *</label><input id="product-min-stock" name="minStock" type="number" min="0" step="1" required value="${value("minStock", "0")}" /></div>
      </div>
      <p class="error-message" id="product-form-error" role="alert"></p>
      <div class="form-actions"><button class="button button-secondary" type="button" data-close-modal>Cancelar</button><button class="button button-primary" type="submit">${editing ? "Salvar alterações" : "Salvar produto"}</button></div>
    </form>
  `;
}

export function productsPage(products) {
  return `
    <div class="page-stack">
      <section class="page-heading"><div><h2>Produtos</h2><p>Cadastre e mantenha os itens disponíveis para a frente de caixa.</p></div><button class="button button-primary" type="button" id="new-product">${icon("plus", 18)} Novo produto</button></section>
      <section class="metric-grid product-metrics" aria-label="Resumo de produtos">
        <article class="metric-card"><div class="metric-top"><span class="metric-label">Produtos cadastrados</span><span class="metric-icon">${icon("products", 18)}</span></div><strong class="metric-value">${formatQuantity(products.length)}</strong><span class="metric-footnote">Catálogo armazenado neste dispositivo</span></article>
        <article class="metric-card"><div class="metric-top"><span class="metric-label">Estoque baixo</span><span class="metric-icon">${icon("package", 18)}</span></div><strong class="metric-value">${formatQuantity(products.filter((item) => item.stock <= item.minStock).length)}</strong><span class="metric-footnote">No mínimo ou abaixo do mínimo cadastrado</span></article>
      </section>
      <section class="panel">
        <div class="toolbar">
          <div class="toolbar-search">${icon("search", 18)}<label class="visually-hidden" for="product-search">Pesquisar produtos</label><input id="product-search" type="search" placeholder="Buscar por nome, código ou categoria" autocomplete="off" /></div>
          <span class="field-hint" id="product-count">${formatQuantity(products.length)} produtos</span>
        </div>
        <div class="table-wrap" style="margin-top:18px">
          <table class="data-table">
            <thead><tr><th>Produto</th><th>Código</th><th>Custo</th><th>Venda</th><th>Margem</th><th>Estoque</th><th>Mínimo</th><th>Ações</th></tr></thead>
            <tbody id="products-table-body">${productRows(products)}</tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

export function bindProductsPage(products, refreshPage) {
  const search = document.querySelector("#product-search");
  search?.addEventListener("input", () => {
    const term = search.value.trim().toLocaleLowerCase("pt-BR");
    const filtered = products.filter((product) =>
      [product.name, product.barcode, product.category]
        .filter(Boolean)
        .some((value) => value.toLocaleLowerCase("pt-BR").includes(term)),
    );
    document.querySelector("#products-table-body").innerHTML =
      productRows(filtered);
    document.querySelector("#product-count").textContent =
      `${formatQuantity(filtered.length)} de ${formatQuantity(products.length)} produtos`;
  });

  document.querySelector("#new-product")?.addEventListener("click", () => {
    openProductModal(null, refreshPage);
  });

  document.querySelector("#products-table-body")?.addEventListener("click", async (event) => {
    const editButton = event.target.closest("[data-edit-product]");
    if (editButton) {
      const product = products.find(
        (item) => item.id === Number(editButton.dataset.editProduct),
      );
      if (product) openProductModal(product, refreshPage);
      return;
    }

    const deleteButton = event.target.closest("[data-delete-product]");
    if (!deleteButton) return;
    const product = products.find(
      (item) => item.id === Number(deleteButton.dataset.deleteProduct),
    );
    if (!product) {
      showToast("O produto não foi encontrado. Atualize a lista.", { error: true });
      return;
    }
    if (!window.confirm(`Excluir o produto "${product.name}"?`)) return;

    try {
      await removeProduct(product.id);
      showToast("Produto excluído.");
      await refreshPage();
    } catch (error) {
      showToast(error.message || "Não foi possível excluir o produto.", {
        error: true,
      });
    }
  });
}

function openProductModal(product, refreshPage) {
  const editing = product !== null;
  const overlay = showModal(
    editing ? "Editar produto" : "Novo produto",
    productForm(product),
  );
  overlay.querySelector("[data-close-modal]").addEventListener("click", closeModal);
  overlay.querySelector("#product-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const errorElement = form.querySelector("#product-form-error");

    try {
      const costCents = parseMoneyToCents(values.get("cost"));
      const priceCents = parseMoneyToCents(values.get("price"));
      if (costCents === null || priceCents === null) {
        throw new Error("Informe preços válidos em reais, por exemplo 12,50.");
      }

      const stock = Number(values.get("stock"));
      const minStock = Number(values.get("minStock"));
      await saveProduct(
        {
          name: values.get("name"),
          barcode: values.get("barcode"),
          category: values.get("category"),
          costCents,
          priceCents,
          stock,
          minStock,
        },
        product?.id ?? null,
      );

      closeModal();
      showToast(editing ? "Produto atualizado." : "Produto cadastrado.");
      await refreshPage();
    } catch (error) {
      errorElement.textContent =
        error.message || "Não foi possível salvar o produto.";
    }
  });
}
