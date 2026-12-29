import { useMemo, useState } from 'react';
import { Calendar, ChevronRight, Search } from 'lucide-react';
import { Order, PaymentMethod, RestaurantSettings } from '../types';
import {
  formatFolio,
  formatMoney,
  formatShortDate,
  formatTime,
  getLocalDateKey,
  paymentMethodLabel,
} from '../utils/format';

interface OrdersViewProps {
  orders: Order[];
  settings: RestaurantSettings;
  selectedDate: string;
  onChangeDate: (dateKey: string) => void;
  onSelectOrder: (order: Order) => void;
  onGoToPOS: () => void;
}

type OrderFilter = 'todas' | PaymentMethod | 'cancelada';

export function OrdersView({
  orders,
  settings,
  selectedDate,
  onChangeDate,
  onSelectOrder,
  onGoToPOS,
}: OrdersViewProps) {
  const [filter, setFilter] = useState<OrderFilter>('todas');
  const [search, setSearch] = useState('');

  const sym = settings.currencySymbol;
  const todayKey = getLocalDateKey();

  const recentDates = useMemo(() => {
    const set = new Set<string>([todayKey]);
    for (const o of orders) {
      if (o.dateKey) set.add(o.dateKey);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a)).slice(0, 7);
  }, [orders, todayKey]);

  const dayOrders = useMemo(
    () =>
      orders
        .filter((o) => o.dateKey === selectedDate)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [orders, selectedDate]
  );

  const paidDayOrders = useMemo(
    () => dayOrders.filter((o) => o.status === 'pagada'),
    [dayOrders]
  );

  const dayTotal = paidDayOrders.reduce((acc, o) => acc + o.total, 0);
  const avgTicket = paidDayOrders.length > 0 ? dayTotal / paidDayOrders.length : 0;

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dayOrders.filter((o) => {
      const matchesFilter =
        filter === 'todas'
          ? true
          : filter === 'cancelada'
          ? o.status === 'cancelada'
          : o.status === 'pagada' && o.paymentMethod === filter;
      const matchesQuery =
        !q ||
        formatFolio(o.folio).toLowerCase().includes(q) ||
        (o.reference || '').toLowerCase().includes(q) ||
        o.items.some((i) => i.name.toLowerCase().includes(q));
      return matchesFilter && matchesQuery;
    });
  }, [dayOrders, filter, search]);

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Header + Date picker */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#14171A]">
            Órdenes del día
          </h1>
          <p className="text-xs sm:text-sm text-[#525B65] mt-1 tabular-nums">
            {paidDayOrders.length}{' '}
            {paidDayOrders.length === 1 ? 'orden cobrada' : 'órdenes cobradas'}
            <span className="mx-1.5" aria-hidden="true">·</span>
            Ticket prom. {formatMoney(avgTicket, sym)}
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-semibold text-[#14171A]">
              Total {formatMoney(dayTotal, sym)}
            </span>
          </p>
        </div>

        <label className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] bg-white text-sm text-[#14171A] cursor-pointer self-start sm:self-auto">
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
      </div>

      {/* Quick date scroller */}
      {recentDates.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {recentDates.map((d) => {
            const active = selectedDate === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => onChangeDate(d)}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#14171A] text-white'
                    : 'bg-white border border-[#E2E5E1] text-[#525B65] hover:text-[#14171A]'
                }`}
              >
                {d === todayKey ? 'Hoy' : formatShortDate(d)}
              </button>
            );
          })}
        </div>
      )}

      {/* Search + Filters */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#737C87] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por folio, mesa, cliente o producto..."
            className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-[#E2E5E1] bg-white text-sm placeholder:text-[#8A939E] focus:outline-none focus:border-[#0F5C45]"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'todas', label: 'Todas' },
              { id: 'efectivo', label: 'Efectivo' },
              { id: 'tarjeta', label: 'Tarjeta' },
              { id: 'transferencia', label: 'Transferencia' },
              { id: 'cancelada', label: 'Canceladas' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0F5C45] text-white'
                    : 'bg-[#ECEEEB] text-[#525B65] hover:text-[#14171A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white border border-[#E2E5E1] rounded-2xl p-10 text-center">
          <p className="font-display text-lg font-semibold text-[#14171A]">
            {dayOrders.length === 0
              ? 'Aún no hay órdenes en esta fecha'
              : 'No hay resultados con ese filtro'}
          </p>
          <p className="text-sm text-[#525B65] mt-1.5">
            {dayOrders.length === 0
              ? 'Cuando cobres una orden desde el punto de venta aparecerá aquí.'
              : 'Prueba con otra búsqueda o selecciona Todas.'}
          </p>
          {dayOrders.length === 0 && (
            <button
              type="button"
              onClick={onGoToPOS}
              className="mt-5 min-h-[44px] px-5 rounded-xl bg-[#0F5C45] hover:bg-[#0B4635] text-white text-sm font-semibold cursor-pointer"
            >
              Ir a cobrar
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#E2E5E1] rounded-2xl divide-y divide-[#ECEEEB] overflow-hidden">
          {filteredOrders.map((order) => {
            const itemsPreview = order.items
              .map((i) => `${i.quantity}x ${i.name}`)
              .join(', ');
            const isCancelled = order.status === 'cancelada';

            return (
              <button
                key={order.id}
                type="button"
                onClick={() => onSelectOrder(order)}
                className="w-full min-h-[72px] px-4 py-3.5 text-left hover:bg-[#FAFBF9] transition-colors flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-[#525B65] tabular-nums">
                    <span className="font-mono-num font-semibold text-[#14171A]">
                      {formatFolio(order.folio)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTime(order.createdAt)}</span>
                    {order.reference && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[140px]">{order.reference}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{paymentMethodLabel(order.paymentMethod)}</span>
                    {isCancelled && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-red-700">Cancelada</span>
                      </>
                    )}
                  </div>
                  <p
                    className={`text-sm mt-1 truncate ${
                      isCancelled ? 'text-[#737C87] line-through' : 'text-[#14171A]'
                    }`}
                  >
                    {itemsPreview}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`font-mono-num text-sm sm:text-base font-semibold ${
                      isCancelled ? 'text-[#737C87] line-through' : 'text-[#14171A]'
                    }`}
                  >
                    {formatMoney(order.total, sym)}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#8A939E]" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
