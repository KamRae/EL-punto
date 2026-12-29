import { DaySummary, DiscountType, Order, PaymentMethod } from '../types';

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatMoney(amount: number, symbol = '$'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatLongDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatFolio(folio: number): string {
  return `#${String(folio).padStart(3, '0')}`;
}

export function paymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'efectivo':
      return 'Efectivo';
    case 'tarjeta':
      return 'Tarjeta';
    case 'transferencia':
      return 'Transferencia';
  }
}

export function calculateOrderTotals(params: {
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  taxEnabled: boolean;
  taxRate: number;
  tipAmount: number;
}) {
  const subtotal = roundMoney(Math.max(0, params.subtotal));
  let discountAmount = 0;

  if (params.discountType === 'percent') {
    const pct = Math.min(100, Math.max(0, params.discountValue || 0));
    discountAmount = roundMoney((subtotal * pct) / 100);
  } else if (params.discountType === 'fixed') {
    discountAmount = roundMoney(Math.min(subtotal, Math.max(0, params.discountValue || 0)));
  }

  const taxableBase = roundMoney(Math.max(0, subtotal - discountAmount));
  const taxRate = params.taxEnabled ? Math.max(0, params.taxRate || 0) : 0;
  const taxAmount = params.taxEnabled ? roundMoney((taxableBase * taxRate) / 100) : 0;
  const tipAmount = roundMoney(Math.max(0, params.tipAmount || 0));
  const total = roundMoney(taxableBase + taxAmount + tipAmount);

  return {
    subtotal,
    discountAmount,
    taxRate,
    taxAmount,
    tipAmount,
    total,
  };
}

export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function computeSuggestedCashAmounts(total: number): number[] {
  if (total <= 0) return [];
  const exact = roundMoney(total);
  const candidates = new Set<number>([exact]);
  const bills = [50, 100, 200, 500, 1000];
  for (const bill of bills) {
    const rounded = Math.ceil(total / bill) * bill;
    if (rounded > exact) {
      candidates.add(rounded);
    }
  }
  return Array.from(candidates)
    .sort((a, b) => a - b)
    .slice(0, 4);
}

export function buildDaySummary(dateKey: string, allOrders: Order[]): DaySummary {
  const dayOrders = allOrders.filter((o) => o.dateKey === dateKey);
  const paidOrders = dayOrders.filter((o) => o.status === 'pagada');
  const cancelledCount = dayOrders.length - paidOrders.length;

  let grossSubtotal = 0;
  let totalDiscounts = 0;
  let totalTax = 0;
  let totalTips = 0;
  let totalSales = 0;

  const byPayment: Record<PaymentMethod, { count: number; total: number }> = {
    efectivo: { count: 0, total: 0 },
    tarjeta: { count: 0, total: 0 },
    transferencia: { count: 0, total: 0 },
  };

  const productMap = new Map<
    string,
    { name: string; category: string; quantity: number; unitPrice: number; total: number }
  >();

  const hourMap = new Map<number, { total: number; count: number }>();

  for (const order of paidOrders) {
    grossSubtotal += order.subtotal;
    totalDiscounts += order.discountAmount;
    totalTax += order.taxAmount;
    totalTips += order.tipAmount;
    totalSales += order.total;

    byPayment[order.paymentMethod].count += 1;
    byPayment[order.paymentMethod].total += order.total;

    const hour = new Date(order.createdAt).getHours();
    const existingHour = hourMap.get(hour) || { total: 0, count: 0 };
    hourMap.set(hour, {
      total: existingHour.total + order.total,
      count: existingHour.count + 1,
    });

    for (const item of order.items) {
      const key = `${item.name.trim().toLowerCase()}|${item.unitPrice}`;
      const existing = productMap.get(key);
      if (existing) {
        existing.quantity += item.quantity;
        existing.total = roundMoney(existing.total + item.unitPrice * item.quantity);
      } else {
        productMap.set(key, {
          name: item.name,
          category: item.category || 'Otro',
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          total: roundMoney(item.unitPrice * item.quantity),
        });
      }
    }
  }

  const byProduct = Array.from(productMap.values()).sort(
    (a, b) => b.total - a.total || b.quantity - a.quantity
  );

  const byHour = Array.from(hourMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([hour, data]) => ({
      hour,
      label: `${String(hour).padStart(2, '0')}h`,
      total: roundMoney(data.total),
      count: data.count,
    }));

  return {
    dateKey,
    paidCount: paidOrders.length,
    cancelledCount,
    grossSubtotal: roundMoney(grossSubtotal),
    totalDiscounts: roundMoney(totalDiscounts),
    totalTax: roundMoney(totalTax),
    totalTips: roundMoney(totalTips),
    totalSales: roundMoney(totalSales),
    averageTicket: paidOrders.length > 0 ? roundMoney(totalSales / paidOrders.length) : 0,
    byPayment: {
      efectivo: {
        count: byPayment.efectivo.count,
        total: roundMoney(byPayment.efectivo.total),
      },
      tarjeta: {
        count: byPayment.tarjeta.count,
        total: roundMoney(byPayment.tarjeta.total),
      },
      transferencia: {
        count: byPayment.transferencia.count,
        total: roundMoney(byPayment.transferencia.total),
      },
    },
    byProduct,
    byHour,
  };
}

