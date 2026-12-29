import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  FileSpreadsheet,
  LayoutGrid,
  ReceiptText,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react';
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from './data/defaultMenu';
import { auth, testConnection } from './firebase';
import {
  ActiveTab,
  CartItem,
  DiscountType,
  MenuItem,
  Order,
  PaymentMethod,
  RestaurantSettings,
} from './types';
import { formatMoney, getLocalDateKey, roundMoney } from './utils/format';
import {
  cancelOrderDoc,
  createMenuItemDoc,
  createOrderDoc,
  deleteMenuItemDoc,
  deleteOrderDoc,
  loadAllUserData,
  restoreDefaultMenuDocs,
  saveDailyStartingCash,
  saveUserSettings,
  updateMenuItemDoc,
} from './utils/firestoreService';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MenuView } from './components/MenuView';
import { OrdersView } from './components/OrdersView';
import { POSView } from './components/POSView';
import { ReceiptModal } from './components/ReceiptModal';
import { ReportView } from './components/ReportView';

function ElPuntoApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('pos');
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateKey());

  // Persistent domain state synced with Firestore
  const [settings, setSettings] = useState<RestaurantSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [startingCashByDate, setStartingCashByDate] = useState<Record<string, number>>({});

  // Active POS cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [reference, setReference] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('none');
  const [discountValue, setDiscountValue] = useState(0);
  const [tipMode, setTipMode] = useState<'preset' | 'custom'>('preset');
  const [tipPercent, setTipPercent] = useState(0);
  const [customTipAmount, setCustomTipAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [cashReceivedInput, setCashReceivedInput] = useState('');
  const [notes, setNotes] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Modals
  const [checkoutReceipt, setCheckoutReceipt] = useState<Order | null>(null);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);

  // Test Firestore connectivity once on boot
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth readiness gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load user's Firestore data once authenticated
  useEffect(() => {
    if (!authReady || !user) {
      setMenu([]);
      setOrders([]);
      setStartingCashByDate({});
      setDataError(null);
      return;
    }

    let cancelled = false;
    setLoadingData(true);
    setDataError(null);

    loadAllUserData(user.uid)
      .then((data) => {
        if (cancelled) return;
        setSettings(data.settings);
        setCategories(data.categories);
        setMenu(data.menu);
        setOrders(data.orders);
        setStartingCashByDate(data.startingCashByDate);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(err);
        setDataError('No se pudieron cargar tus datos. Revisa tu conexión e intenta de nuevo.');
      })
      .finally(() => {
        if (!cancelled) setLoadingData(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const todayKey = getLocalDateKey();
  const nextFolio = useMemo(() => {
    const todayOrders = orders.filter((o) => o.dateKey === todayKey);
    const maxFolio = todayOrders.reduce((max, o) => Math.max(max, o.folio), 0);
    return maxFolio + 1;
  }, [orders, todayKey]);

  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cartSubtotal = roundMoney(
    cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0)
  );

  // Cart actions
  const handleAddMenuItem = (item: MenuItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => !c.isCustom && c.itemId === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          itemId: item.id,
          name: item.name,
          category: item.category,
          unitPrice: item.price,
          quantity: 1,
          note: '',
          isCustom: false,
        },
      ];
    });
  };

  const handleDecrementMenuItem = (itemId: string) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => !c.isCustom && c.itemId === itemId);
      if (idx < 0) return prev;
      const next = [...prev];
      if (next[idx].quantity <= 1) {
        next.splice(idx, 1);
      } else {
        next[idx] = { ...next[idx], quantity: next[idx].quantity - 1 };
      }
      return next;
    });
  };

  const handleAddCustomItem = (name: string, price: number, quantity: number) => {
    setCart((prev) => [
      ...prev,
      {
        itemId: `custom_${Date.now()}`,
        name,
        category: 'Cargo libre',
        unitPrice: roundMoney(price),
        quantity,
        note: '',
        isCustom: true,
      },
    ]);
  };

  const handleUpdateQty = (index: number, delta: number) => {
    setCart((prev) => {
      const next = [...prev];
      const item = next[index];
      if (!item) return prev;
      const updatedQty = item.quantity + delta;
      if (updatedQty <= 0) {
        next.splice(index, 1);
      } else {
        next[index] = { ...item, quantity: updatedQty };
      }
      return next;
    });
  };

  const handleUpdateItemNote = (index: number, note: string) => {
    setCart((prev) => {
      const next = [...prev];
      if (!next[index]) return prev;
      next[index] = { ...next[index], note };
      return next;
    });
  };

  const handleRemoveItem = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const resetCart = () => {
    setCart([]);
    setReference('');
    setDiscountType('none');
    setDiscountValue(0);
    setTipMode('preset');
    setTipPercent(0);
    setCustomTipAmount(0);
    setPaymentMethod('efectivo');
    setCashReceivedInput('');
    setNotes('');
  };

  const handleSubmitOrder = async (totals: {
    subtotal: number;
    discountAmount: number;
    taxRate: number;
    taxAmount: number;
    tipAmount: number;
    total: number;
    amountReceived: number;
    changeDue: number;
  }) => {
    if (!user || cart.length === 0) return;
    setSubmittingOrder(true);
    try {
      const nowIso = new Date().toISOString();
      const dateKey = getLocalDateKey();
      const created = await createOrderDoc(user.uid, {
        folio: nextFolio,
        dateKey,
        createdAt: nowIso,
        reference: reference.trim(),
        items: cart,
        subtotal: totals.subtotal,
        discountType,
        discountValue: discountType === 'none' ? 0 : discountValue,
        discountAmount: totals.discountAmount,
        taxRate: totals.taxRate,
        taxAmount: totals.taxAmount,
        tipAmount: totals.tipAmount,
        total: totals.total,
        paymentMethod,
        amountReceived: totals.amountReceived,
        changeDue: totals.changeDue,
        status: 'pagada',
        notes: notes.trim(),
      });
      setOrders((prev) => [created, ...prev]);
      setSelectedDate(dateKey);
      resetCart();
      setMobileSheetOpen(false);
      setCheckoutReceipt(created);
    } finally {
      setSubmittingOrder(false);
    }
  };

  // Order management actions
  const handleCancelOrder = async (orderId: string) => {
    if (!user) return;
    await cancelOrderDoc(user.uid, orderId);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: 'cancelada' } : o))
    );
    setDetailOrder((prev) =>
      prev && prev.id === orderId ? { ...prev, status: 'cancelada' } : prev
    );
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!user) return;
    await deleteOrderDoc(user.uid, orderId);
    setOrders((prev) => prev.filter((o) => o.id !== orderId));
    setDetailOrder(null);
  };

  const handleDuplicateOrder = (order: Order) => {
    setCart(order.items.map((item) => ({ ...item })));
    setReference(order.reference);
    setNotes(order.notes ?? '');
    setActiveTab('pos');
  };

  // Menu & settings actions
  const handleCreateMenuItem = async (item: Omit<MenuItem, 'id'>) => {
    if (!user) return;
    const created = await createMenuItemDoc(user.uid, item);
    setMenu((prev) =>
      [...prev, created].sort(
        (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)
      )
    );
  };

  const handleUpdateMenuItem = async (item: MenuItem) => {
    if (!user) return;
    await updateMenuItemDoc(user.uid, item);
    setMenu((prev) =>
      prev
        .map((m) => (m.id === item.id ? item : m))
        .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
    );
  };

  const handleDeleteMenuItem = async (itemId: string) => {
    if (!user) return;
    await deleteMenuItemDoc(user.uid, itemId);
    setMenu((prev) => prev.filter((m) => m.id !== itemId));
  };

  const handleSaveSettings = async (
    nextSettings: RestaurantSettings,
    nextCategories: string[]
  ) => {
    if (!user) return;
    await saveUserSettings(user.uid, nextSettings, nextCategories);
    setSettings(nextSettings);
    setCategories(nextCategories);
  };

  const handleRestoreDefaultMenu = async () => {
    if (!user) return;
    const restored = await restoreDefaultMenuDocs(user.uid);
    setMenu((prev) => {
      const byId = new Map<string, MenuItem>();
      for (const item of prev) byId.set(item.id, item);
      for (const item of restored) byId.set(item.id, item);
      return Array.from(byId.values()).sort(
        (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)
      );
    });
  };

  const handleSaveStartingCash = async (dateKey: string, amount: number) => {
    if (!user) return;
    await saveDailyStartingCash(user.uid, dateKey, amount);
    setStartingCashByDate((prev) => ({ ...prev, [dateKey]: amount }));
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F5] flex items-center justify-center p-6">
        <p className="text-sm text-[#525B65]">Cargando El Punto...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  const navItems: Array<{ id: ActiveTab; label: string; desktopLabel: string; Icon: typeof LayoutGrid }> = [
    { id: 'pos', label: 'Cobrar', desktopLabel: 'Punto de venta', Icon: LayoutGrid },
    { id: 'orders', label: 'Órdenes', desktopLabel: 'Órdenes', Icon: ReceiptText },
    { id: 'report', label: 'Corte', desktopLabel: 'Corte y descarga', Icon: FileSpreadsheet },
    { id: 'menu', label: 'Menú', desktopLabel: 'Menú y ajustes', Icon: UtensilsCrossed },
  ];

  return (
    <div className="min-h-screen bg-[#F6F7F5] text-[#14171A] flex flex-col">
      {/* Top Bar Contract: clean single-row header (52px mobile / 64px desktop) */}
      <header className="sticky top-0 z-30 h-[52px] lg:h-[64px] bg-white/95 backdrop-blur-md border-b border-[#E2E5E1] px-4 lg:px-6 flex items-center justify-between gap-8 pt-safe">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('pos')}
          className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#0F5C45]"
            aria-hidden="true"
          >
            <span className="h-2 w-2 rounded-full bg-white" />
          </span>
          <span className="font-display text-lg font-semibold tracking-tight text-[#14171A]">
            {settings.businessName}
          </span>
        </button>

        {/* Zone 2: Desktop Single-Line Navigation */}
        <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#525B65]">
          {navItems.map(({ id, desktopLabel }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                  active
                    ? 'text-[#0F5C45] border-[#0F5C45] font-semibold'
                    : 'border-transparent hover:text-[#14171A]'
                }`}
              >
                {desktopLabel}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Contextual Action */}
        <div className="flex items-center shrink-0">
          {activeTab === 'pos' ? (
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="lg:hidden min-h-[38px] px-3 rounded-xl bg-[#0F5C45] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span className="font-mono-num">
                {cartCount > 0
                  ? `${cartCount} · ${formatMoney(cartSubtotal, settings.currencySymbol)}`
                  : 'Orden'}
              </span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setActiveTab('report')}
            className="hidden lg:inline-flex min-h-[40px] px-4 rounded-xl bg-[#0F5C45] hover:bg-[#0B4635] text-white text-xs font-semibold items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Exportar corte
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 lg:px-6 pt-4 pb-24 lg:py-6">
        {dataError ? (
          <div className="bg-white border border-red-200 rounded-2xl p-6 text-center max-w-md mx-auto mt-10">
            <p className="text-sm font-medium text-red-800">{dataError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 min-h-[44px] px-5 rounded-xl bg-[#0F5C45] text-white text-sm font-semibold cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        ) : loadingData ? (
          <div className="py-16 text-center text-sm text-[#525B65]">
            Sincronizando menú y órdenes de {settings.businessName}...
          </div>
        ) : (
          <>
            {activeTab === 'pos' && (
              <POSView
                menu={menu}
                categories={categories}
                settings={settings}
                nextFolio={nextFolio}
                cart={cart}
                reference={reference}
                discountType={discountType}
                discountValue={discountValue}
                tipMode={tipMode}
                tipPercent={tipPercent}
                customTipAmount={customTipAmount}
                paymentMethod={paymentMethod}
                cashReceivedInput={cashReceivedInput}
                notes={notes}
                submitting={submittingOrder}
                mobileSheetOpen={mobileSheetOpen}
                onSetMobileSheetOpen={setMobileSheetOpen}
                onAddMenuItem={handleAddMenuItem}
                onDecrementMenuItem={handleDecrementMenuItem}
                onAddCustomItem={handleAddCustomItem}
                onChangeReference={setReference}
                onUpdateQty={handleUpdateQty}
                onUpdateItemNote={handleUpdateItemNote}
                onRemoveItem={handleRemoveItem}
                onClearCart={resetCart}
                onChangeDiscount={(type, val) => {
                  setDiscountType(type);
                  setDiscountValue(val);
                }}
                onChangeTipPreset={(pct) => {
                  setTipMode('preset');
                  setTipPercent(pct);
                }}
                onChangeCustomTip={(amt) => {
                  setTipMode('custom');
                  setCustomTipAmount(amt);
                }}
                onChangePaymentMethod={setPaymentMethod}
                onChangeCashReceived={setCashReceivedInput}
                onChangeNotes={setNotes}
                onSubmitOrder={handleSubmitOrder}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersView
                orders={orders}
                settings={settings}
                selectedDate={selectedDate}
                onChangeDate={setSelectedDate}
                onSelectOrder={setDetailOrder}
                onGoToPOS={() => setActiveTab('pos')}
              />
            )}

            {activeTab === 'report' && (
              <ReportView
                orders={orders}
                settings={settings}
                selectedDate={selectedDate}
                startingCashByDate={startingCashByDate}
                onChangeDate={setSelectedDate}
                onSaveStartingCash={handleSaveStartingCash}
              />
            )}

            {activeTab === 'menu' && (
              <MenuView
                menu={menu}
                categories={categories}
                settings={settings}
                orders={orders}
                userEmail={user.email ?? ''}
                onAddMenuItem={handleCreateMenuItem}
                onUpdateMenuItem={handleUpdateMenuItem}
                onDeleteMenuItem={handleDeleteMenuItem}
                onSaveSettings={handleSaveSettings}
                onRestoreDefaultMenu={handleRestoreDefaultMenu}
                onSignOut={handleSignOut}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (60px height — total fixed chrome 112px < 15%) */}
      <nav
        aria-label="Navegación principal"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2E5E1] grid grid-cols-4 h-[60px] pb-safe"
      >
        {navItems.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active ? 'text-[#0F5C45]' : 'text-[#66707A]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
              <span className="text-[11px] font-medium leading-none">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Checkout Confirmation Receipt */}
      {checkoutReceipt && (
        <ReceiptModal
          order={checkoutReceipt}
          settings={settings}
          mode="checkout"
          onClose={() => setCheckoutReceipt(null)}
        />
      )}

      {/* Order Detail Receipt */}
      {detailOrder && (
        <ReceiptModal
          order={detailOrder}
          settings={settings}
          mode="detail"
          onClose={() => setDetailOrder(null)}
          onCancelOrder={handleCancelOrder}
          onDeleteOrder={handleDeleteOrder}
          onDuplicateOrder={handleDuplicateOrder}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ElPuntoApp />
    </ErrorBoundary>
  );
}
