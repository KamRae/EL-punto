export type PaymentMethod = 'efectivo' | 'tarjeta' | 'transferencia';

export type OrderStatus = 'pagada' | 'cancelada';

export type DiscountType = 'none' | 'percent' | 'fixed';

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  price: number;
  description?: string;
  available: boolean;
}

export interface CartItem {
  itemId: string;
  name: string;
  category: string;
  unitPrice: number;
  quantity: number;
  note?: string;
  isCustom?: boolean;
}

export interface Order {
  id: string;
  folio: number;
  dateKey: string; // YYYY-MM-DD local date
  createdAt: string; // ISO string
  reference: string; // e.g., "Mesa 1", "Para llevar", "Juan"
  items: CartItem[];
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  tipAmount: number;
  total: number;
  paymentMethod: PaymentMethod;
  amountReceived?: number;
  changeDue?: number;
  status: OrderStatus;
  notes?: string;
}

export interface RestaurantSettings {
  businessName: string;
  address: string;
  phone: string;
  currencySymbol: string;
  taxRate: number; // percentage, e.g. 0 or 16
  taxEnabled: boolean;
  defaultStartingCash: number;
  tipPresets: number[]; // percentages e.g. [0, 10, 15, 20]
  quickReferences: string[];
}

export type ActiveTab = 'pos' | 'orders' | 'report' | 'menu';

export interface DaySummary {
  dateKey: string;
  paidCount: number;
  cancelledCount: number;
  grossSubtotal: number;
  totalDiscounts: number;
  totalTax: number;
  totalTips: number;
  totalSales: number; // includes tax & tips after discount
  averageTicket: number;
  byPayment: Record<PaymentMethod, { count: number; total: number }>;
  byProduct: Array<{
    name: string;
    category: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
  byHour: Array<{ hour: number; label: string; total: number; count: number }>;
}
