import {
  addRecord,
  deleteRecord,
  getAll,
  getById,
  putRecord,
} from "./database.js";

function validateProduct(product) {
  const name = String(product.name ?? "").trim();
  const barcode = String(product.barcode ?? "").trim();
  const category = String(product.category ?? "").trim();
  const costCents = Number(product.costCents);
  const priceCents = Number(product.priceCents);
  const stock = Number(product.stock);
  const minStock = Number(product.minStock);

  if (!name) throw new Error("Informe o nome do produto.");
  if (!Number.isSafeInteger(costCents) || costCents < 0) {
    throw new Error("Informe um preço de custo válido.");
  }
  if (!Number.isSafeInteger(priceCents) || priceCents < 0) {
    throw new Error("Informe um preço de venda válido.");
  }
  if (!Number.isSafeInteger(stock) || stock < 0) {
    throw new Error("O estoque deve ser um número inteiro igual ou maior que zero.");
  }
  if (!Number.isSafeInteger(minStock) || minStock < 0) {
    throw new Error("O estoque mínimo deve ser um número inteiro igual ou maior que zero.");
  }

  return { name, barcode, category, costCents, priceCents, stock, minStock };
}

export async function listProducts() {
  const products = await getAll("products");
  return products.sort((left, right) =>
    left.name.localeCompare(right.name, "pt-BR"),
  );
}

export function findProducts(products, searchTerm) {
  const term = searchTerm.trim().toLocaleLowerCase("pt-BR");
  if (!term) return products;

  return products.filter((product) =>
    [product.name, product.barcode, product.category]
      .filter(Boolean)
      .some((value) => value.toLocaleLowerCase("pt-BR").includes(term)),
  );
}

export async function saveProduct(input, id = null) {
  const valid = validateProduct(input);
  const allProducts = await listProducts();

  if (
    valid.barcode &&
    allProducts.some(
      (product) =>
        product.barcode === valid.barcode && product.id !== Number(id),
    )
  ) {
    throw new Error("Já existe um produto cadastrado com este código de barras.");
  }

  const now = new Date().toISOString();
  if (id === null) {
    return addRecord("products", {
      ...valid,
      createdAt: now,
      updatedAt: now,
    });
  }

  const existing = await getById("products", Number(id));
  if (!existing) throw new Error("O produto selecionado não foi encontrado.");

  return putRecord("products", {
    ...existing,
    ...valid,
    id: Number(id),
    updatedAt: now,
  });
}

export async function removeProduct(id) {
  const existing = await getById("products", Number(id));
  if (!existing) throw new Error("O produto selecionado não foi encontrado.");
  await deleteRecord("products", Number(id));
}
