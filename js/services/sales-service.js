import { getAll, transact } from "./database.js";
import { localDateKey } from "../utils/format.js";

const paymentMethods = new Set(["cash", "pix", "credit", "debit"]);

export async function listSales() {
  const sales = await getAll("sales");
  return sales.sort((left, right) => right.soldAt.localeCompare(left.soldAt));
}

export function finalizeSale({
  items,
  discountCents = 0,
  paymentMethod,
  amountReceivedCents = 0,
}) {
  if (!Array.isArray(items) || items.length === 0) {
    return Promise.reject(new Error("Adicione ao menos um produto ao carrinho."));
  }

  const quantities = new Map();
  for (const item of items) {
    const productId = Number(item.productId);
    const quantity = Number(item.quantity);
    if (!Number.isSafeInteger(productId) || !Number.isSafeInteger(quantity) || quantity < 1) {
      return Promise.reject(new Error("Há uma quantidade inválida no carrinho."));
    }
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  }

  if (!paymentMethods.has(paymentMethod)) {
    return Promise.reject(new Error("Selecione uma forma de pagamento válida."));
  }
  if (!Number.isSafeInteger(discountCents) || discountCents < 0) {
    return Promise.reject(new Error("Informe um desconto válido."));
  }

  return transact(["products", "sales"], "readwrite", (transaction, control) => {
    const productsStore = transaction.objectStore("products");
    const salesStore = transaction.objectStore("sales");
    const lines = [];
    let remaining = quantities.size;
    let stopped = false;

    const abortSale = (message) => {
      if (stopped) return;
      stopped = true;
      control.fail(new Error(message));
    };

    for (const [productId, quantity] of quantities) {
      const request = productsStore.get(productId);
      request.onsuccess = () => {
        if (stopped) return;

        const product = request.result;
        if (!product) {
          abortSale("Um dos produtos do carrinho não está mais cadastrado.");
          return;
        }
        if (product.stock < quantity) {
          abortSale(`Estoque insuficiente para ${product.name}.`);
          return;
        }

        const priceCents = Number(product.priceCents);
        const costCents = Number(product.costCents);
        if (
          !Number.isSafeInteger(priceCents) ||
          !Number.isSafeInteger(costCents)
        ) {
          abortSale(`Os preços de ${product.name} estão inválidos.`);
          return;
        }

        productsStore.put({
          ...product,
          stock: product.stock - quantity,
          updatedAt: new Date().toISOString(),
        });
        lines.push({
          productId,
          name: product.name,
          barcode: product.barcode,
          quantity,
          unitPriceCents: priceCents,
          unitCostCents: costCents,
          lineTotalCents: priceCents * quantity,
        });
        remaining -= 1;
        if (remaining !== 0) return;

        const subtotalCents = lines.reduce(
          (sum, line) => sum + line.lineTotalCents,
          0,
        );
        if (discountCents >= subtotalCents) {
          abortSale("O desconto deve ser menor que o subtotal.");
          return;
        }

        const totalCents = subtotalCents - discountCents;
        const received =
          paymentMethod === "cash" ? Number(amountReceivedCents) : totalCents;
        if (!Number.isSafeInteger(received) || received < totalCents) {
          abortSale("O valor recebido precisa cobrir o total da venda.");
          return;
        }

        const soldAt = new Date().toISOString();
        const sale = {
          soldAt,
          dateKey: localDateKey(new Date(soldAt)),
          items: lines,
          subtotalCents,
          discountCents,
          totalCents,
          paymentMethod,
          amountReceivedCents: received,
          changeCents: paymentMethod === "cash" ? received - totalCents : 0,
          profitCents:
            totalCents -
            lines.reduce(
              (sum, line) => sum + line.unitCostCents * line.quantity,
              0,
            ),
        };

        const addRequest = salesStore.add(sale);
        addRequest.onsuccess = () => {
          control.setResult({ ...sale, id: addRequest.result });
        };
      };
    }
  });
}