export function buildReceiptText(
  order: Order,
  businessName: string,
  currencySymbol: string
): string {
  const lines: string[] = [];
  lines.push(`${businessName.toUpperCase()}`);
  lines.push(`Orden ${formatFolio(order.folio)} · ${order.dateKey} ${formatTime(order.createdAt)}`);
  if (order.reference) lines.push(`Ref: ${order.reference}`);
  lines.push('------------------------------');
  for (const item of order.items) {
    lines.push(
      `${item.quantity}x ${item.name} — ${formatMoney(item.unitPrice * item.quantity, currencySymbol)}`
    );
    if (item.note) lines.push(`   (${item.note})`);
  }
  lines.push('------------------------------');
  lines.push(`Subtotal: ${formatMoney(order.subtotal, currencySymbol)}`);
  if (order.discountAmount > 0) {
    lines.push(`Descuento: -${formatMoney(order.discountAmount, currencySymbol)}`);
  }
  if (order.taxAmount > 0) {
    lines.push(`Impuesto (${order.taxRate}%): ${formatMoney(order.taxAmount, currencySymbol)}`);
  }
  if (order.tipAmount > 0) {
    lines.push(`Propina: ${formatMoney(order.tipAmount, currencySymbol)}`);
  }
  lines.push(`TOTAL: ${formatMoney(order.total, currencySymbol)}`);
  lines.push(`Pago: ${paymentMethodLabel(order.paymentMethod)}`);
  if (order.paymentMethod === 'efectivo' && order.amountReceived !== undefined) {
    lines.push(`Recibido: ${formatMoney(order.amountReceived, currencySymbol)}`);
    lines.push(`Cambio: ${formatMoney(order.changeDue || 0, currencySymbol)}`);
  }
  if (order.status === 'cancelada') {
    lines.push('*** ORDEN CANCELADA ***');
  }
  if (order.notes) {
    lines.push(`Nota: ${order.notes}`);
  }
  return lines.join('\n');
}

export function buildDailySummaryText(
  summary: DaySummary,
  businessName: string,
  currencySymbol: string,
  startingCash: number
): string {
  const expectedCash = roundMoney(startingCash + summary.byPayment.efectivo.total);
  const lines: string[] = [];
  lines.push(`CORTE DE CAJA — ${businessName.toUpperCase()}`);
  lines.push(`Fecha: ${formatLongDate(summary.dateKey)}`);
  lines.push('==============================');
  lines.push(`Órdenes cobradas: ${summary.paidCount}`);
  if (summary.cancelledCount > 0) {
    lines.push(`Órdenes canceladas: ${summary.cancelledCount}`);
  }
  lines.push(`Ticket promedio: ${formatMoney(summary.averageTicket, currencySymbol)}`);
  lines.push('------------------------------');
  lines.push(`Subtotal bruto: ${formatMoney(summary.grossSubtotal, currencySymbol)}`);
  if (summary.totalDiscounts > 0) {
    lines.push(`Descuentos: -${formatMoney(summary.totalDiscounts, currencySymbol)}`);
  }
  if (summary.totalTax > 0) {
    lines.push(`Impuestos: ${formatMoney(summary.totalTax, currencySymbol)}`);
  }
  if (summary.totalTips > 0) {
    lines.push(`Propinas: ${formatMoney(summary.totalTips, currencySymbol)}`);
  }
  lines.push(`TOTAL DEL DÍA: ${formatMoney(summary.totalSales, currencySymbol)}`);
  lines.push('------------------------------');
  lines.push(
    `Efectivo (${summary.byPayment.efectivo.count}): ${formatMoney(summary.byPayment.efectivo.total, currencySymbol)}`
  );
  lines.push(
    `Tarjeta (${summary.byPayment.tarjeta.count}): ${formatMoney(summary.byPayment.tarjeta.total, currencySymbol)}`
  );
  lines.push(
    `Transferencia (${summary.byPayment.transferencia.count}): ${formatMoney(summary.byPayment.transferencia.total, currencySymbol)}`
  );
  lines.push('------------------------------');
  lines.push(`Fondo inicial: ${formatMoney(startingCash, currencySymbol)}`);
  lines.push(`Efectivo esperado en caja: ${formatMoney(expectedCash, currencySymbol)}`);
  return lines.join('\n');
}
