import { showToast } from "../components/toast.js";
import { listProducts } from "../services/product-service.js";
import { finalizeSale } from "../services/sales-service.js";
import { escapeHTML, formatDate, formatMoney, formatQuantity, parseMoneyToCents } from "../utils/format.js";
import { icon } from "../utils/icons.js";

const paymentLabels = {
  cash: "Dinheiro",
  pix: "PIX",
  credit: "Cartão de crédito",
  debit: "Cartão de débito",
};

let cart = new Map();
let latestSale = null;
let productsCache = [];

function visibleProducts(searchTerm = "") {
  const term = searchTerm.trim().toLocaleLowerCase("pt-BR");
  return productsCache.filter((product) => {
    if (product.stock < 1) return false;
    if (!term) return true;
    return [product.name, product.barcode, product.category]
      .filter(Boolean)
      .some((value) => value.toLocaleLowerCase("pt-BR").includes(term));
  });
}

function renderProductResults(products) {
  const target = document.querySelector("#pos-results");
  if (!target) return;

  if (products.length === 0) {
    const hasCatalog = productsCache.length > 0;
    target.innerHTML = `
      <div class="empty-state">
        ${icon(hasCatalog ? "search" : "products", 24)}
        <strong>${hasCatalog ? "Nenhum produto disponível" : "Catálogo vazio"}</strong>
        <p>${hasCatalog ? "Confira o nome ou código e verifique se há estoque disponível." : "Cadastre produtos e quantidades em Produtos para começar a vender."}</p>
        ${hasCatalog ? "" : '<a class="button button-secondary button-small" href="#/products">Ir para produtos</a>'}
      </div>
    `;
    return;
  }

  target.innerHTML = products
    .map(
      (product) => `
        <article class="pos-product">
          <div class="pos-product-info"><strong>${escapeHTML(product.name)}</strong><span>${product.barcode ? `Código ${escapeHTML(product.barcode)} · ` : ""}${formatQuantity(product.stock)} em estoque</span></div>
          <div class="pos-product-end"><strong>${formatMoney(product.priceCents)}</strong><button class="button button-secondary button-small" type="button" data-add-product="${product.id}" aria-label="Adicionar ${escapeHTML(product.name)}">${icon("plus", 16)} Adicionar</button></div>
        </article>`,
    )
    .join("");
}

function cartSubtotal() {
  return [...cart.values()].reduce(
    (sum, line) => sum + line.product.priceCents * line.quantity,
    0,
  );
}

function renderCart() {
  const target = document.querySelector("#cart-lines");
  if (!target) return;

  const lines = [...cart.values()];
  document.querySelector("#cart-count").textContent =
    `${formatQuantity(lines.reduce((sum, line) => sum + line.quantity, 0))} itens`;

  if (lines.length === 0) {
    target.innerHTML = `<div class="empty-state"><span class="metric-icon">${icon("pos", 22)}</span><strong>Carrinho vazio</strong><p>Pesquise um produto pelo nome ou código de barras.</p></div>`;
  } else {
    target.innerHTML = lines
      .map(
        (line) => `
          <article class="cart-line">
            <div class="cart-line-head"><strong>${escapeHTML(line.product.name)}</strong><span>${formatMoney(line.product.priceCents * line.quantity)}</span></div>
            <div class="cart-controls">
              <button class="qty-button" type="button" data-cart-action="decrease" data-product-id="${line.product.id}" aria-label="Diminuir quantidade">−</button>
              <span class="qty-value">${formatQuantity(line.quantity)}</span>
              <button class="qty-button" type="button" data-cart-action="increase" data-product-id="${line.product.id}" aria-label="Aumentar quantidade"${line.quantity >= line.product.stock ? " disabled" : ""}>+</button>
              <button class="remove-line" type="button" data-cart-action="remove" data-product-id="${line.product.id}">Remover</button>
            </div>
          </article>`,
      )
      .join("");
  }

  const subtotal = cartSubtotal();
  const requestedDiscount = parseMoneyToCents(
    document.querySelector("#pos-discount")?.value,
  );
  const discount = requestedDiscount ?? 0;
  const validDiscount = requestedDiscount !== null && discount < subtotal;
  const total = Math.max(0, subtotal - discount);
  const paymentMethod = document.querySelector("#pos-payment")?.value;
  const received = parseMoneyToCents(
    document.querySelector("#pos-received")?.value,
  ) ?? 0;

  document.querySelector("#subtotal-value").textContent = formatMoney(subtotal);
  document.querySelector("#discount-value").textContent = formatMoney(discount);
  document.querySelector("#total-value").textContent = formatMoney(total);

  const cashFields = document.querySelector("#cash-fields");
  cashFields.hidden = paymentMethod !== "cash";
  const receivedField = document.querySelector("#pos-received");
  if (receivedField && paymentMethod !== "cash") receivedField.value = formatMoney(total).replace(/[^\d,.-]/g, "");

  const changeMessage = document.querySelector("#change-message");
  if (paymentMethod === "cash" && total > 0 && received >= total) {
    changeMessage.textContent = `Troco: ${formatMoney(received - total)}`;
  } else if (paymentMethod === "cash" && received > 0) {
    changeMessage.textContent = "O valor recebido ainda não cobre o total.";
  } else {
    changeMessage.textContent = "";
  }

  const submitButton = document.querySelector("#finish-sale");
  submitButton.disabled =
    lines.length === 0 ||
    subtotal <= 0 ||
    !validDiscount ||
    (paymentMethod === "cash" && received < total);
}

