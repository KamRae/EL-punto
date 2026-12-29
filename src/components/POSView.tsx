import { useMemo, useState } from 'react';
import { Minus, Plus, Search, ShoppingBag, X } from 'lucide-react';
import { CartItem, DiscountType, MenuItem, PaymentMethod, RestaurantSettings } from '../types';
import { formatMoney } from '../utils/format';
import { OrderPanel } from './OrderPanel';

interface POSViewProps {
  menu: MenuItem[];
  categories: string[];
  settings: RestaurantSettings;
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
  submitting: boolean;
  mobileSheetOpen: boolean;
  onSetMobileSheetOpen: (open: boolean) => void;
  onAddMenuItem: (item: MenuItem) => void;
  onDecrementMenuItem: (itemId: string) => void;
  onAddCustomItem: (name: string, price: number, quantity: number) => void;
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
}

export function POSView(props: POSViewProps) {
  const {
    menu,
    categories,
    settings,
    cart,
    mobileSheetOpen,
    onSetMobileSheetOpen,
    onAddMenuItem,
    onDecrementMenuItem,
    onAddCustomItem,
  } = props;

  const [activeCategory, setActiveCategory] = useState<string>('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customQty, setCustomQty] = useState('1');

  const sym = settings.currencySymbol;

  const availableItems = useMemo(() => menu.filter((m) => m.available), [menu]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableItems.filter((item) => {
      const catMatch = activeCategory === 'Todos' || item.category === activeCategory;
      const textMatch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.description ?? '').toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [availableItems, activeCategory, searchQuery]);

  const qtyByItemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cart) {
      if (!c.isCustom) {
        map.set(c.itemId, (map.get(c.itemId) ?? 0) + c.quantity);
      }
    }
    return map;
  }, [cart]);

  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cartSubtotal = cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);

  const handleSaveCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    const price = Number(customPrice);
    const qty = Math.max(1, Math.round(Number(customQty) || 1));
    if (!trimmed || !Number.isFinite(price) || price < 0) return;
    onAddCustomItem(trimmed, price, qty);
    setCustomName('');
    setCustomPrice('');
    setCustomQty('1');
    setCustomModalOpen(false);
  };

  return (
    <div className="lg:grid lg:grid-cols-[1fr_390px] xl:grid-cols-[1fr_420px] lg:gap-6 items-start">
      {/* Left column: Search + Category Filter + Fast-tap product grid */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#737C87] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar platillo o bebida..."
              className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-[#E2E5E1] bg-white text-sm text-[#14171A] placeholder:text-[#8A939E] focus:outline-none focus:border-[#0F5C45]"
            />
          </div>
          <button
            type="button"
            onClick={() => setCustomModalOpen(true)}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E2E5E1] bg-white hover:bg-[#EFEFED] text-xs sm:text-sm font-medium text-[#14171A] whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#0F5C45]" />
            <span>Libre</span>
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {['Todos', ...categories].map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#14171A] text-white'
                    : 'bg-white border border-[#E2E5E1] text-[#525B65] hover:text-[#14171A]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Fast-tap Product Grid */}
        {filteredItems.length === 0 ? (
          <div className="bg-white border border-[#E2E5E1] rounded-2xl p-8 text-center">
            <p className="text-sm font-medium text-[#14171A]">
              No hay productos para mostrar
            </p>
            <p className="text-xs text-[#525B65] mt-1">
              Cambia la categoría o usa el botón Libre para cobrar un artículo especial.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-3 gap-2.5 sm:gap-3">
            {filteredItems.map((item) => {
              const qty = qtyByItemId.get(item.id) ?? 0;
              const selected = qty > 0;
              return (
                <div
                  key={item.id}
                  className={`relative flex flex-col justify-between min-h-[112px] rounded-2xl border p-3.5 transition-colors select-none ${
                    selected
                      ? 'bg-[#E9F3EF] border-[#0F5C45]/50'
                      : 'bg-white border-[#E2E5E1] hover:border-[#C5CCC5]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onAddMenuItem(item)}
                    className="text-left flex-1 flex flex-col justify-between gap-2 cursor-pointer active:scale-[0.98] transition-transform"
                  >
                    <div>
                      <p className="text-[11px] font-medium text-[#525B65] truncate">
                        {item.category}
                      </p>
                      <h3 className="text-sm font-semibold text-[#14171A] leading-snug mt-0.5 line-clamp-2">
                        {item.name}
                      </h3>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono-num text-sm sm:text-base font-semibold text-[#14171A]">
                        {formatMoney(item.price, sym)}
                      </span>
                      {!selected && (
                        <span
                          className="h-7 w-7 rounded-lg bg-[#F2F3F0] flex items-center justify-center text-[#14171A]"
                          aria-hidden="true"
                        >
                          <Plus className="w-4 h-4" />
                        </span>
                      )}
                    </div>
                  </button>

                  {selected && (
                    <div className="mt-2 pt-2 border-t border-[#0F5C45]/15 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => onDecrementMenuItem(item.id)}
                        aria-label={`Restar ${item.name}`}
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-white border border-[#0F5C45]/25 flex items-center justify-center text-[#0F5C45] cursor-pointer active:scale-95"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="font-mono-num text-sm font-semibold text-[#0F5C45]">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => onAddMenuItem(item)}
                        aria-label={`Sumar ${item.name}`}
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-[#0F5C45] flex items-center justify-center text-white cursor-pointer active:scale-95"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Inline Mobile CTA inside natural scroll flow (keeps fixed chrome strictly <= 15%) */}
        {cartCount > 0 && (
          <div className="lg:hidden pt-2">
            <button
              type="button"
              onClick={() => onSetMobileSheetOpen(true)}
              className="w-full min-h-[52px] px-4 rounded-xl bg-[#0F5C45] text-white text-sm font-semibold flex items-center justify-between shadow-sm active:scale-[0.99] transition-transform cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4" />
                Ver orden ({cartCount})
              </span>
              <span className="font-mono-num text-base">
                {formatMoney(cartSubtotal, sym)}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Right column (desktop persistent checkout panel) */}
      <div className="hidden lg:block sticky top-[84px] h-[calc(100vh-108px)]">
        <OrderPanel
          nextFolio={props.nextFolio}
          cart={cart}
          reference={props.reference}
          discountType={props.discountType}
          discountValue={props.discountValue}
          tipMode={props.tipMode}
          tipPercent={props.tipPercent}
          customTipAmount={props.customTipAmount}
          paymentMethod={props.paymentMethod}
          cashReceivedInput={props.cashReceivedInput}
          notes={props.notes}
          settings={settings}
          submitting={props.submitting}
          onChangeReference={props.onChangeReference}
          onUpdateQty={props.onUpdateQty}
          onUpdateItemNote={props.onUpdateItemNote}
          onRemoveItem={props.onRemoveItem}
          onClearCart={props.onClearCart}
          onChangeDiscount={props.onChangeDiscount}
          onChangeTipPreset={props.onChangeTipPreset}
          onChangeCustomTip={props.onChangeCustomTip}
          onChangePaymentMethod={props.onChangePaymentMethod}
          onChangeCashReceived={props.onChangeCashReceived}
          onChangeNotes={props.onChangeNotes}
          onSubmitOrder={props.onSubmitOrder}
        />
      </div>

      {/* Mobile Bottom Sheet for Order Checkout */}
      {mobileSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/45 backdrop-blur-[2px] animate-fade-in"
          onClick={() => onSetMobileSheetOpen(false)}
        >
          <div
            className="w-full h-[90vh] bg-white rounded-t-3xl flex flex-col overflow-hidden animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[#D1D5DB] mx-auto mt-2.5 shrink-0" />
            <div className="flex-1 min-h-0">
              <OrderPanel
                nextFolio={props.nextFolio}
                cart={cart}
                reference={props.reference}
                discountType={props.discountType}
                discountValue={props.discountValue}
                tipMode={props.tipMode}
                tipPercent={props.tipPercent}
                customTipAmount={props.customTipAmount}
                paymentMethod={props.paymentMethod}
                cashReceivedInput={props.cashReceivedInput}
                notes={props.notes}
                settings={settings}
                submitting={props.submitting}
                onChangeReference={props.onChangeReference}
                onUpdateQty={props.onUpdateQty}
                onUpdateItemNote={props.onUpdateItemNote}
                onRemoveItem={props.onRemoveItem}
                onClearCart={props.onClearCart}
                onChangeDiscount={props.onChangeDiscount}
                onChangeTipPreset={props.onChangeTipPreset}
                onChangeCustomTip={props.onChangeCustomTip}
                onChangePaymentMethod={props.onChangePaymentMethod}
                onChangeCashReceived={props.onChangeCashReceived}
                onChangeNotes={props.onChangeNotes}
                onSubmitOrder={props.onSubmitOrder}
                onCloseSheet={() => onSetMobileSheetOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Custom / Free-form Item Modal */}
      {customModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] animate-fade-in"
          onClick={() => setCustomModalOpen(false)}
        >
          <form
            onSubmit={handleSaveCustom}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl p-5 space-y-4 animate-sheet-up border border-[#E2E5E1] pb-safe"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#14171A]">
                Agregar cargo libre
              </h3>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                aria-label="Cerrar"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#525B65] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525B65] mb-1">
                Concepto
              </label>
              <input
                type="text"
                required
                autoFocus
                maxLength={80}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Ej. Extra aguacate, Envío, Plato especial"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] text-sm focus:outline-none focus:border-[#0F5C45]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#525B65] mb-1">
                  Precio ({sym})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  required
                  min="0"
                  step="0.01"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] font-mono-num text-sm focus:outline-none focus:border-[#0F5C45]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525B65] mb-1">
                  Cantidad
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  required
                  min="1"
                  max="999"
                  value={customQty}
                  onChange={(e) => setCustomQty(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] font-mono-num text-sm focus:outline-none focus:border-[#0F5C45]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-[#0F5C45] hover:bg-[#0B4635] text-white text-sm font-semibold cursor-pointer"
            >
              Agregar a la cuenta
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
