import React, { useEffect, useState } from 'react';
import { LogOut, Plus, X } from 'lucide-react';
import { CurrencyCode, UserProfile } from '../types';

interface Props {
  open: boolean;
  profile: UserProfile | null;
  userEmail: string;
  onClose: () => void;
  onSave: (patch: {
    catName: string;
    currency: CurrencyCode;
    monthlyIncomeGoal: number;
    savingsGoalPercent: number;
    accounts: string[];
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const SettingsModal: React.FC<Props> = ({
  open,
  profile,
  userEmail,
  onClose,
  onSave,
  onSignOut,
}) => {
  const [catName, setCatName] = useState('Miel');
  const [currency, setCurrency] = useState<CurrencyCode>('COP');
  const [incomeGoal, setIncomeGoal] = useState('0');
  const [savingsPct, setSavingsPct] = useState('20');
  const [accounts, setAccounts] = useState<string[]>([]);
  const [newAcc, setNewAcc] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !profile) return;
    setCatName(profile.catName || 'Miel');
    setCurrency(profile.currency || 'COP');
    setIncomeGoal(String(profile.monthlyIncomeGoal || 0));
    setSavingsPct(String(profile.savingsGoalPercent || 20));
    setAccounts(profile.accounts || []);
  }, [open, profile]);

  if (!open) return null;

  const addAccount = () => {
    const clean = newAcc.trim();
    if (!clean || accounts.includes(clean) || accounts.length >= 15) return;
    setAccounts([...accounts, clean]);
    setNewAcc('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        catName: catName.trim() || 'Miel',
        currency,
        monthlyIncomeGoal: Math.max(0, Number(incomeGoal) || 0),
        savingsGoalPercent: Math.max(0, Math.min(100, Number(savingsPct) || 20)),
        accounts: accounts.length > 0 ? accounts : ['BBVA', 'Efectivo'],
      });
      onClose();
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
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-black/[0.06] p-6 max-h-[90vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1D1D1F]">Ajustes</h2>
            <p className="text-xs text-[#6E6E73]">{userEmail}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ajustes"
            className="w-9 h-9 rounded-xl bg-[#F5F5F7] flex items-center justify-center text-[#6E6E73]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">
                Nombre de tu gatica
              </label>
              <input
                type="text"
                maxLength={40}
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">
                Moneda principal
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
              >
                <option value="COP">COP · Peso colombiano</option>
                <option value="USD">USD · Dólar</option>
                <option value="MXN">MXN · Peso mexicano</option>
                <option value="EUR">EUR · Euro</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">
                Ingreso mensual esperado ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={incomeGoal}
                onChange={(e) => setIncomeGoal(e.target.value)}
                placeholder="Ej: 6200000"
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm font-mono-num text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">
                Meta de ahorro (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={savingsPct}
                onChange={(e) => setSavingsPct(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm font-mono-num text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">
              Tus cuentas ({accounts.length}/15)
            </label>
            <div className="flex gap-2 mb-2.5">
              <input
                type="text"
                maxLength={60}
                value={newAcc}
                onChange={(e) => setNewAcc(e.target.value)}
                placeholder="Agregar cuenta (Ej: Nequi, Bancolombia)"
                className="flex-1 h-10 px-3.5 rounded-xl bg-[#F5F5F7] text-xs text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
              />
              <button
                type="button"
                onClick={addAccount}
                className="px-3.5 h-10 rounded-xl bg-[#1D1D1F] text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar
              </button>
            </div>
            <div className="divide-y divide-black/[0.06] border border-black/[0.06] rounded-xl max-h-40 overflow-y-auto">
              {accounts.map((acc) => (
                <div key={acc} className="px-3.5 py-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#1D1D1F]">{acc}</span>
                  {accounts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setAccounts(accounts.filter((a) => a !== acc))}
                      className="text-[#8E8E93] hover:text-[#DC2626]"
                    >
                      Quitar
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-black/[0.06] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
            >
              <LogOut className="w-4 h-4" />
              Cerrar sesión
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] disabled:opacity-50"
              >
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
