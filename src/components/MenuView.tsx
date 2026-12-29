import { useState } from 'react';
import {
  Download,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { MenuItem, Order, RestaurantSettings } from '../types';
import { formatMoney } from '../utils/format';

interface MenuViewProps {
  menu: MenuItem[];
  categories: string[];
  settings: RestaurantSettings;
  orders: Order[];
  userEmail: string;
  onAddMenuItem: (item: Omit<MenuItem, 'id'>) => Promise<void>;
  onUpdateMenuItem: (item: MenuItem) => Promise<void>;
  onDeleteMenuItem: (itemId: string) => Promise<void>;
  onSaveSettings: (settings: RestaurantSettings, categories: string[]) => Promise<void>;
  onRestoreDefaultMenu: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function MenuView({
  menu,
  categories,
  settings,
  orders,
  userEmail,
  onAddMenuItem,
  onUpdateMenuItem,
  onDeleteMenuItem,
  onSaveSettings,
  onRestoreDefaultMenu,
  onSignOut,
}: MenuViewProps) {
  const [subTab, setSubTab] = useState<'productos' | 'ajustes'>('productos');
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState(categories[0] ?? 'Platos fuertes');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [available, setAvailable] = useState(true);
  const [savingItem, setSavingItem] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [newCategory, setNewCategory] = useState('');

  // Settings form state
  const [draftSettings, setDraftSettings] = useState<RestaurantSettings>(settings);
  const [draftRefsText, setDraftRefsText] = useState(
    settings.quickReferences.join(', ')
  );
  const [draftTipsText, setDraftTipsText] = useState(
    settings.tipPresets.join(', ')
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const sym = settings.currencySymbol;

  const openNewItem = () => {
    setEditingItem(null);
    setName('');
    setCategory(categories[0] ?? 'Platos fuertes');
    setPrice('');
    setDescription('');
    setAvailable(true);
    setFormOpen(true);
  };

  const openEditItem = (item: MenuItem) => {
    setEditingItem(item);
    setName(item.name);
    setCategory(item.category);
    setPrice(String(item.price));
    setDescription(item.description ?? '');
    setAvailable(item.available);
    setFormOpen(true);
  };

  const handleSubmitItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(price);
    if (!name.trim() || !Number.isFinite(numericPrice) || numericPrice < 0) return;

    setSavingItem(true);
    try {
      if (editingItem) {
        await onUpdateMenuItem({
          ...editingItem,
          name: name.trim(),
          category: category.trim() || 'General',
          price: numericPrice,
          description: description.trim(),
          available,
        });
      } else {
        await onAddMenuItem({
          name: name.trim(),
          category: category.trim() || 'General',
          price: numericPrice,
          description: description.trim(),
          available,
        });
      }
      setFormOpen(false);
    } finally {
      setSavingItem(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    if (categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setNewCategory('');
      return;
    }
    const next = [...categories, trimmed].slice(0, 20);
    await onSaveSettings(settings, next);
    setNewCategory('');
  };

  const handleRemoveCategory = async (cat: string) => {
    if (categories.length <= 1) return;
    const next = categories.filter((c) => c !== cat);
    await onSaveSettings(settings, next);
  };

  const handleSaveSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const parsedRefs = draftRefsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);
      const parsedTips = draftTipsText
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n >= 0 && n <= 100)
        .slice(0, 6);

      const next: RestaurantSettings = {
        ...draftSettings,
        businessName: draftSettings.businessName.trim() || 'El Punto',
        currencySymbol: draftSettings.currencySymbol.trim() || '$',
        taxRate: Math.min(50, Math.max(0, Number(draftSettings.taxRate) || 0)),
        defaultStartingCash: Math.max(
          0,
          Number(draftSettings.defaultStartingCash) || 0
        ),
        quickReferences:
          parsedRefs.length > 0 ? parsedRefs : settings.quickReferences,
        tipPresets: parsedTips.length > 0 ? parsedTips : [0, 10, 15, 20],
      };

      await onSaveSettings(next, categories);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDownloadBackup = () => {
    const payload = {
      app: 'El Punto POS',
      exportedAt: new Date().toISOString(),
      settings,
      categories,
      menu,
      orders,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ElPunto_Respaldo_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#14171A]">
            Menú y ajustes
          </h1>
          <p className="text-sm text-[#525B65] mt-1">
            {menu.length} productos · {categories.length} categorías
          </p>
        </div>

        <div className="flex bg-[#ECEEEB] p-1 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('productos')}
            className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-medium cursor-pointer ${
              subTab === 'productos'
                ? 'bg-white text-[#14171A] shadow-xs'
                : 'text-[#525B65]'
            }`}
          >
            Productos
          </button>
          <button
            type="button"
            onClick={() => {
              setDraftSettings(settings);
              setDraftRefsText(settings.quickReferences.join(', '));
              setDraftTipsText(settings.tipPresets.join(', '));
              setSubTab('ajustes');
            }}
            className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-medium cursor-pointer ${
              subTab === 'ajustes'
                ? 'bg-white text-[#14171A] shadow-xs'
                : 'text-[#525B65]'
            }`}
          >
            Ajustes
          </button>
        </div>
      </div>

      {subTab === 'productos' ? (
        <div className="space-y-5">
          {/* Categories manager */}
          <div className="bg-white border border-[#E2E5E1] rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#14171A]">
              Categorías
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <div
                  key={cat}
                  className="inline-flex items-center gap-1.5 bg-[#F2F3F0] rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#14171A]"
                >
                  <span>{cat}</span>
                  {categories.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCategory(cat)}
                      aria-label={`Quitar categoría ${cat}`}
                      className="text-[#737C87] hover:text-red-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <form onSubmit={handleAddCategory} className="flex gap-2 pt-1">
              <input
                type="text"
                maxLength={40}
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Nueva categoría (ej. Desayunos)"
                className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl border border-[#E2E5E1] text-sm focus:outline-none focus:border-[#0F5C45]"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-[#ECEEEB] hover:bg-[#DFE3DD] text-sm font-medium text-[#14171A] cursor-pointer whitespace-nowrap"
              >
                Añadir
              </button>
            </form>
          </div>

          {/* Product list header */}
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#14171A]">
              Catálogo de productos
            </h2>
            <button
              type="button"
              onClick={openNewItem}
              className="min-h-[44px] px-4 rounded-xl bg-[#0F5C45] hover:bg-[#0B4635] text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Nuevo producto
            </button>
          </div>

          <div className="bg-white border border-[#E2E5E1] rounded-2xl divide-y divide-[#ECEEEB] overflow-hidden">
            {menu.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#525B65]">
                No tienes productos aún. Toca “Nuevo producto” para agregar el primero.
              </div>
            ) : (
              menu.map((item) => (
                <div
                  key={item.id}
                  className="px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p
                        className={`text-sm font-semibold truncate ${
                          item.available
                            ? 'text-[#14171A]'
                            : 'text-[#737C87] line-through'
                        }`}
                      >
                        {item.name}
                      </p>
                      {!item.available && (
                        <span className="text-xs text-amber-800 shrink-0">
                          Agotado
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#525B65] mt-0.5 truncate">
                      {item.category}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono-num font-medium text-[#14171A]">
                        {formatMoney(item.price, sym)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMenuItem({ ...item, available: !item.available })
                      }
                      className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-[#525B65] hover:bg-[#F2F3F0] cursor-pointer"
                    >
                      {item.available ? 'Ocultar' : 'Activar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditItem(item)}
                      aria-label={`Editar ${item.name}`}
                      className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#525B65] hover:bg-[#F2F3F0] cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {confirmDeleteId === item.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteMenuItem(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[40px] px-2.5 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                      >
                        Borrar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Eliminar ${item.name}`}
                        className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#737C87] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <form
            onSubmit={handleSaveSettingsSubmit}
            className="bg-white border border-[#E2E5E1] rounded-2xl p-5 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-[#14171A]">
              Datos del restaurante
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#525B65] mb-1">
                  Nombre del negocio
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={draftSettings.businessName}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, businessName: e.target.value })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] text-sm focus:outline-none focus:border-[#0F5C45]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525B65] mb-1">
                  Teléfono (sale en PDF y ticket)
                </label>
                <input
                  type="tel"
                  maxLength={40}
                  value={draftSettings.phone}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, phone: e.target.value })
                  }
                  placeholder="Ej. 55 1234 5678"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] text-sm focus:outline-none focus:border-[#0F5C45]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525B65] mb-1">
                Dirección (opcional)
              </label>
              <input
                type="text"
                maxLength={180}
                value={draftSettings.address}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, address: e.target.value })
                }
                placeholder="Calle, colonia, ciudad"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] text-sm focus:outline-none focus:border-[#0F5C45]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#ECEEEB]">
              <div>
                <label className="block text-xs font-medium text-[#525B65] mb-1">
                  Símbolo de moneda
                </label>
                <input
                  type="text"
                  maxLength={8}
                  value={draftSettings.currencySymbol}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, currencySymbol: e.target.value })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] text-sm font-mono-num focus:outline-none focus:border-[#0F5C45]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525B65] mb-1">
                  Fondo inicial predeterminado
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={draftSettings.defaultStartingCash}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      defaultStartingCash: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] text-sm font-mono-num focus:outline-none focus:border-[#0F5C45]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525B65] mb-1">
                  IVA / Impuesto (%)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="taxEnabled"
                    checked={draftSettings.taxEnabled}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, taxEnabled: e.target.checked })
                    }
                    className="h-5 w-5 accent-[#0F5C45] cursor-pointer"
                  />
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="50"
                    step="0.5"
                    disabled={!draftSettings.taxEnabled}
                    value={draftSettings.taxRate}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        taxRate: Number(e.target.value) || 0,
                      })
                    }
                    className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] text-sm font-mono-num disabled:opacity-50 focus:outline-none focus:border-[#0F5C45]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#525B65] mb-1">
                  Mesas / referencias rápidas (separadas por coma)
                </label>
                <input
                  type="text"
                  value={draftRefsText}
                  onChange={(e) => setDraftRefsText(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] text-sm focus:outline-none focus:border-[#0F5C45]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525B65] mb-1">
                  Propinas rápidas % (separadas por coma)
                </label>
                <input
                  type="text"
                  value={draftTipsText}
                  onChange={(e) => setDraftTipsText(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] text-sm font-mono-num focus:outline-none focus:border-[#0F5C45]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-[#0F5C45] font-medium">
                {savedNotice ? 'Cambios guardados en la nube' : ''}
              </span>
              <button
                type="submit"
                disabled={savingSettings}
                className="min-h-[46px] px-6 rounded-xl bg-[#0F5C45] hover:bg-[#0B4635] text-white text-sm font-semibold cursor-pointer"
              >
                {savingSettings ? 'Guardando...' : 'Guardar ajustes'}
              </button>
            </div>
          </form>

          {/* Data & Account */}
          <div className="bg-white border border-[#E2E5E1] rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#14171A]">
                Cuenta y respaldo
              </h2>
              <p className="text-xs text-[#525B65] mt-1">
                Sesión activa: {userEmail}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="min-h-[44px] px-4 rounded-xl border border-[#E2E5E1] hover:bg-[#F6F7F5] text-sm font-medium text-[#14171A] flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Respaldo JSON
              </button>

              {confirmRestore ? (
                <button
                  type="button"
                  onClick={async () => {
                    await onRestoreDefaultMenu();
                    setConfirmRestore(false);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#14171A] text-white text-sm font-semibold cursor-pointer"
                >
                  Confirmar restauración
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmRestore(true)}
                  className="min-h-[44px] px-4 rounded-xl border border-[#E2E5E1] hover:bg-[#F6F7F5] text-sm font-medium text-[#14171A] flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Cargar menú de ejemplo
                </button>
              )}

              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[44px] px-4 rounded-xl border border-red-200 hover:bg-red-50 text-sm font-medium text-red-700 flex items-center gap-2 cursor-pointer sm:ml-auto"
              >
                <LogOut className="w-4 h-4" />
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Product Add/Edit Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] animate-fade-in"
          onClick={() => setFormOpen(false)}
        >
          <form
            onSubmit={handleSubmitItem}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-5 space-y-4 animate-sheet-up border border-[#E2E5E1] pb-safe"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#14171A]">
                {editingItem ? 'Editar producto' : 'Nuevo producto'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Cerrar"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#525B65] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525B65] mb-1">
                Nombre del producto
              </label>
              <input
                type="text"
                required
                autoFocus
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Tacos de birria"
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
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] font-mono-num text-sm focus:outline-none focus:border-[#0F5C45]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525B65] mb-1">
                  Categoría
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] bg-white text-sm focus:outline-none focus:border-[#0F5C45]"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525B65] mb-1">
                Descripción breve (opcional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Orden de 3 con consomé"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E5E1] text-sm focus:outline-none focus:border-[#0F5C45]"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#14171A] cursor-pointer">
              <input
                type="checkbox"
                checked={available}
                onChange={(e) => setAvailable(e.target.checked)}
                className="h-5 w-5 accent-[#0F5C45]"
              />
              Disponible para venta
            </label>

            <button
              type="submit"
              disabled={savingItem}
              className="w-full min-h-[48px] rounded-xl bg-[#0F5C45] hover:bg-[#0B4635] text-white text-sm font-semibold cursor-pointer"
            >
              {savingItem
                ? 'Guardando...'
                : editingItem
                ? 'Guardar cambios'
                : 'Agregar al menú'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