function receiptMarkup(sale) {
  if (!sale) return "";
  return `
    <section class="receipt-sheet" id="print-receipt" aria-label="Comprovante da venda">
      <h3>SYSTEM SA</h3>
      <p style="text-align:center">Comprovante interno · sem validade fiscal<br>Venda #${sale.id}<br>${formatDate(sale.soldAt, { hour: "2-digit", minute: "2-digit" })}</p>
      ${sale.items.map((item) => `<div class="receipt-line"><span>${formatQuantity(item.quantity)} × ${escapeHTML(item.name)}</span><strong>${formatMoney(item.lineTotalCents)}</strong></div>`).join("")}
      <p>Subtotal: ${formatMoney(sale.subtotalCents)}<br>Desconto: ${formatMoney(sale.discountCents)}<br><strong>Total: ${formatMoney(sale.totalCents)}</strong><br>Pagamento: ${paymentLabels[sale.paymentMethod]}<br>${sale.paymentMethod === "cash" ? `Recebido: ${formatMoney(sale.amountReceivedCents)}<br>Troco: ${formatMoney(sale.changeCents)}` : ""}</p>
      <div class="receipt-actions"><button class="button button-secondary button-small" type="button" id="print-receipt-button">${icon("printer", 16)} Imprimir comprovante</button></div>
    </section>
  `;
}

export async function posPage() {
  productsCache = await listProducts();
  return `
    <div class="page-stack">
      <section class="page-heading"><div><h2>Frente de caixa</h2><p>Venda local com baixa de estoque registrada junto com a operação.</p></div><span class="stock-pill">${icon("offline", 15)} &nbsp; Armazenamento local</span></section>
      <div class="pos-layout">
        <section class="pos-panel" aria-label="Pesquisa de produtos">
          <h3 class="cart-heading">Adicionar produtos</h3>
          <div class="search-box">${icon("search", 19)}<label class="visually-hidden" for="pos-search">Pesquisar por nome ou código de barras</label><input id="pos-search" type="search" placeholder="Bipe o código ou pesquise pelo nome" autocomplete="off" /></div>
          <div class="product-results" id="pos-results"></div>
        </section>
        <section class="pos-panel" aria-label="Carrinho e pagamento">
          <div class="cart-heading"><h3>Carrinho</h3><span id="cart-count">0 itens</span></div>
          <div class="cart-lines" id="cart-lines"></div>
          <div class="cart-summary">
            <div class="summary-row"><span>Subtotal</span><strong id="subtotal-value">${formatMoney(0)}</strong></div>
            <div class="summary-row"><span>Desconto</span><strong id="discount-value">${formatMoney(0)}</strong></div>
            <div class="summary-row total"><span>Total</span><strong id="total-value">${formatMoney(0)}</strong></div>
          </div>
          <div class="cart-fields">
            <div class="field"><label for="pos-discount">Desconto (R$)</label><input id="pos-discount" inputmode="decimal" placeholder="0,00" value="0,00" /></div>
            <div class="field"><label for="pos-payment">Pagamento</label><select id="pos-payment"><option value="cash">Dinheiro</option><option value="pix">PIX</option><option value="credit">Cartão de crédito</option><option value="debit">Cartão de débito</option></select></div>
            <div class="field field-span" id="cash-fields"><label for="pos-received">Valor recebido (R$)</label><input id="pos-received" inputmode="decimal" placeholder="0,00" /></div>
          </div>
          <p class="change-message" id="change-message" aria-live="polite"></p>
          <button class="button button-primary button-block" type="button" id="finish-sale"${cart.size === 0 ? " disabled" : ""}>${icon("check", 18)} Finalizar venda</button>
        </section>
      </div>
      ${receiptMarkup(latestSale)}
    </div>
  `;
}

