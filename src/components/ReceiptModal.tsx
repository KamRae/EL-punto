import { useState } from 'react';
import {
  Check,
  Copy,
  Printer,
  Share2,
  X,
  RotateCcw,
  Trash2,
  Ban,
} from 'lucide-react';
import { Order, RestaurantSettings } from '../types';
import {
  buildReceiptText,
  formatFolio,
  formatMoney,
  formatShortDate,
  formatTime,
  paymentMethodLabel,
} from '../utils/format';

interface ReceiptModalProps {
  order: Order;
  settings: RestaurantSettings;
  mode: 'checkout' | 'detail';
  onClose: () => void;
  onCancelOrder?: (orderId: string) => Promise<void>;
  onDeleteOrder?: (orderId: string) => Promise<void>;
  onDuplicateOrder?: (order: Order) => void;
}

export function ReceiptModal({
  order,
  settings,
  mode,
  onClose,
  onCancelOrder,
  onDeleteOrder,
  onDuplicateOrder,
}: ReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'none' | 'cancel' | 'delete'>('none');
  const [busy, setBusy] = useState(false);
  const sym = settings.currencySymbol;

  const receiptText = buildReceiptText(order, settings.businessName, sym);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${settings.businessName} · Orden ${formatFolio(order.folio)}`,
          text: receiptText,
        });
        return;
      } catch {
        // User canceled share sheet
      }
    }
    await handleCopy();
  };

  const handlePrint = () => {
    window.print();
  };

  const handleConfirmCancel = async () => {
    if (!onCancelOrder) return;
    setBusy(true);
    try {
      await onCancelOrder(order.id);
      setConfirmAction('none');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!onDeleteOrder) return;
    setBusy(true);
    try {
      await onDeleteOrder(order.id);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden animate-sheet-up border border-[#E2E5E1]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sheet grab handle (mobile) */}
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] mx-auto mt-2.5" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E5E1]">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#14171A]">
              {mode === 'checkout'
                ? 'Orden cobrada'
                : `Orden ${formatFolio(order.folio)}`}
            </h2>
            <p className="text-xs text-[#525B65] mt-0.5 tabular-nums">
              {formatShortDate(order.dateKey)} · {formatTime(order.createdAt)}
              {order.reference ? ` · ${order.reference}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#525B65] hover:bg-[#EFEFED] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 py-4 space-y-4">
          {order.status === 'cancelada' && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-medium text-red-800">
              Esta orden está cancelada y no suma al total del día.
            </div>
          )}

          {mode === 'checkout' && order.status === 'pagada' && (
            <div className="rounded-xl bg-[#E9F3EF] px-4 py-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-[#0F5C45]">Total cobrado</p>
                <p className="font-mono-num text-2xl font-semibold text-[#0F5C45] mt-0.5">
                  {formatMoney(order.total, sym)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#0F5C45]">{paymentMethodLabel(order.paymentMethod)}</p>
                {order.paymentMethod === 'efectivo' && (order.changeDue ?? 0) > 0 && (
                  <p className="text-sm font-semibold text-[#14171A] mt-0.5 tabular-nums">
                    Cambio: {formatMoney(order.changeDue ?? 0, sym)}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Receipt Breakdown */}
          <div className="border border-[#E2E5E1] rounded-xl p-4 bg-[#FAFBF9]">
            <div className="text-center pb-3 border-b border-dashed border-[#CFD5CE]">
              <p className="font-display font-semibold text-base text-[#14171A]">
                {settings.businessName}
              </p>
              {(settings.address || settings.phone) && (
                <p className="text-xs text-[#525B65] mt-0.5">
                  {[settings.address, settings.phone].filter(Boolean).join(' · ')}
                </p>
              )}
              <p className="text-xs text-[#525B65] mt-1 font-mono-num">
                Folio {formatFolio(order.folio)} · {order.dateKey} {formatTime(order.createdAt)}
              </p>
            </div>

            <ul className="py-3 space-y-2 border-b border-dashed border-[#CFD5CE]">
              {order.items.map((item, idx) => (
                <li key={`${item.itemId}-${idx}`} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="text-[#14171A]">
                      <span className="font-mono-num font-medium mr-1.5">{item.quantity}x</span>
                      <span>{item.name}</span>
                    </p>
                    {item.note && (
                      <p className="text-xs text-[#525B65] mt-0.5">{item.note}</p>
                    )}
                  </div>
                  <span className="font-mono-num text-[#14171A] shrink-0">
                    {formatMoney(item.unitPrice * item.quantity, sym)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="pt-3 space-y-1.5 text-sm">
              <div className="flex justify-between text-[#525B65]">
                <span>Subtotal</span>
                <span className="font-mono-num">{formatMoney(order.subtotal, sym)}</span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex justify-between text-[#525B65]">
                  <span>
                    Descuento
                    {order.discountType === 'percent' ? ` (${order.discountValue}%)` : ''}
                  </span>
                  <span className="font-mono-num">-{formatMoney(order.discountAmount, sym)}</span>
                </div>
              )}
              {order.taxAmount > 0 && (
                <div className="flex justify-between text-[#525B65]">
                  <span>IVA ({order.taxRate}%)</span>
                  <span className="font-mono-num">{formatMoney(order.taxAmount, sym)}</span>
                </div>
              )}
              {order.tipAmount > 0 && (
                <div className="flex justify-between text-[#525B65]">
                  <span>Propina</span>
                  <span className="font-mono-num">{formatMoney(order.tipAmount, sym)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[#E2E5E1] text-base font-semibold text-[#14171A]">
                <span>Total a pagar</span>
                <span className="font-mono-num">{formatMoney(order.total, sym)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#525B65] pt-1">
                <span>Método de pago</span>
                <span className="font-medium text-[#14171A]">
                  {paymentMethodLabel(order.paymentMethod)}
                </span>
              </div>
              {order.paymentMethod === 'efectivo' && (
                <>
                  <div className="flex justify-between text-xs text-[#525B65]">
                    <span>Recibido</span>
                    <span className="font-mono-num">
                      {formatMoney(order.amountReceived ?? order.total, sym)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-[#525B65]">
                    <span>Cambio</span>
                    <span className="font-mono-num font-medium text-[#14171A]">
                      {formatMoney(order.changeDue ?? 0, sym)}
                    </span>
                  </div>
                </>
              )}
            </div>

            {order.notes && (
              <p className="mt-3 pt-2.5 border-t border-dashed border-[#CFD5CE] text-xs text-[#525B65]">
                Nota: {order.notes}
              </p>
            )}
          </div>

          {/* Inline confirm dialog for cancel/delete */}
          {confirmAction !== 'none' && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 space-y-3">
              <p className="text-sm text-red-900 font-medium">
                {confirmAction === 'cancel'
                  ? '¿Cancelar esta orden? Seguirá en el historial marcada como cancelada.'
                  : '¿Eliminar esta orden permanentemente? No se podrá recuperar.'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction('none')}
                  className="flex-1 min-h-[44px] rounded-lg border border-[#E2E5E1] bg-white text-sm font-medium text-[#14171A] cursor-pointer"
                >
                  Volver
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={confirmAction === 'cancel' ? handleConfirmCancel : handleConfirmDelete}
                  className="flex-1 min-h-[44px] rounded-lg bg-[#B91C1C] hover:bg-red-800 disabled:opacity-60 text-sm font-medium text-white cursor-pointer"
                >
                  {busy
                    ? 'Procesando...'
                    : confirmAction === 'cancel'
                    ? 'Sí, cancelar'
                    : 'Sí, eliminar'}
                </button>
              </div>
            </div>
          )}

          {/* Share / Copy / Print row */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[44px] px-2 rounded-xl border border-[#E2E5E1] hover:bg-[#F6F7F5] text-xs font-medium text-[#14171A] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-4 h-4 text-[#0F5C45]" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="min-h-[44px] px-2 rounded-xl border border-[#E2E5E1] hover:bg-[#F6F7F5] text-xs font-medium text-[#14171A] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" />
              Compartir
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[44px] px-2 rounded-xl border border-[#E2E5E1] hover:bg-[#F6F7F5] text-xs font-medium text-[#14171A] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Imprimir
            </button>
          </div>

          {mode === 'detail' && (
            <div className="flex flex-wrap gap-2 pt-1">
              {onDuplicateOrder && (
                <button
                  type="button"
                  onClick={() => {
                    onDuplicateOrder(order);
                    onClose();
                  }}
                  className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] hover:bg-[#F6F7F5] text-xs font-medium text-[#14171A] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Duplicar
                </button>
              )}
              {order.status === 'pagada' && onCancelOrder && (
                <button
                  type="button"
                  onClick={() => setConfirmAction('cancel')}
                  className="flex-1 min-h-[44px] px-3 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-medium text-amber-900 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Ban className="w-4 h-4" />
                  Cancelar
                </button>
              )}
              {onDeleteOrder && (
                <button
                  type="button"
                  onClick={() => setConfirmAction('delete')}
                  className="min-h-[44px] px-3 rounded-xl border border-red-200 hover:bg-red-50 text-xs font-medium text-red-700 flex items-center justify-center gap-1.5 cursor-pointer"
                  aria-label="Eliminar orden"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="p-4 border-t border-[#E2E5E1] bg-white pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-xl bg-[#0F5C45] hover:bg-[#0B4635] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {mode === 'checkout' ? 'Nueva orden' : 'Cerrar'}
          </button>
        </div>
      </div>
    </div>
  );
}
