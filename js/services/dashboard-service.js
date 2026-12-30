import { listProducts } from "./product-service.js";
import { listSales } from "./sales-service.js";
import { localDateKey } from "../utils/format.js";

export async function getDashboardData() {
  const [products, sales] = await Promise.all([listProducts(), listSales()]);
  const now = new Date();
  const todayKey = localDateKey(now);
  const monthPrefix = todayKey.slice(0, 7);
  const todaySales = sales.filter((sale) => sale.dateKey === todayKey);
  const monthSales = sales.filter((sale) => sale.dateKey.startsWith(monthPrefix));
  const soldByProduct = new Map();
  for (const sale of sales) {
    for (const item of sale.items) {
      const current = soldByProduct.get(item.productId) ?? {
        productId: item.productId,
        name: item.name,
        quantity: 0,
        revenueCents: 0,
        minStock: 0,
      };
      current.quantity += item.quantity;
      current.revenueCents += item.lineTotalCents;
      soldByProduct.set(item.productId, current);
    }
  }
  const productsById = new Map(products.map((product) => [product.id, product]));
  const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setDate(now.getDate() - (6 - index));
    const key = localDateKey(date);
    const daySales = sales.filter((sale) => sale.dateKey === key);
    return {
      key,
      label: new Intl.DateTimeFormat("pt-BR", { weekday: "short" })
        .format(date)
        .replace(".", ""),
      totalCents: daySales.reduce((sum, sale) => sum + sale.totalCents, 0),
    };
  });

  return {
    productCount: products.length,
    lowStockCount: products.filter(
      (product) => product.stock <= product.minStock,
    ).length,
    todaySalesCount: todaySales.length,
    todayTotalCents: todaySales.reduce(
      (sum, sale) => sum + sale.totalCents,
      0,
    ),
    monthTotalCents: monthSales.reduce(
      (sum, sale) => sum + sale.totalCents,
      0,
    ),
    estimatedProfitCents: monthSales.reduce(
      (sum, sale) => sum + sale.profitCents,
      0,
    ),
    lastSevenDays,
    recentSales: sales.slice(0, 4),
    bestSellers: [...soldByProduct.values()]
      .map((item) => ({
        ...item,
        category: productsById.get(item.productId)?.category ?? "",
        stock: productsById.get(item.productId)?.stock ?? 0,
        minStock: productsById.get(item.productId)?.minStock ?? 0,
      }))
      .sort((left, right) => right.quantity - left.quantity)
      .slice(0, 3),
    hasSales: sales.length > 0,
  };
}