export function bindPosPage(refreshPage) {
  const search = document.querySelector("#pos-search");
  renderProductResults(visibleProducts());
  renderCart();

  search.addEventListener("input", () => {
    renderProductResults(visibleProducts(search.value));
  });
  search.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const exact = productsCache.find(
      (product) =>
        product.barcode &&
        product.barcode === search.value.trim() &&
        product.stock > 0,
    );
    if (exact) {
      addToCart(exact);
      search.value = "";
      renderProductResults(visibleProducts());
    }
  });

  document.querySelector("#pos-results").addEventListener("click", (event) => {
    const button = event.target.closest("[data-add-product]");
    if (!button) return;
    const product = productsCache.find(
      (item) => item.id === Number(button.dataset.addProduct),
    );
    if (product) addToCart(product);
  });

  document.querySelector("#cart-lines").addEventListener("click", (event) => {
    const button = event.target.closest("[data-cart-action]");
    if (!button) return;
    const productId = Number(button.dataset.productId);
    const line = cart.get(productId);
    if (!line) return;

    if (button.dataset.cartAction === "remove") {
      cart.delete(productId);
    } else if (button.dataset.cartAction === "increase") {
      if (line.quantity >= line.product.stock) {
        showToast(`Estoque disponível: ${formatQuantity(line.product.stock)} un.`, { error: true });
        return;
      }
      line.quantity += 1;
    } else if (button.dataset.cartAction === "decrease") {
      line.quantity -= 1;
      if (line.quantity <= 0) cart.delete(productId);
    }
    renderCart();
  });

  document.querySelector("#pos-discount").addEventListener("input", renderCart);
  document.querySelector("#pos-received").addEventListener("input", renderCart);
  document.querySelector("#pos-payment").addEventListener("change", renderCart);
  document.querySelector("#finish-sale").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    if (button.disabled) return;

    try {
      button.disabled = true;
      const discountCents = parseMoneyToCents(
        document.querySelector("#pos-discount").value,
      );
      const paymentMethod = document.querySelector("#pos-payment").value;
      const amountReceivedCents = parseMoneyToCents(
        document.querySelector("#pos-received").value,
      );
      if (discountCents === null || amountReceivedCents === null) {
        throw new Error("Informe valores válidos para desconto e recebimento.");
      }

      const sale = await finalizeSale({
        items: [...cart.values()].map((line) => ({
          productId: line.product.id,
          quantity: line.quantity,
        })),
        discountCents,
        paymentMethod,
        amountReceivedCents,
      });
      cart.clear();
      latestSale = sale;
      showToast(`Venda #${sale.id} concluída. Estoque atualizado.`);
      await refreshPage();
    } catch (error) {
      showToast(error.message || "Não foi possível concluir a venda.", {
        error: true,
      });
      button.disabled = false;
    }
  });

  document.querySelector("#print-receipt-button")?.addEventListener("click", () => {
    window.print();
  });
}

function addToCart(product) {
  const existing = cart.get(product.id);
  if (existing && existing.quantity >= product.stock) {
    showToast(`Estoque disponível: ${formatQuantity(product.stock)} un.`, {
      error: true,
    });
    return;
  }

  if (existing) existing.quantity += 1;
  else cart.set(product.id, { product, quantity: 1 });
  renderCart();
}
