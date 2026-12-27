import React, { useMemo, useState } from 'react';
import { FolderTree, Plus, Trash2, X } from 'lucide-react';
import {
  CATEGORY_COLOR_SWATCHES,
  CategoryMeta,
  CustomCategoryRecord,
  formatCategoryLabel,
  TransactionType,
} from '../types';

interface Props {
  open: boolean;
  allCategories: CategoryMeta[];
  customCategories: CustomCategoryRecord[];
  onAddCategory: (input: Omit<CustomCategoryRecord, 'id' | 'userId'>) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onClose: () => void;
}

const KIND_LABELS: Record<TransactionType, string> = {
  expense: 'Gasto',
  income: 'Ingreso',
  transfer: 'Transferencia',
};

export const CategoriesModal: React.FC<Props> = ({
  open,
  allCategories,
  customCategories,
  onAddCategory,
  onDeleteCategory,
  onClose,
}) => {
  const [kind, setKind] = useState<TransactionType>('expense');
  const [name, setName] = useState('');
  const [parentCategory, setParentCategory] = useState('');
  const [color, setColor] = useState(CATEGORY_COLOR_SWATCHES[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parentOptions = useMemo(
    () =>
      allCategories
        .filter((c) => c.kind === kind && !c.parentCategory)
        .map((c) => c.name),
    [allCategories, kind]
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError('Escribe un nombre para la categoría o subcategoría.');
      return;
    }

    const previewLabel = formatCategoryLabel(clean, parentCategory);
    if (allCategories.some((c) => c.name.toLowerCase() === previewLabel.toLowerCase())) {
      setError('Ya existe una categoría o subcategoría con ese nombre.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onAddCategory({
        name: clean,
        parentCategory,
        kind,
        color,
      });
      setName('');
      setParentCategory('');
    } catch (err: any) {
      setError(err?.message || 'No se pudo guardar la categoría.');
    } finally {
      setSaving(false);
    }
  };

  const expenseCustoms = customCategories.filter((c) => c.kind === 'expense');
  const incomeCustoms = customCategories.filter((c) => c.kind === 'income');
  const transferCustoms = customCategories.filter((c) => c.kind === 'transfer');

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-3xl border border-black/[0.06] p-6 max-h-[90vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1D1D1F]">
              Categorías y subcategorías
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              Crea tus propias categorías de gastos o ingresos, o anida subcategorías dentro de las
              existentes
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar categorías"
            className="w-9 h-9 rounded-xl bg-[#F5F5F7] flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4 rounded-2xl bg-[#F5F5F7] mb-6">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white border border-black/[0.06]">
            {(
              [
                { id: 'expense', label: 'Gasto' },
                { id: 'income', label: 'Ingreso' },
                { id: 'transfer', label: 'Transferencia' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setKind(opt.id);
                  setParentCategory('');
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                  kind === opt.id ? 'bg-[#1D1D1F] text-white' : 'text-[#6E6E73]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                Nombre nuevo
              </label>
              <input
                type="text"
                maxLength={40}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  kind === 'income'
                    ? 'Ej: Freelance, Bonos, Arriendo'
                    : 'Ej: Domicilios, Café, Veterinaria'
                }
                className="w-full h-10 px-3.5 rounded-xl bg-white border border-black/[0.06] text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                Categoría padre (opcional para subcategoría)
              </label>
              <select
                value={parentCategory}
                onChange={(e) => setParentCategory(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-white border border-black/[0.06] text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
              >
                <option value="">Ninguna (categoría principal)</option>
                {parentOptions.map((p) => (
                  <option key={p} value={p}>
                    Dentro de: {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1.5">Color</label>
            <div className="flex flex-wrap items-center gap-2">
              {CATEGORY_COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  aria-label={`Color ${swatch}`}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    color === swatch ? 'ring-2 ring-offset-2 ring-[#1D1D1F] scale-110' : ''
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>

          {name.trim() && (
            <p className="text-[11px] text-[#6E6E73]">
              Se guardará como:{' '}
              <strong className="text-[#1D1D1F]">
                {formatCategoryLabel(name, parentCategory)}
              </strong>{' '}
              ({KIND_LABELS[kind]})
            </p>
          )}

          {error && (
            <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full h-10 rounded-xl bg-[#0071E3] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#0077ED] disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Guardando...' : parentCategory ? 'Crear subcategoría' : 'Crear categoría'}
          </button>
        </form>

        {/* Custom Categories List */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#1D1D1F]">
              Tus categorías personalizadas ({customCategories.length})
            </h3>
          </div>

          {customCategories.length === 0 ? (
            <div className="py-8 text-center border border-black/[0.06] rounded-2xl">
              <FolderTree className="w-6 h-6 text-[#8E8E93] mx-auto mb-2" />
              <p className="text-xs text-[#6E6E73]">
                Aún no has creado categorías propias. Agrega las que necesites arriba y aparecerán
                en todo tu panel.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {[
                { label: 'Gastos', list: expenseCustoms },
                { label: 'Ingresos', list: incomeCustoms },
                { label: 'Transferencias', list: transferCustoms },
              ]
                .filter((g) => g.list.length > 0)
                .map((group) => (
                  <div key={group.label}>
                    <p className="text-[11px] font-semibold text-[#6E6E73] mb-1.5">{group.label}</p>
                    <div className="divide-y divide-black/[0.06] border border-black/[0.06] rounded-2xl overflow-hidden">
                      {group.list.map((cat) => (
                        <div
                          key={cat.id}
                          className="px-4 py-2.5 flex items-center justify-between gap-3 bg-white"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: cat.color }}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#1D1D1F] truncate">
                                {formatCategoryLabel(cat.name, cat.parentCategory)}
                              </p>
                              <p className="text-[11px] text-[#8E8E93]">
                                {cat.parentCategory ? `Subcategoría de ${cat.parentCategory}` : 'Categoría principal'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteCategory(cat.id)}
                            aria-label={`Eliminar ${cat.name}`}
                            className="p-2 rounded-lg text-[#8E8E93] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
