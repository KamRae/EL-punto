import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { DaySummary, Order, RestaurantSettings } from '../types';
import {
  buildDaySummary,
  formatFolio,
  formatLongDate,
  formatMoney,
  formatTime,
  paymentMethodLabel,
  roundMoney,
} from './format';

export function exportDayToExcel(params: {
  dateKey: string;
  orders: Order[];
  settings: RestaurantSettings;
  startingCash: number;
  scope: 'day' | 'all';
}): void {
  const { dateKey, orders, settings, startingCash, scope } = params;
  const scopedOrders =
    scope === 'day' ? orders.filter((o) => o.dateKey === dateKey) : [...orders];
  scopedOrders.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const workbook = XLSX.utils.book_new();
  const sym = settings.currencySymbol;
  const titleLabel = scope === 'day' ? formatLongDate(dateKey) : 'Historial completo';

  // Sheet 1: Resumen
  const summaryRows: Array<Array<string | number>> = [];
  if (scope === 'day') {
    const summary: DaySummary = buildDaySummary(dateKey, scopedOrders);
    const expectedCash = roundMoney(startingCash + summary.byPayment.efectivo.total);

    summaryRows.push([settings.businessName.toUpperCase()]);
    summaryRows.push(['Reporte de Corte de Caja']);
    summaryRows.push(['Fecha', titleLabel]);
    if (settings.address) summaryRows.push(['Dirección', settings.address]);
    if (settings.phone) summaryRows.push(['Teléfono', settings.phone]);
    summaryRows.push([]);
    summaryRows.push(['Concepto', 'Valor']);
    summaryRows.push(['Órdenes cobradas', summary.paidCount]);
    summaryRows.push(['Órdenes canceladas', summary.cancelledCount]);
    summaryRows.push(['Ticket promedio', roundMoney(summary.averageTicket)]);
    summaryRows.push(['Subtotal bruto', roundMoney(summary.grossSubtotal)]);
    summaryRows.push(['Descuentos', roundMoney(-summary.totalDiscounts)]);
    summaryRows.push(['Impuestos', roundMoney(summary.totalTax)]);
    summaryRows.push(['Propinas', roundMoney(summary.totalTips)]);
    summaryRows.push(['TOTAL COBRADO', roundMoney(summary.totalSales)]);
    summaryRows.push([]);
    summaryRows.push(['Método de pago', 'Órdenes', `Total (${sym})`]);
    summaryRows.push(['Efectivo', summary.byPayment.efectivo.count, roundMoney(summary.byPayment.efectivo.total)]);
    summaryRows.push(['Tarjeta', summary.byPayment.tarjeta.count, roundMoney(summary.byPayment.tarjeta.total)]);
    summaryRows.push(['Transferencia', summary.byPayment.transferencia.count, roundMoney(summary.byPayment.transferencia.total)]);
    summaryRows.push([]);
    summaryRows.push(['Control de efectivo en caja', '']);
    summaryRows.push(['Fondo inicial de caja', roundMoney(startingCash)]);
    summaryRows.push(['Ventas en efectivo', roundMoney(summary.byPayment.efectivo.total)]);
    summaryRows.push(['Efectivo esperado en caja', expectedCash]);
  } else {
    const paid = scopedOrders.filter((o) => o.status === 'pagada');
    const totalSales = roundMoney(paid.reduce((acc, o) => acc + o.total, 0));
    const totalTips = roundMoney(paid.reduce((acc, o) => acc + o.tipAmount, 0));
    const totalTax = roundMoney(paid.reduce((acc, o) => acc + o.taxAmount, 0));
    const totalDiscounts = roundMoney(paid.reduce((acc, o) => acc + o.discountAmount, 0));
    const eff = paid.filter((o) => o.paymentMethod === 'efectivo');
    const tar = paid.filter((o) => o.paymentMethod === 'tarjeta');
    const trf = paid.filter((o) => o.paymentMethod === 'transferencia');

    summaryRows.push([settings.businessName.toUpperCase()]);
    summaryRows.push(['Historial Completo de Ventas']);
    summaryRows.push(['Generado el', new Date().toLocaleString('es-MX')]);
    summaryRows.push([]);
    summaryRows.push(['Concepto', 'Valor']);
    summaryRows.push(['Órdenes cobradas', paid.length]);
    summaryRows.push(['Órdenes canceladas', scopedOrders.length - paid.length]);
    summaryRows.push(['Descuentos', roundMoney(-totalDiscounts)]);
    summaryRows.push(['Impuestos', totalTax]);
    summaryRows.push(['Propinas', totalTips]);
    summaryRows.push(['TOTAL COBRADO', totalSales]);
    summaryRows.push([]);
    summaryRows.push(['Método de pago', 'Órdenes', `Total (${sym})`]);
    summaryRows.push(['Efectivo', eff.length, roundMoney(eff.reduce((a, o) => a + o.total, 0))]);
    summaryRows.push(['Tarjeta', tar.length, roundMoney(tar.reduce((a, o) => a + o.total, 0))]);
    summaryRows.push(['Transferencia', trf.length, roundMoney(trf.reduce((a, o) => a + o.total, 0))]);
  }

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 28 }, { wch: 18 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(workbook, wsSummary, 'Resumen');

  // Sheet 2: Detalle de Órdenes
  const orderHeaders = [
    'Folio',
    'Fecha',
    'Hora',
    'Mesa / Cliente',
    'Estado',
    'Método de pago',
    'Productos',
    'Subtotal',
    'Descuento',
    'Impuesto',
    'Propina',
    'Total',
    'Recibido',
    'Cambio',
    'Notas',
  ];

  const orderRows = scopedOrders.map((o) => [
    formatFolio(o.folio),
    o.dateKey,
    formatTime(o.createdAt),
    o.reference || '',
    o.status === 'pagada' ? 'Pagada' : 'Cancelada',
    paymentMethodLabel(o.paymentMethod),
    o.items.map((i) => `${i.quantity}x ${i.name}`).join(', '),
    roundMoney(o.subtotal),
    roundMoney(o.discountAmount),
    roundMoney(o.taxAmount),
    roundMoney(o.tipAmount),
    roundMoney(o.total),
    o.paymentMethod === 'efectivo' ? roundMoney(o.amountReceived ?? o.total) : '',
    o.paymentMethod === 'efectivo' ? roundMoney(o.changeDue ?? 0) : '',
    o.notes || '',
  ]);

  const wsOrders = XLSX.utils.aoa_to_sheet([orderHeaders, ...orderRows]);
  wsOrders['!cols'] = [
    { wch: 10 },
    { wch: 12 },
    { wch: 8 },
    { wch: 18 },
    { wch: 12 },
    { wch: 15 },
    { wch: 42 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(workbook, wsOrders, 'Órdenes');

  // Sheet 3: Productos vendidos
  const productMap = new Map<
    string,
    { name: string; category: string; unitPrice: number; quantity: number; total: number }
  >();
  for (const o of scopedOrders) {
    if (o.status !== 'pagada') continue;
    for (const item of o.items) {
      const key = `${item.name.trim().toLowerCase()}|${item.unitPrice}`;
      const existing = productMap.get(key);
      if (existing) {
        existing.quantity += item.quantity;
        existing.total = roundMoney(existing.total + item.unitPrice * item.quantity);
      } else {
        productMap.set(key, {
          name: item.name,
          category: item.category || 'Otro',
          unitPrice: roundMoney(item.unitPrice),
          quantity: item.quantity,
          total: roundMoney(item.unitPrice * item.quantity),
        });
      }
    }
  }
  const productRows = Array.from(productMap.values())
    .sort((a, b) => b.total - a.total)
    .map((p) => [p.name, p.category, p.quantity, p.unitPrice, p.total]);

  const wsProducts = XLSX.utils.aoa_to_sheet([
    ['Producto', 'Categoría', 'Cantidad vendida', 'Precio unitario', 'Total vendido'],
    ...productRows,
  ]);
  wsProducts['!cols'] = [{ wch: 30 }, { wch: 20 }, { wch: 16 }, { wch: 16 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(workbook, wsProducts, 'Productos');

  const safeBusiness = settings.businessName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'ElPunto';
  const fileName =
    scope === 'day'
      ? `${safeBusiness}_Ventas_${dateKey}.xlsx`
      : `${safeBusiness}_Historial_Ventas.xlsx`;

  XLSX.writeFile(workbook, fileName);
}

export function exportDayToPdf(params: {
  dateKey: string;
  orders: Order[];
  settings: RestaurantSettings;
  startingCash: number;
  scope: 'day' | 'all';
}): void {
  const { dateKey, orders, settings, startingCash, scope } = params;
  const scopedOrders =
    scope === 'day' ? orders.filter((o) => o.dateKey === dateKey) : [...orders];
  scopedOrders.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const sym = settings.currencySymbol;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Brand header bar
  doc.setFillColor(15, 92, 69); // #0F5C45
  doc.rect(0, 0, pageWidth, 26, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(settings.businessName, 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const subLabel =
    scope === 'day'
      ? `Corte diario de ventas · ${formatLongDate(dateKey)}`
      : `Historial completo de ventas · Generado ${new Date().toLocaleDateString('es-MX')}`;
  doc.text(subLabel, 14, 19);

  if (settings.phone || settings.address) {
    const contact = [settings.address, settings.phone].filter(Boolean).join(' · ');
    doc.setFontSize(8);
    doc.text(contact, pageWidth - 14, 19, { align: 'right' });
  }

  let cursorY = 34;

  // Compute summary metrics
  const paidOrders = scopedOrders.filter((o) => o.status === 'pagada');
  const cancelledCount = scopedOrders.length - paidOrders.length;
  const grossSubtotal = roundMoney(paidOrders.reduce((a, o) => a + o.subtotal, 0));
  const totalDiscounts = roundMoney(paidOrders.reduce((a, o) => a + o.discountAmount, 0));
  const totalTax = roundMoney(paidOrders.reduce((a, o) => a + o.taxAmount, 0));
  const totalTips = roundMoney(paidOrders.reduce((a, o) => a + o.tipAmount, 0));
  const totalSales = roundMoney(paidOrders.reduce((a, o) => a + o.total, 0));
  const avgTicket = paidOrders.length > 0 ? roundMoney(totalSales / paidOrders.length) : 0;

  const effOrders = paidOrders.filter((o) => o.paymentMethod === 'efectivo');
  const tarOrders = paidOrders.filter((o) => o.paymentMethod === 'tarjeta');
  const trfOrders = paidOrders.filter((o) => o.paymentMethod === 'transferencia');
  const effTotal = roundMoney(effOrders.reduce((a, o) => a + o.total, 0));
  const tarTotal = roundMoney(tarOrders.reduce((a, o) => a + o.total, 0));
  const trfTotal = roundMoney(trfOrders.reduce((a, o) => a + o.total, 0));
  const expectedCash = roundMoney(startingCash + effTotal);

  // KPI strip
  const boxGap = 4;
  const boxWidth = (pageWidth - 28 - boxGap * 3) / 4;
  const kpis = [
    { label: 'TOTAL DEL DÍA', value: formatMoney(totalSales, sym) },
    { label: 'ÓRDENES COBRADAS', value: `${paidOrders.length}` },
    { label: 'TICKET PROMEDIO', value: formatMoney(avgTicket, sym) },
    {
      label: scope === 'day' ? 'EFECTIVO EN CAJA' : 'CANCELADAS',
      value: scope === 'day' ? formatMoney(expectedCash, sym) : `${cancelledCount}`,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = 14 + idx * (boxWidth + boxGap);
    doc.setFillColor(246, 247, 245);
    doc.setDrawColor(226, 229, 225);
    doc.roundedRect(x, cursorY, boxWidth, 16, 2, 2, 'FD');
    doc.setTextColor(82, 91, 101);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(kpi.label, x + 3.5, cursorY + 5.5);
    doc.setTextColor(20, 23, 26);
    doc.setFontSize(11);
    doc.text(kpi.value, x + 3.5, cursorY + 12.5);
  });

  cursorY += 23;

  // Payment breakdown + totals side by side
  doc.setTextColor(20, 23, 26);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Resumen financiero y métodos de pago', 14, cursorY);
  cursorY += 3;

  autoTable(doc, {
    startY: cursorY,
    margin: { left: 14, right: 14 },
    head: [['Método de pago', 'Órdenes', 'Total', '%']],
    body: [
      [
        'Efectivo',
        String(effOrders.length),
        formatMoney(effTotal, sym),
        totalSales > 0 ? `${((effTotal / totalSales) * 100).toFixed(1)}%` : '0%',
      ],
      [
        'Tarjeta',
        String(tarOrders.length),
        formatMoney(tarTotal, sym),
        totalSales > 0 ? `${((tarTotal / totalSales) * 100).toFixed(1)}%` : '0%',
      ],
      [
        'Transferencia',
        String(trfOrders.length),
        formatMoney(trfTotal, sym),
        totalSales > 0 ? `${((trfTotal / totalSales) * 100).toFixed(1)}%` : '0%',
      ],
      [
        'Subtotal bruto',
        '',
        formatMoney(grossSubtotal, sym),
        '',
      ],
      ...(totalDiscounts > 0 ? [['Descuentos', '', `-${formatMoney(totalDiscounts, sym)}`, '']] : []),
      ...(totalTax > 0 ? [['Impuestos', '', formatMoney(totalTax, sym), '']] : []),
      ...(totalTips > 0 ? [['Propinas', '', formatMoney(totalTips, sym), '']] : []),
      ...(scope === 'day'
        ? [
            ['Fondo inicial de caja', '', formatMoney(startingCash, sym), ''],
            ['Efectivo esperado en caja', '', formatMoney(expectedCash, sym), ''],
          ]
        : []),
    ],
    styles: {
      fontSize: 8.5,
      cellPadding: 2.6,
      textColor: [20, 23, 26],
      lineColor: [226, 229, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [20, 23, 26],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right', fontStyle: 'bold' },
      3: { halign: 'right' },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cursorY = (doc as any).lastAutoTable.finalY + 9;

  // Orders detail table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(20, 23, 26);
  doc.text(`Detalle de órdenes (${scopedOrders.length})`, 14, cursorY);
  cursorY += 3;

  const orderBody = scopedOrders.map((o) => [
    formatFolio(o.folio),
    scope === 'day' ? formatTime(o.createdAt) : `${o.dateKey} ${formatTime(o.createdAt)}`,
    o.reference || '—',
    o.items.map((i) => `${i.quantity}x ${i.name}`).join(', '),
    paymentMethodLabel(o.paymentMethod),
    o.status === 'pagada' ? formatMoney(o.total, sym) : `${formatMoney(o.total, sym)} (Canc.)`,
  ]);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: 14, right: 14 },
    head: [['Folio', scope === 'day' ? 'Hora' : 'Fecha/Hora', 'Ref.', 'Productos', 'Pago', 'Total']],
    body: orderBody.length > 0 ? orderBody : [['—', '—', '—', 'Sin órdenes registradas', '—', '—']],
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [20, 23, 26],
      lineColor: [226, 229, 225],
      lineWidth: 0.15,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 92, 69],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 14, fontStyle: 'bold' },
      1: { cellWidth: scope === 'day' ? 14 : 26 },
      2: { cellWidth: 24 },
      3: { cellWidth: 'auto' },
      4: { cellWidth: 22 },
      5: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
    },
  });

  // Products sold table
  const productMap = new Map<
    string,
    { name: string; category: string; unitPrice: number; quantity: number; total: number }
  >();
  for (const o of paidOrders) {
    for (const item of o.items) {
      const key = `${item.name.trim().toLowerCase()}|${item.unitPrice}`;
      const existing = productMap.get(key);
      if (existing) {
        existing.quantity += item.quantity;
        existing.total = roundMoney(existing.total + item.unitPrice * item.quantity);
      } else {
        productMap.set(key, {
          name: item.name,
          category: item.category || 'Otro',
          unitPrice: roundMoney(item.unitPrice),
          quantity: item.quantity,
          total: roundMoney(item.unitPrice * item.quantity),
        });
      }
    }
  }
  const productsSorted = Array.from(productMap.values()).sort((a, b) => b.total - a.total);

  if (productsSorted.length > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    cursorY = (doc as any).lastAutoTable.finalY + 9;
    if (cursorY > 250) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(20, 23, 26);
    doc.text('Resumen por producto vendido', 14, cursorY);
    cursorY += 3;

    autoTable(doc, {
      startY: cursorY,
      margin: { left: 14, right: 14 },
      head: [['Producto', 'Categoría', 'Cant.', 'Precio unit.', 'Total']],
      body: productsSorted.map((p) => [
        p.name,
        p.category,
        String(p.quantity),
        formatMoney(p.unitPrice, sym),
        formatMoney(p.total, sym),
      ]),
      styles: {
        fontSize: 8,
        cellPadding: 2.3,
        textColor: [20, 23, 26],
        lineColor: [226, 229, 225],
        lineWidth: 0.15,
      },
      headStyles: {
        fillColor: [20, 23, 26],
        textColor: [255, 255, 255],
      },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right', fontStyle: 'bold' },
      },
    });
  }

  // Signature line at bottom of last page
  const finalPage = doc.getNumberOfPages();
  doc.setPage(finalPage);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const afterTablesY = ((doc as any).lastAutoTable?.finalY ?? 200) + 18;
  const sigY = Math.min(Math.max(afterTablesY, 230), 272);
  doc.setDrawColor(160, 166, 173);
  doc.line(14, sigY, 85, sigY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(82, 91, 101);
  doc.text('Firma del responsable de caja', 14, sigY + 4.5);

  doc.text(
    `Generado el ${new Date().toLocaleString('es-MX')}`,
    pageWidth - 14,
    sigY + 4.5,
    { align: 'right' }
  );

  // Page numbering
  for (let i = 1; i <= finalPage; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(120, 128, 136);
    doc.text(
      `Página ${i} de ${finalPage} · ${settings.businessName}`,
      pageWidth / 2,
      290,
      { align: 'center' }
    );
  }

  const safeBusiness = settings.businessName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'ElPunto';
  const fileName =
    scope === 'day'
      ? `${safeBusiness}_Corte_${dateKey}.pdf`
      : `${safeBusiness}_Historial_Ventas.pdf`;

  doc.save(fileName);
}
