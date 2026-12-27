import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  CategoryMeta,
  CurrencyCode,
  ExtractedTransactionDraft,
  getTodayIso,
  PAYMENT_TYPES,
  TransactionRecord,
  TransactionType,
} from '../types';

interface Props {
  open: boolean;
  currency: CurrencyCode;
  accounts: string[];
  allCategories: CategoryMeta[];
  editingTx: TransactionRecord | null;
  prefillDraft: ExtractedTransactionDraft | null;
  onClose: () => void;
  onOpenCategories: () => void;
  onSave: (data: {
    id?: string;
    type: TransactionType;
    amount: number;
    category: string;
    account: string;
    paymentType: string;
    merchant: string;
    note: string;
    date: string;
  }) => Promise<void>;
  onDelete?: (txId: string) => Promise<void>;
}

export const TransactionModal: React.FC<Props> = ({
  open,
  currency,
  accounts,
  allCategories,
  editingTx,
  prefillDraft,
  onClose,
  onOpenCategories,
  onSave,
  onDelete,
}) => {
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Mercado');
  const [account, setAccount] = useState(accounts[0] || 'BBVA');
  const [paymentType, setPaymentType] = useState('Tarjeta débito');
  const [merchant, setMerchant] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setError(null);
    if (editingTx) {
      setType(editingTx.type);
      setAmount(String(editingTx.amount));
      setCategory(editingTx.category);
      setAccount(editingTx.account);
      setPaymentType(editingTx.paymentType || 'Tarjeta débito');
      setMerchant(editingTx.merchant);
      setNote(editingTx.note);
      setDate(editingTx.date);
    } else if (prefillDraft) {
      setType(prefillDraft.type);
      setAmount(String(prefillDraft.amount));
      setCategory(prefillDraft.category);
      setAccount(prefillDraft.account || accounts[0] || 'BBVA');
      setPaymentType(prefillDraft.paymentType || 'Tarjeta débito');
      setMerchant(prefillDraft.merchant);
      setNote(prefillDraft.note);
      setDate(prefillDraft.date || getTodayIso());
    } else {
      setType('expense');
      setAmount('');
      setCategory('Mercado');
      setAccount(accounts[0] || 'BBVA');
      setPaymentType('Tarjeta débito');
      setMerchant('');
      setNote('');
      setDate(getTodayIso());
    }
  }, [open, editingTx, prefillDraft, accounts]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(num) || num <= 0) {
      setError('Ingresa un monto válido mayor a cero.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        id: editingTx?.id,
        type,
        amount: num,
        category: type === 'income' && category === 'Mercado' ? 'Salario e Ingresos' : category,
        account,
        paymentType,
        merchant: merchant.trim() || category,
        note: note.trim(),
        date,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'No se pudo guardar el movimiento.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTx || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(editingTx.id);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'No se pudo eliminar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-black/[0.06] p-6 max-h-[92vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display text-lg font-bold text-[#1D1D1F]">
            {editingTx ? 'Editar movimiento' : 'Registrar movimiento'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-xl bg-[#F5F5F7] flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Apple-style Segmented Control */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F5F5F7] mb-5">
          {(
            [
              { id: 'expense', label: 'Gasto' },
              { id: 'income', label: 'Ingreso' },
              { id: 'transfer', label: 'Transferencia' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setType(item.id);
                if (item.id === 'income') setCategory('Salario e Ingresos');
                else if (item.id === 'transfer') setCategory('Transferencias');
                else if (category === 'Salario e Ingresos' || category === 'Transferencias') {
                  setCategory('Mercado');
                }
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-all min-h-[36px] ${
                type === item.id
                  ? 'bg-white text-[#1D1D1F] shadow-xs'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">
              Monto ({currency})
            </label>
            <input
              type="number"
              step="any"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Ej: 45000"
              className="w-full h-12 px-4 rounded-xl bg-[#F5F5F7] border border-transparent focus:bg-white focus:border-[#0071E3] text-xl font-mono-num font-semibold text-[#1D1D1F] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-[#6E6E73]">
                  Categoría / subcategoría
                </label>
                <button
                  type="button"
                  onClick={onOpenCategories}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0071E3] hover:underline"
                >
                  <Plus className="w-3 h-3" />
                  Nueva
                </button>
              </div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
              >
                {allCategories
                  .filter((c) => c.kind === type || c.name === category)
                  .map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">Cuenta</label>
              <select
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
              >
                {accounts.map((acc) => (
                  <option key={acc} value={acc}>
                    {acc}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">
                Comercio o persona
              </label>
              <input
                type="text"
                maxLength={120}
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="Ej: Más por Menos, Laika, Colsanitas"
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">Fecha</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm text-[#1D1D1F] font-mono-num focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">
                Medio de pago
              </label>
              <select
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
              >
                {PAYMENT_TYPES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">
                Nota (opcional)
              </label>
              <input
                type="text"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Detalle breve"
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-3 flex items-center justify-between gap-3 border-t border-black/[0.06]">
            {editingTx && onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={saving}
                    className="px-3.5 py-2.5 rounded-xl bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#B91C1C]"
                  >
                    Confirmar eliminar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-2.5 rounded-xl text-xs text-[#6E6E73] hover:text-[#1D1D1F]"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  Eliminar
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] hover:bg-[#EBEBF0] min-h-[42px]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] disabled:opacity-50 min-h-[42px]"
              >
                {saving ? 'Guardando...' : editingTx ? 'Guardar cambios' : 'Registrar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
