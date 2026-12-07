// Business logic for real-time Dashboard KPIs, 7-day trends, top sellers, and alerts

import { ORDER_STATUS, STOCK_STATUS } from '../config/constants.js';
import { calculateSuggestedReorder, getProductStockStatus } from '../domain/product.js';
import { getLast7Days, toLocalDateKey } from '../utils/date.js';
import { roundMoney } from '../utils/formatters.js';

export class DashboardService {
  constructor(productRepo, orderRepo, activityRepo) {
    this.productRepo = productRepo;
    this.orderRepo = orderRepo;
    this.activityRepo = activityRepo;
  }

  getSummary() {
    const products = this.productRepo.findAll();
    const orders = this.orderRepo.findAll();
    const activities = this.activityRepo.findAll();

    let totalInventoryUnits = 0;
    let totalInventoryValue = 0;
    const lowStockProducts = [];
    const outOfStockProducts = [];
    const categoryStats = new Map();

    for (const product of products) {
      totalInventoryUnits += product.stock;
      const productValue = roundMoney(product.price * product.stock);
      totalInventoryValue = roundMoney(totalInventoryValue + productValue);
      const status = getProductStockStatus(product);
      if (status === STOCK_STATUS.OUT_OF_STOCK) outOfStockProducts.push(product);
      else if (status === STOCK_STATUS.LOW_STOCK) lowStockProducts.push(product);

      const catEntry = categoryStats.get(product.category) || {
        category: product.category,
        count: 0,
        units: 0,
        value: 0,
      };
      catEntry.count += 1;
      catEntry.units += product.stock;
      catEntry.value = roundMoney(catEntry.value + productValue);
      categoryStats.set(product.category, catEntry);
    }

    const statusBreakdown = {
      [ORDER_STATUS.PENDING]: 0,
      [ORDER_STATUS.PROCESSING]: 0,
      [ORDER_STATUS.COMPLETED]: 0,
      [ORDER_STATUS.CANCELLED]: 0,
    };

    let totalRevenue = 0;
    let completedRevenue = 0;
    let activeOrdersCount = 0;
    const salesByProduct = new Map();

    for (const order of orders) {
      if (Object.hasOwn(statusBreakdown, order.status)) {
        statusBreakdown[order.status] += 1;
      }

      if (order.status === ORDER_STATUS.CANCELLED) continue;

      activeOrdersCount += 1;
      totalRevenue = roundMoney(totalRevenue + order.totalAmount);
      if (order.status === ORDER_STATUS.COMPLETED) {
        completedRevenue = roundMoney(completedRevenue + order.totalAmount);
      }

      for (const item of order.items) {
        const entry = salesByProduct.get(item.productId) || {
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          unitsSold: 0,
          revenue: 0,
        };
        entry.unitsSold += item.quantity;
        entry.revenue = roundMoney(entry.revenue + item.lineTotal);
        salesByProduct.set(item.productId, entry);
      }
    }

    const topSellingProducts = Array.from(salesByProduct.values())
      .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
      .slice(0, 5);

    const alertProducts = [...outOfStockProducts, ...lowStockProducts]
      .map((product) => {
        const sold = salesByProduct.get(product.id)?.unitsSold || 0;
        const stockStatus = getProductStockStatus(product);
        return {
          ...product,
          stockStatus,
          recentDemand: sold,
          suggestedReorderQty: calculateSuggestedReorder(product, sold),
          urgencyScore:
            stockStatus === STOCK_STATUS.OUT_OF_STOCK
              ? 0
              : product.stock / Math.max(product.lowStockThreshold, 1),
        };
      })
      .sort((a, b) => a.urgencyScore - b.urgencyScore || b.recentDemand - a.recentDemand);

    const recentOrders = [...orders]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5);

    const recentActivities = [...activities]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5);

    const revenueByDay = this.#build7DayTrend(orders);
    const categoryBreakdown = Array.from(categoryStats.values()).sort(
      (a, b) => b.value - a.value
    );

    return {
      totalProducts: products.length,
      totalInventoryUnits,
      totalInventoryValue,
      totalOrders: orders.length,
      activeOrdersCount,
      statusBreakdown,
      totalRevenue,
      completedRevenue,
      averageOrderValue: activeOrdersCount > 0 ? roundMoney(totalRevenue / activeOrdersCount) : 0,
      lowStockCount: lowStockProducts.length,
      outOfStockCount: outOfStockProducts.length,
      alertCount: alertProducts.length,
      alertProducts,
      topSellingProducts,
      recentOrders,
      recentActivities,
      categoryBreakdown,
      revenueByDay,
    };
  }

  #build7DayTrend(orders) {
    const days = getLast7Days().map((d) => ({ ...d, revenue: 0, orderCount: 0 }));
    const lookup = new Map(days.map((d) => [d.dateKey, d]));

    for (const order of orders) {
      if (order.status === ORDER_STATUS.CANCELLED) continue;
      const key = toLocalDateKey(order.createdAt);
      const bucket = lookup.get(key);
      if (bucket) {
        bucket.revenue = roundMoney(bucket.revenue + order.totalAmount);
        bucket.orderCount += 1;
      }
    }

    return days;
  }
}
