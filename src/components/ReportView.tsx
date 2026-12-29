import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import { Order, RestaurantSettings } from '../types';
import { exportDayToExcel, exportDayToPdf } from '../utils/exports';
import {
  buildDailySummaryText,
  buildDaySummary,
  formatLongDate,
  formatMoney,
  getLocalDateKey,
  roundMoney,
} from '../utils/format';

interface ReportViewProps {
  orders: Order[];
  settings: RestaurantSettings;
  selectedDate: string;
  startingCashByDate: Record<string, number>;
  onChangeDate: (dateKey: string) => void;
  onSaveStartingCash: (dateKey: string, amount: number) => Promise<void>;
}

export function ReportView({
  orders,
  settings,
  selectedDate,
  startingCashByDate,
  onChangeDate,
  onSaveStartingCash,
}: ReportViewProps) {
  const [scope, setScope] = useState<'day' | 'all'>('day');
  const [copied, setCopied] = useState(false);
  const [cashInput, setCashInput] = useState('');
  const [countedCashInput, setCountedCashInput] = useState('');
  const [savingCash, setSavingCash] = useState(false);

  const sym = settings.currencySymbol;
  const todayKey = getLocalDateKey();

  const storedStartingCash =
    startingCashByDate[selectedDate] ?? settings.defaultStartingCash;

  useEffect(() => {
    setCashInput(String(storedStartingCash));
    setCountedCashInput('');
  }, [selectedDate, storedStartingCash]);

  const scopedOrders = useMemo(
    () =>
      scope === 'day'
        ? orders.filter((o) => o.dateKey === selectedDate)
        : orders,
    [orders, selectedDate, scope]
  );

  const daySummary = useMemo(() => {
    if (scope === 'day') {
      return buildDaySummary(selectedDate, orders);
    }
    // Aggregate across all dates when scope === 'all'
    const allFakeDate = scopedOrders.map((o) => ({ ...o, dateKey: 'ALL' }));
    return buildDaySummary('ALL', allFakeDate);
  }, [orders, scopedOrders, selectedDate, scope]);

  const expectedCash = roundMoney(storedStartingCash + daySummary.byPayment.efectivo.total);
  const countedCash =
    countedCashInput.trim() === '' ? null : Number(countedCashInput);
  const cashDifference =
    countedCash !== null && Number.isFinite(countedCash)
      ? roundMoney(countedCash - expectedCash)
      : null;

  const maxHourTotal = Math.max(
    1,
    ...daySummary.byHour.map((h) => h.total)
  );

  const handleSaveCash = async () => {
    const val = Number(cashInput);
    if (!Number.isFinite(val) || val < 0) return;
    setSavingCash(true);
    try {
      await onSaveStartingCash(selectedDate, roundMoney(val));
    } finally {
      setSavingCash(false);
    }
  };

  const handleExcelDownload = () => {
    exportDayToExcel({
      dateKey: selectedDate,
      orders,
      settings,
      startingCash: storedStartingCash,
      scope,
    });
  };

  const handlePdfDownload = () => {
    exportDayToPdf({
      dateKey: selectedDate,
      orders,
      settings,
      startingCash: storedStartingCash,
      scope,
    });
  };

  const handleCopySummary = async () => {
    const text = buildDailySummaryText(
      { ...daySummary, dateKey: scope === 'day' ? selectedDate : todayKey },
      settings.businessName,
      sym,
      storedStartingCash
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const paymentRows = [
    { label: 'Efectivo', data: daySummary.byPayment.efectivo },
    { label: 'Tarjeta', data: daySummary.byPayment.tarjeta },
    { label: 'Transferencia', data: daySummary.byPayment.transferencia },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header + Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#14171A]">
            Corte y exportación
          </h1>
          <p className="text-sm text-[#525B65] mt-1">
            {scope === 'day'
              ? formatLongDate(selectedDate)
              : `Historial completo (${daySummary.paidCount} órdenes cobradas)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-[#ECEEEB] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setScope('day')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium cursor-pointer ${
                scope === 'day'
                  ? 'bg-white text-[#14171A] shadow-xs'
                  : 'text-[#525B65]'
              }`}
            >
              Este día
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium cursor-pointer ${
                scope === 'all'
                  ? 'bg-white text-[#14171A] shadow-xs'
                  : 'text-[#525B65]'
              }`}
            >
              Todo el historial
            </button>
          </div>

          {scope === 'day' && (
            <label className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] bg-white text-sm text-[#14171A] cursor-pointer">
              <Calendar className="w-4 h-4 text-[#525B65]" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) onChangeDate(e.target.value);
                }}
                className="bg-transparent text-sm font-medium focus:outline-none cursor-pointer"
              />
            </label>
          )}
        </div>
      </div>

      {/* Main Focal Card: Total + Download Excel / PDF */}
      <div className="bg-white border border-[#E2E5E1] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[#525B65]">
              {scope === 'day' ? 'Total cobrado del día' : 'Total acumulado'}
            </p>
            <p className="font-mono-num text-4xl sm:text-5xl font-semibold text-[#14171A] tracking-tight mt-1">
              {formatMoney(daySummary.totalSales, sym)}
            </p>
            <p className="text-xs sm:text-sm text-[#525B65] mt-2 tabular-nums">
              {daySummary.paidCount} cobradas
              {daySummary.cancelledCount > 0 && ` · ${daySummary.cancelledCount} canceladas`}
              <span className="mx-1.5" aria-hidden="true">·</span>
              Ticket promedio {formatMoney(daySummary.averageTicket, sym)}
              {daySummary.totalTips > 0 && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  Propinas {formatMoney(daySummary.totalTips, sym)}
                </>
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:w-auto w-full">
            <button
              type="button"
              onClick={handleExcelDownload}
              className="min-h-[48px] px-5 rounded-xl bg-[#0F5C45] hover:bg-[#0B4635] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              Descargar Excel
            </button>
            <button
              type="button"
              onClick={handlePdfDownload}
              className="min-h-[48px] px-5 rounded-xl bg-[#14171A] hover:bg-[#2A2F35] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileText className="w-4 h-4 shrink-0" />
              Descargar PDF
            </button>
            <button
              type="button"
              onClick={handleCopySummary}
              className="min-h-[48px] px-4 rounded-xl border border-[#E2E5E1] hover:bg-[#F6F7F5] text-[#14171A] text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              {copied ? (
                <Check className="w-4 h-4 text-[#0F5C45]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        </div>

        {/* Clean 4-column financial breakdown strip */}
        <div className="mt-6 pt-5 border-t border-[#E2E5E1] grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <p className="text-xs text-[#525B65]">Subtotal bruto</p>
            <p className="font-mono-num text-base font-semibold text-[#14171A] mt-0.5">
              {formatMoney(daySummary.grossSubtotal, sym)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#525B65]">Descuentos</p>
            <p className="font-mono-num text-base font-semibold text-[#14171A] mt-0.5">
              {daySummary.totalDiscounts > 0
                ? `-${formatMoney(daySummary.totalDiscounts, sym)}`
                : formatMoney(0, sym)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#525B65]">Impuestos</p>
            <p className="font-mono-num text-base font-semibold text-[#14171A] mt-0.5">
              {formatMoney(daySummary.totalTax, sym)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#525B65]">Propinas</p>
            <p className="font-mono-num text-base font-semibold text-[#14171A] mt-0.5">
              {formatMoney(daySummary.totalTips, sym)}
            </p>
          </div>
        </div>
      </div>

      {/* Payment Breakdown + Cash Reconciliation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E2E5E1] rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#14171A]">
            Desglose por método de pago
          </h2>

          <div className="space-y-4">
            {paymentRows.map(({ label, data }) => {
              const pct =
                daySummary.totalSales > 0
                  ? (data.total / daySummary.totalSales) * 100
                  : 0;
              return (
                <div key={label} className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-medium text-[#14171A]">
                      {label}{' '}
                      <span className="text-xs font-normal text-[#525B65]">
                        ({data.count})
                      </span>
                    </span>
                    <span className="font-mono-num font-semibold text-[#14171A]">
                      {formatMoney(data.total, sym)}{' '}
                      <span className="text-xs font-normal text-[#525B65]">
                        {pct.toFixed(0)}%
                      </span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#ECEEEB] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0F5C45] transition-all duration-300"
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Cash Drawer Reconciliation */}
        <div className="bg-white border border-[#E2E5E1] rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#14171A]">
            Arqueo de efectivo en caja
          </h2>

          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <label className="text-[#525B65]">Fondo inicial ({sym})</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={cashInput}
                  onChange={(e) => setCashInput(e.target.value)}
                  className="w-28 min-h-[40px] px-3 rounded-xl border border-[#E2E5E1] text-right font-mono-num text-sm focus:outline-none focus:border-[#0F5C45]"
                />
                {scope === 'day' && (
                  <button
                    type="button"
                    disabled={savingCash}
                    onClick={handleSaveCash}
                    className="min-h-[40px] px-3 rounded-xl bg-[#ECEEEB] hover:bg-[#DFE3DD] text-xs font-semibold text-[#14171A] cursor-pointer"
                  >
                    {savingCash ? '...' : 'Guardar'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[#525B65]">Ventas en efectivo</span>
              <span className="font-mono-num font-medium text-[#14171A]">
                {formatMoney(daySummary.byPayment.efectivo.total, sym)}
              </span>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[#E2E5E1]">
              <span className="font-semibold text-[#14171A]">
                Efectivo esperado en caja
              </span>
              <span className="font-mono-num text-lg font-semibold text-[#0F5C45]">
                {formatMoney(expectedCash, sym)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <label className="text-[#525B65]">Efectivo contado ({sym})</label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={countedCashInput}
                onChange={(e) => setCountedCashInput(e.target.value)}
                placeholder="Opcional"
                className="w-28 min-h-[40px] px-3 rounded-xl border border-[#E2E5E1] text-right font-mono-num text-sm focus:outline-none focus:border-[#0F5C45]"
              />
            </div>

            {cashDifference !== null && (
              <div className="flex items-center justify-between pt-2 border-t border-dashed border-[#CFD5CE]">
                <span className="text-xs font-medium text-[#525B65]">
                  {cashDifference === 0
                    ? 'Caja cuadrada'
                    : cashDifference > 0
                    ? 'Sobrante en caja'
                    : 'Faltante en caja'}
                </span>
                <span
                  className={`font-mono-num text-sm font-semibold ${
                    cashDifference === 0
                      ? 'text-[#0F5C45]'
                      : cashDifference > 0
                      ? 'text-amber-800'
                      : 'text-red-700'
                  }`}
                >
                  {cashDifference > 0 ? '+' : ''}
                  {formatMoney(cashDifference, sym)}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Hourly sales + Top products */}
      {daySummary.byHour.length > 0 && (
        <div className="bg-white border border-[#E2E5E1] rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#14171A]">
            Ventas por hora
          </h2>
          <div className="flex items-end gap-2 sm:gap-3 h-40 overflow-x-auto pb-1">
            {daySummary.byHour.map((h) => {
              const heightPct = Math.max(8, (h.total / maxHourTotal) * 100);
              return (
                <div
                  key={h.hour}
                  className="flex-1 min-w-[44px] h-full flex flex-col items-center justify-end gap-1.5"
                >
                  <span className="font-mono-num text-[11px] text-[#525B65] whitespace-nowrap">
                    {sym}
                    {Math.round(h.total)}
                  </span>
                  <div
                    className="w-full max-w-[44px] rounded-t-lg bg-[#0F5C45]/85 transition-all"
                    style={{ height: `${heightPct * 0.72}%` }}
                  />
                  <span className="font-mono-num text-xs text-[#525B65]">
                    {h.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Product Sales Table */}
      <div className="bg-white border border-[#E2E5E1] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E5E1]">
          <h2 className="font-display text-lg font-semibold text-[#14171A]">
            Productos vendidos
          </h2>
        </div>

        {daySummary.byProduct.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#525B65]">
            Aún no hay productos vendidos en este periodo.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E5E1] text-xs text-[#525B65] bg-[#FAFBF9]">
                  <th className="py-3 px-5 font-medium">Producto</th>
                  <th className="py-3 px-4 font-medium">Categoría</th>
                  <th className="py-3 px-4 font-medium text-right">Cant.</th>
                  <th className="py-3 px-4 font-medium text-right">P. unit.</th>
                  <th className="py-3 px-5 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEEB] text-sm">
                {daySummary.byProduct.map((p, idx) => (
                  <tr key={`${p.name}-${idx}`}>
                    <td className="py-3 px-5 font-medium text-[#14171A]">
                      {p.name}
                    </td>
                    <td className="py-3 px-4 text-[#525B65]">{p.category}</td>
                    <td className="py-3 px-4 text-right font-mono-num text-[#14171A]">
                      {p.quantity}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-[#525B65]">
                      {formatMoney(p.unitPrice, sym)}
                    </td>
                    <td className="py-3 px-5 text-right font-mono-num font-semibold text-[#14171A]">
                      {formatMoney(p.total, sym)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
