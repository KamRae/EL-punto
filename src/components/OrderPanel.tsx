import { useMemo, useState } from 'react';
import {
  Banknote,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Minus,
  Plus,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { CartItem, DiscountType, PaymentMethod, RestaurantSettings } from '../types';
import {
  calculateOrderTotals,
  computeSuggestedCashAmounts,
  formatFolio,
  formatMoney,
  roundMoney,
} from '../utils/format';

interface OrderPanelProps {
  nextFolio: number;
  cart: CartItem[];
  reference: string;
  discountType: DiscountType;
  discountValue: number;
  tipMode: 'preset' | 'custom';
  tipPercent: number;
  customTipAmount: number;
  paymentMethod: PaymentMethod;
  cashReceivedInput: string;
  notes: string;
  settings: RestaurantSettings;
  submitting: boolean;
  onChangeReference: (val: string) => void;
  onUpdateQty: (index: number, delta: number) => void;
  onUpdateItemNote: (index: number, note: string) => void;
  onRemoveItem: (index: number) => void;
  onClearCart: () => void;
  onChangeDiscount: (type: DiscountType, value: number) => void;
  onChangeTipPreset: (pct: number) => void;
  onChangeCustomTip: (amount: number) => void;
  onChangePaymentMethod: (method: PaymentMethod) => void;
  onChangeCashReceived: (val: string) => void;
  onChangeNotes: (val: string) => void;
  onSubmitOrder: (totals: {
    subtotal: number;
    discountAmount: number;
    taxRate: number;
    taxAmount: number;
    tipAmount: number;
    total: number;
    amountReceived: number;
    changeDue: number;
  }) => Promise<void>;
  onCloseSheet?: () => void;
}

export function OrderPanel({
  nextFolio,
  cart,
  reference,
  discountType,
  discountValue,
  tipMode,
  tipPercent,
  customTipAmount,
  paymentMethod,
  cashReceivedInput,
  notes,
  settings,
  submitting,
  onChangeReference,
  onUpdateQty,
  onUpdateItemNote,
  onRemoveItem,
  onClearCart,
  onChangeDiscount,
  onChangeTipPreset,
  onChangeCustomTip,
  onChangePaymentMethod,
  onChangeCashReceived,
  onChangeNotes,
  onSubmitOrder,
  onCloseSheet,
}: OrderPanelProps) {
  const [showExtras, setShowExtras] = useState(false);
  const [editingNoteIdx, setEditingNoteIdx] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sym = settings.currencySymbol;

  const subtotal = useMemo(
    () => roundMoney(cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)),
    [cart]
  );

  const baseForTip = useMemo(() => {
    const pre = calculateOrderTotals({
      subtotal,
      discountType,
      discountValue,
      taxEnabled: settings.taxEnabled,
      taxRate: settings.taxRate,
      tipAmount: 0,
    });
    return pre.total;
  }, [subtotal, discountType, discountValue, settings.taxEnabled, settings.taxRate]);

  const computedTip =
    tipMode === 'preset' ? roundMoney((baseForTip * tipPercent) / 100) : roundMoney(customTipAmount);

  const totals = useMemo(
    () =>
      calculateOrderTotals({
        subtotal,
        discountType,
        discountValue,
        taxEnabled: settings.taxEnabled,
        taxRate: settings.taxRate,
        tipAmount: computedTip,
      }),
    [subtotal, discountType, discountValue, settings.taxEnabled, settings.taxRate, computedTip]
  );

  const cashSuggestions = useMemo(
    () => computeSuggestedCashAmounts(totals.total),
    [totals.total]
  );

  const parsedReceived = cashReceivedInput.trim() === '' ? totals.total : Number(cashReceivedInput);
  const safeReceived = Number.isFinite(parsedReceived) ? roundMoney(parsedReceived) : 0;
  const cashShort = paymentMethod === 'efectivo' && cashReceivedInput.trim() !== '' && safeReceived < totals.total;
  const changeDue =
    paymentMethod === 'efectivo' && safeReceived >= totals.total
      ? roundMoney(safeReceived - totals.total)
      : 0;
  const missingCash = cashShort ? roundMoney(totals.total - safeReceived) : 0;

  const totalItemsCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  const handleConfirm = async () => {
    if (cart.length === 0) return;
    if (cashShort) {
      setErrorMsg(`El efectivo recibido es menor al total. Faltan ${formatMoney(missingCash, sym)}.`);
      return;
    }
    setErrorMsg(null);
    await onSubmitOrder({
      ...totals,
      amountReceived: paymentMethod === 'efectivo' ? safeReceived : 0,
      changeDue: paymentMethod === 'efectivo' ? changeDue : 0,
    });
  };

  return (
    <div className="flex flex-col h-full bg-white lg:border lg:border-[#E2E5E1] lg:rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-[#E2E5E1] flex items-center justify-between shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base font-semibold text-[#14171A]">
              Cuenta actual
            </h2>
            <span className="font-mono-num text-xs text-[#525B65]">
              {formatFolio(nextFolio)}
            </span>
          </div>
          <p className="text-xs text-[#525B65] mt-0.5 tabular-nums">
            {totalItemsCount === 0
              ? 'Agrega productos del menú'
              : `${totalItemsCount} ${totalItemsCount === 1 ? 'artículo' : 'artículos'}`}
          </p>
        </div>

        <div className="flex items-center gap-1">
          {cart.length > 0 && (
            <button
              type="button"
              onClick={onClearCart}
              className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-[#525B65] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
            >
              Limpiar
            </button>
          )}
          {onCloseSheet && (
            <button
              type="button"
              onClick={onCloseSheet}
              aria-label="Cerrar cuenta"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#525B65] hover:bg-[#EFEFED] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable middle */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {/* Reference / Table selector */}
        <div>
          <label className="block text-xs font-medium text-[#525B65] mb-1.5">
            Mesa o cliente
          </label>
          <input
            type="text"
            value={reference}
            onChange={(e) => onChangeReference(e.target.value)}
            placeholder="Ej. Mesa 1, Para llevar, Carlos"
            maxLength={80}
            className="w-full min-h-[42px] px-3 rounded-xl border border-[#E2E5E1] bg-[#FAFBF9] text-sm text-[#14171A] placeholder:text-[#8A939E] focus:outline-none focus:border-[#0F5C45] focus:bg-white transition-colors"
          />
          <div className="flex items-center gap-1.5 mt-2 overflow-x-auto no-scrollbar pb-0.5">
            {settings.quickReferences.map((ref) => {
              const active = reference === ref;
              return (
                <button
                  key={ref}
                  type="button"
                  onClick={() => onChangeReference(active ? '' : ref)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#14171A] text-white'
                      : 'bg-[#F2F3F0] text-[#525B65] hover:text-[#14171A]'
                  }`}
                >
                  {ref}
                </button>
              );
            })}
          </div>
        </div>

        {/* Cart Items */}
        {cart.length === 0 ? (
          <div className="py-10 text-center border-t border-b border-dashed border-[#E2E5E1]">
            <p className="text-sm font-medium text-[#525B65]">La orden está vacía</p>
            <p className="text-xs text-[#737C87] mt-1">
              Toca cualquier platillo o bebida para sumarlo a la cuenta.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#ECEEEB] border-t border-b border-[#E2E5E1]">
            {cart.map((item, idx) => (
              <li key={`${item.itemId}-${idx}`} className="py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#14171A] leading-snug">
                      {item.name}
                    </p>
                    <p className="text-xs text-[#525B65] font-mono-num mt-0.5">
                      {formatMoney(item.unitPrice, sym)} c/u
                      {item.isCustom ? ' · Libre' : ''}
                    </p>
                  </div>
                  <p className="font-mono-num text-sm font-semibold text-[#14171A] shrink-0">
                    {formatMoney(item.unitPrice * item.quantity, sym)}
                  </p>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(idx, -1)}
                      aria-label={`Quitar uno de ${item.name}`}
                      className="min-h-[38px] min-w-[38px] rounded-lg border border-[#E2E5E1] flex items-center justify-center text-[#14171A] hover:bg-[#F2F3F0] active:scale-95 transition cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="min-w-[32px] text-center font-mono-num text-sm font-semibold text-[#14171A]">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQty(idx, 1)}
                      aria-label={`Agregar uno de ${item.name}`}
                      className="min-h-[38px] min-w-[38px] rounded-lg border border-[#E2E5E1] flex items-center justify-center text-[#14171A] hover:bg-[#F2F3F0] active:scale-95 transition cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingNoteIdx(editingNoteIdx === idx ? null : idx)
                      }
                      className="min-h-[38px] px-2.5 rounded-lg text-xs font-medium text-[#525B65] hover:bg-[#F2F3F0] cursor-pointer"
                    >
                      {item.note ? 'Editar nota' : '+ Nota'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(idx)}
                      aria-label={`Eliminar ${item.name}`}
                      className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-[#737C87] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {editingNoteIdx === idx && (
                  <input
                    type="text"
                    value={item.note ?? ''}
                    onChange={(e) => onUpdateItemNote(idx, e.target.value)}
                    placeholder="Sin cebolla, salsa aparte..."
                    maxLength={120}
                    className="mt-2 w-full min-h-[38px] px-3 rounded-lg border border-[#E2E5E1] text-xs text-[#14171A] focus:outline-none focus:border-[#0F5C45]"
                  />
                )}
              </li>
            ))}
          </ul>
        )}

        {/* Collapsible Extras: Discount, Tip, Order Note */}
        {cart.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowExtras((prev) => !prev)}
              className="w-full min-h-[40px] flex items-center justify-between text-xs font-medium text-[#525B65] hover:text-[#14171A] cursor-pointer"
            >
              <span>
                Descuento, propina y notas
                {(totals.discountAmount > 0 || totals.tipAmount > 0 || notes.trim()) && ' · activo'}
              </span>
              {showExtras ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {showExtras && (
              <div className="pt-2 space-y-3 border-t border-[#ECEEEB]">
                {/* Discount */}
                <div>
                  <label className="block text-xs font-medium text-[#525B65] mb-1.5">
                    Descuento
                  </label>
                  <div className="flex gap-2">
                    <div className="flex bg-[#F2F3F0] p-1 rounded-lg shrink-0">
                      {(['none', 'percent', 'fixed'] as DiscountType[]).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() =>
                            onChangeDiscount(t, t === 'none' ? 0 : discountValue)
                          }
                          className={`px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                            discountType === t
                              ? 'bg-white text-[#14171A] shadow-xs'
                              : 'text-[#525B65]'
                          }`}
                        >
                          {t === 'none' ? 'No' : t === 'percent' ? '%' : sym}
                        </button>
                      ))}
                    </div>
                    {discountType !== 'none' && (
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max={discountType === 'percent' ? 100 : subtotal}
                        step="0.01"
                        value={discountValue || ''}
                        onChange={(e) => onChangeDiscount(discountType, Number(e.target.value) || 0)}
                        placeholder={discountType === 'percent' ? '10' : '25.00'}
                        className="flex-1 min-w-0 min-h-[38px] px-3 rounded-lg border border-[#E2E5E1] text-sm font-mono-num focus:outline-none focus:border-[#0F5C45]"
                      />
                    )}
                  </div>
                </div>

                {/* Tip */}
                <div>
                  <label className="block text-xs font-medium text-[#525B65] mb-1.5">
                    Propina
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {settings.tipPresets.map((pct) => {
                      const active = tipMode === 'preset' && tipPercent === pct;
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => onChangeTipPreset(pct)}
                          className={`min-h-[36px] px-3 rounded-lg text-xs font-medium tabular-nums cursor-pointer ${
                            active
                              ? 'bg-[#14171A] text-white'
                              : 'bg-[#F2F3F0] text-[#525B65] hover:text-[#14171A]'
                          }`}
                        >
                          {pct === 0 ? 'Sin propina' : `${pct}%`}
                        </button>
                      );
                    })}
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={tipMode === 'custom' ? customTipAmount || '' : ''}
                      onChange={(e) => onChangeCustomTip(Number(e.target.value) || 0)}
                      placeholder={`${sym} Otro`}
                      className="w-24 min-h-[36px] px-2.5 rounded-lg border border-[#E2E5E1] text-xs font-mono-num focus:outline-none focus:border-[#0F5C45]"
                    />
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-xs font-medium text-[#525B65] mb-1.5">
                    Nota de la orden
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => onChangeNotes(e.target.value)}
                    placeholder="Ej. Entregar con cubiertos extra"
                    maxLength={300}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#E2E5E1] text-xs text-[#14171A] focus:outline-none focus:border-[#0F5C45]"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Payment Method & Cash Change Calculator */}
        {cart.length > 0 && (
          <div className="space-y-3 pt-1">
            <div>
              <span className="block text-xs font-medium text-[#525B65] mb-1.5">
                Método de pago
              </span>
              <div className="grid grid-cols-3 gap-1.5 bg-[#F2F3F0] p-1 rounded-xl">
                {(
                  [
                    { id: 'efectivo', label: 'Efectivo', Icon: Banknote },
                    { id: 'tarjeta', label: 'Tarjeta', Icon: CreditCard },
                    { id: 'transferencia', label: 'Transf.', Icon: Smartphone },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = paymentMethod === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onChangePaymentMethod(id);
                        setErrorMsg(null);
                      }}
                      className={`min-h-[42px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-[#0F5C45] shadow-xs'
                          : 'text-[#525B65] hover:text-[#14171A]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {paymentMethod === 'efectivo' && (
              <div className="rounded-xl border border-[#E2E5E1] bg-[#FAFBF9] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#525B65] whitespace-nowrap">
                    Paga con ({sym})
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={cashReceivedInput}
                    onChange={(e) => {
                      onChangeCashReceived(e.target.value);
                      setErrorMsg(null);
                    }}
                    placeholder={totals.total.toFixed(2)}
                    className="w-32 min-h-[40px] px-3 rounded-lg border border-[#E2E5E1] bg-white text-right font-mono-num text-sm font-semibold text-[#14171A] focus:outline-none focus:border-[#0F5C45]"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {cashSuggestions.map((amt, i) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        onChangeCashReceived(String(amt));
                        setErrorMsg(null);
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg border border-[#E2E5E1] bg-white hover:bg-[#E9F3EF] hover:border-[#0F5C45]/40 text-xs font-mono-num font-medium text-[#14171A] cursor-pointer"
                    >
                      {i === 0 ? 'Exacto' : formatMoney(amt, sym)}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#E2E5E1]">
                  <span className="text-xs font-medium text-[#525B65]">
                    {cashShort ? 'Falta por pagar' : 'Cambio a devolver'}
                  </span>
                  <span
                    className={`font-mono-num text-base font-semibold ${
                      cashShort ? 'text-red-700' : 'text-[#0F5C45]'
                    }`}
                  >
                    {formatMoney(cashShort ? missingCash : changeDue, sym)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Footer Total + Submit */}
      <div className="shrink-0 p-4 border-t border-[#E2E5E1] bg-white space-y-3 pb-safe">
        <div className="space-y-1 text-xs text-[#525B65]">
          {(totals.discountAmount > 0 || totals.taxAmount > 0 || totals.tipAmount > 0) && (
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="font-mono-num">{formatMoney(totals.subtotal, sym)}</span>
            </div>
          )}
          {totals.discountAmount > 0 && (
            <div className="flex justify-between">
              <span>Descuento</span>
              <span className="font-mono-num">-{formatMoney(totals.discountAmount, sym)}</span>
            </div>
          )}
          {totals.taxAmount > 0 && (
            <div className="flex justify-between">
              <span>IVA ({totals.taxRate}%)</span>
              <span className="font-mono-num">{formatMoney(totals.taxAmount, sym)}</span>
            </div>
          )}
          {totals.tipAmount > 0 && (
            <div className="flex justify-between">
              <span>Propina</span>
              <span className="font-mono-num">{formatMoney(totals.tipAmount, sym)}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between pt-0.5">
            <span className="text-sm font-semibold text-[#14171A]">Total a pagar</span>
            <span className="font-mono-num text-2xl font-semibold text-[#14171A]">
              {formatMoney(totals.total, sym)}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={cart.length === 0 || submitting || cashShort}
          onClick={handleConfirm}
          className="w-full min-h-[50px] px-4 rounded-xl bg-[#0F5C45] hover:bg-[#0B4635] disabled:bg-[#CFD5CE] disabled:text-[#66707A] text-white text-sm font-semibold transition-colors active:scale-[0.99] cursor-pointer"
        >
          {submitting
            ? 'Guardando orden...'
            : cart.length === 0
            ? 'Agrega productos para cobrar'
            : `Cobrar ${formatMoney(totals.total, sym)}`}
        </button>
      </div>
    </div>
  );
}
