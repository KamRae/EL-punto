import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_CATEGORIES, DEFAULT_MENU, DEFAULT_SETTINGS } from '../data/defaultMenu';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CartItem, DiscountType, MenuItem, Order, PaymentMethod, RestaurantSettings } from '../types';
import { roundMoney } from './format';

export const LIMITS = {
  businessName: 80,
  address: 180,
  phone: 40,
  currencySymbol: 8,
  itemName: 80,
  categoryName: 40,
  itemDescription: 200,
  reference: 80,
  notes: 300,
  maxOrderItems: 60,
  maxCategories: 20,
  maxQuickReferences: 12,
  maxTipPresets: 6,
} as const;

function clampStr(value: string | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

function clampNum(value: number, minVal: number, maxVal: number): number {
  const n = Number.isFinite(value) ? value : 0;
  return Math.min(maxVal, Math.max(minVal, roundMoney(n)));
}

export interface LoadedUserData {
  settings: RestaurantSettings;
  categories: string[];
  menu: MenuItem[];
  orders: Order[];
  startingCashByDate: Record<string, number>;
}

export async function loadAllUserData(uid: string): Promise<LoadedUserData> {
  const settingsPath = `users/${uid}/config/settings`;
  let settings: RestaurantSettings = { ...DEFAULT_SETTINGS };
  let categories: string[] = [...DEFAULT_CATEGORIES];
  let seeded = false;

  try {
    const snap = await getDoc(doc(db, 'users', uid, 'config', 'settings'));
    if (snap.exists()) {
      const data = snap.data();
      settings = {
        businessName: String(data.businessName || DEFAULT_SETTINGS.businessName),
        address: String(data.address ?? ''),
        phone: String(data.phone ?? ''),
        currencySymbol: String(data.currencySymbol || '$'),
        taxRate: Number(data.taxRate ?? 16),
        taxEnabled: Boolean(data.taxEnabled ?? false),
        defaultStartingCash: Number(data.defaultStartingCash ?? 500),
        tipPresets:
          Array.isArray(data.tipPresets) && data.tipPresets.length > 0
            ? data.tipPresets.map(Number)
            : [...DEFAULT_SETTINGS.tipPresets],
        quickReferences:
          Array.isArray(data.quickReferences) && data.quickReferences.length > 0
            ? data.quickReferences.map(String)
            : [...DEFAULT_SETTINGS.quickReferences],
      };
      categories =
        Array.isArray(data.categories) && data.categories.length > 0
          ? data.categories.map(String)
          : [...DEFAULT_CATEGORIES];
      seeded = Boolean(data.seeded);
    } else {
      // Initialize default settings doc once for new user
      await setDoc(doc(db, 'users', uid, 'config', 'settings'), {
        ownerId: uid,
        businessName: clampStr(DEFAULT_SETTINGS.businessName, LIMITS.businessName) || 'El Punto',
        address: '',
        phone: '',
        currencySymbol: '$',
        taxRate: DEFAULT_SETTINGS.taxRate,
        taxEnabled: DEFAULT_SETTINGS.taxEnabled,
        defaultStartingCash: DEFAULT_SETTINGS.defaultStartingCash,
        tipPresets: DEFAULT_SETTINGS.tipPresets,
        quickReferences: DEFAULT_SETTINGS.quickReferences,
        categories: DEFAULT_CATEGORIES,
        seeded: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      // Seed initial compact sample menu (10 popular items in one batch)
      const batch = writeBatch(db);
      for (const item of DEFAULT_MENU.slice(0, 10)) {
        const ref = doc(db, 'users', uid, 'menuItems', item.id);
        batch.set(ref, {
          ownerId: uid,
          name: clampStr(item.name, LIMITS.itemName),
          category: clampStr(item.category, LIMITS.categoryName),
          price: clampNum(item.price, 0, 1000000),
          description: clampStr(item.description, LIMITS.itemDescription),
          available: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      seeded = true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, settingsPath);
  }

  // Load menu items
  const menuPath = `users/${uid}/menuItems`;
  const menu: MenuItem[] = [];
  try {
    const q = query(collection(db, 'users', uid, 'menuItems'), limit(200));
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      menu.push({
        id: docSnap.id,
        name: String(d.name ?? ''),
        category: String(d.category ?? 'General'),
        price: Number(d.price ?? 0),
        description: String(d.description ?? ''),
        available: Boolean(d.available ?? true),
      });
    });
    menu.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, menuPath);
  }

  // Load orders (bounded to latest 300 orders for quota efficiency)
  const ordersPath = `users/${uid}/orders`;
  const orders: Order[] = [];
  try {
    const q = query(
      collection(db, 'users', uid, 'orders'),
      orderBy('createdAtIso', 'desc'),
      limit(300)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      orders.push({
        id: docSnap.id,
        folio: Number(d.folio ?? 1),
        dateKey: String(d.dateKey ?? ''),
        createdAt: String(d.createdAtIso ?? new Date().toISOString()),
        reference: String(d.reference ?? ''),
        items: Array.isArray(d.items) ? (d.items as CartItem[]) : [],
        subtotal: Number(d.subtotal ?? 0),
        discountType: (d.discountType as DiscountType) || 'none',
        discountValue: Number(d.discountValue ?? 0),
        discountAmount: Number(d.discountAmount ?? 0),
        taxRate: Number(d.taxRate ?? 0),
        taxAmount: Number(d.taxAmount ?? 0),
        tipAmount: Number(d.tipAmount ?? 0),
        total: Number(d.total ?? 0),
        paymentMethod: (d.paymentMethod as PaymentMethod) || 'efectivo',
        amountReceived: Number(d.amountReceived ?? 0),
        changeDue: Number(d.changeDue ?? 0),
        status: d.status === 'cancelada' ? 'cancelada' : 'pagada',
        notes: String(d.notes ?? ''),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ordersPath);
  }

  // Load daily starting cash entries (latest 90 days)
  const cashPath = `users/${uid}/dailyCash`;
  const startingCashByDate: Record<string, number> = {};
  try {
    const q = query(collection(db, 'users', uid, 'dailyCash'), limit(90));
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const key = String(d.dateKey || docSnap.id);
      startingCashByDate[key] = Number(d.startingCash ?? settings.defaultStartingCash);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, cashPath);
  }

  // If seeded flag was somehow false, keep safe
  void seeded;

  return { settings, categories, menu, orders, startingCashByDate };
}

export async function saveUserSettings(
  uid: string,
  settings: RestaurantSettings,
  categories: string[]
): Promise<void> {
  const path = `users/${uid}/config/settings`;
  const safeCategories = categories
    .map((c) => clampStr(c, LIMITS.categoryName))
    .filter(Boolean)
    .slice(0, LIMITS.maxCategories);
  const safeRefs = settings.quickReferences
    .map((r) => clampStr(r, LIMITS.categoryName))
    .filter(Boolean)
    .slice(0, LIMITS.maxQuickReferences);
  const safeTips = settings.tipPresets
    .map((t) => clampNum(t, 0, 100))
    .slice(0, LIMITS.maxTipPresets);

  try {
    await updateDoc(doc(db, 'users', uid, 'config', 'settings'), {
      businessName: clampStr(settings.businessName, LIMITS.businessName) || 'El Punto',
      address: clampStr(settings.address, LIMITS.address),
      phone: clampStr(settings.phone, LIMITS.phone),
      currencySymbol: clampStr(settings.currencySymbol, LIMITS.currencySymbol) || '$',
      taxRate: clampNum(settings.taxRate, 0, 50),
      taxEnabled: Boolean(settings.taxEnabled),
      defaultStartingCash: clampNum(settings.defaultStartingCash, 0, 10000000),
      tipPresets: safeTips.length > 0 ? safeTips : [0, 10, 15, 20],
      quickReferences: safeRefs.length > 0 ? safeRefs : DEFAULT_SETTINGS.quickReferences,
      categories: safeCategories.length > 0 ? safeCategories : DEFAULT_CATEGORIES,
      seeded: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createMenuItemDoc(
  uid: string,
  item: Omit<MenuItem, 'id'>
): Promise<MenuItem> {
  const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `users/${uid}/menuItems/${id}`;
  const clean: MenuItem = {
    id,
    name: clampStr(item.name, LIMITS.itemName) || 'Producto',
    category: clampStr(item.category, LIMITS.categoryName) || 'General',
    price: clampNum(item.price, 0, 1000000),
    description: clampStr(item.description, LIMITS.itemDescription),
    available: Boolean(item.available),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'menuItems', id), {
      ownerId: uid,
      name: clean.name,
      category: clean.category,
      price: clean.price,
      description: clean.description || '',
      available: clean.available,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMenuItemDoc(uid: string, item: MenuItem): Promise<void> {
  const path = `users/${uid}/menuItems/${item.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'menuItems', item.id), {
      name: clampStr(item.name, LIMITS.itemName) || 'Producto',
      category: clampStr(item.category, LIMITS.categoryName) || 'General',
      price: clampNum(item.price, 0, 1000000),
      description: clampStr(item.description, LIMITS.itemDescription),
      available: Boolean(item.available),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMenuItemDoc(uid: string, itemId: string): Promise<void> {
  const path = `users/${uid}/menuItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'menuItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function restoreDefaultMenuDocs(uid: string): Promise<MenuItem[]> {
  const path = `users/${uid}/menuItems`;
  try {
    const batch = writeBatch(db);
    const created: MenuItem[] = [];
    for (const item of DEFAULT_MENU) {
      const ref = doc(db, 'users', uid, 'menuItems', item.id);
      batch.set(ref, {
        ownerId: uid,
        name: clampStr(item.name, LIMITS.itemName),
        category: clampStr(item.category, LIMITS.categoryName),
        price: clampNum(item.price, 0, 1000000),
        description: clampStr(item.description, LIMITS.itemDescription),
        available: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      created.push({ ...item, available: true });
    }
    await batch.commit();
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createOrderDoc(
  uid: string,
  order: Omit<Order, 'id'>
): Promise<Order> {
  const id = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `users/${uid}/orders/${id}`;

  const safeItems = order.items.slice(0, LIMITS.maxOrderItems).map((item) => ({
    itemId: clampStr(item.itemId, 60) || 'custom',
    name: clampStr(item.name, LIMITS.itemName) || 'Producto',
    category: clampStr(item.category, LIMITS.categoryName) || 'Otro',
    unitPrice: clampNum(item.unitPrice, 0, 1000000),
    quantity: Math.max(1, Math.min(999, Math.round(item.quantity))),
    note: clampStr(item.note, 120),
    isCustom: Boolean(item.isCustom),
  }));

  const safeAmountReceived =
    order.paymentMethod === 'efectivo'
      ? clampNum(order.amountReceived ?? order.total, 0, 10000000)
      : 0;
  const safeChangeDue =
    order.paymentMethod === 'efectivo'
      ? clampNum(order.changeDue ?? 0, 0, 10000000)
      : 0;

  const payload = {
    ownerId: uid,
    folio: Math.max(1, Math.round(order.folio)),
    dateKey: order.dateKey,
    createdAtIso: clampStr(order.createdAt, 40),
    reference: clampStr(order.reference, LIMITS.reference),
    items: safeItems,
    subtotal: clampNum(order.subtotal, 0, 10000000),
    discountType: order.discountType,
    discountValue: clampNum(order.discountValue, 0, 10000000),
    discountAmount: clampNum(order.discountAmount, 0, 10000000),
    taxRate: clampNum(order.taxRate, 0, 50),
    taxAmount: clampNum(order.taxAmount, 0, 10000000),
    tipAmount: clampNum(order.tipAmount, 0, 10000000),
    total: clampNum(order.total, 0, 10000000),
    paymentMethod: order.paymentMethod,
    amountReceived: safeAmountReceived,
    changeDue: safeChangeDue,
    status: 'pagada' as const,
    notes: clampStr(order.notes, LIMITS.notes),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'orders', id), payload);
    return {
      id,
      folio: payload.folio,
      dateKey: payload.dateKey,
      createdAt: payload.createdAtIso,
      reference: payload.reference,
      items: safeItems,
      subtotal: payload.subtotal,
      discountType: payload.discountType,
      discountValue: payload.discountValue,
      discountAmount: payload.discountAmount,
      taxRate: payload.taxRate,
      taxAmount: payload.taxAmount,
      tipAmount: payload.tipAmount,
      total: payload.total,
      paymentMethod: payload.paymentMethod,
      amountReceived: safeAmountReceived,
      changeDue: safeChangeDue,
      status: 'pagada',
      notes: payload.notes,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cancelOrderDoc(uid: string, orderId: string): Promise<void> {
  const path = `users/${uid}/orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'orders', orderId), {
      status: 'cancelada',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOrderDoc(uid: string, orderId: string): Promise<void> {
  const path = `users/${uid}/orders/${orderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'orders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveDailyStartingCash(
  uid: string,
  dateKey: string,
  startingCash: number
): Promise<void> {
  const path = `users/${uid}/dailyCash/${dateKey}`;
  const safeVal = clampNum(startingCash, 0, 10000000);
  try {
    const ref = doc(db, 'users', uid, 'dailyCash', dateKey);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        startingCash: safeVal,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        dateKey,
        startingCash: safeVal,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
