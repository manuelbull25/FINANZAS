import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  FileCheck2,
  FileText,
  FolderTree,
  Plus,
  Printer,
  Search,
} from 'lucide-react';
import {
  CategoryMeta,
  CurrencyCode,
  formatMoney,
  formatMonthLabel,
  ReconciliationReportRecord,
  TransactionRecord,
  TransactionSource,
  TransactionType,
} from '../types';

interface Props {
  transactions: TransactionRecord[];
  allTransactions: TransactionRecord[];
  reconciliations: ReconciliationReportRecord[];
  allCategories: CategoryMeta[];
  monthKey: string;
  currency: CurrencyCode;
  accounts: string[];
  onAddNew: () => void;
  onEdit: (tx: TransactionRecord) => void;
  onOpenReconcile: () => void;
  onOpenPdfReport: () => void;
  onOpenCategories: () => void;
  onSelectMonth: (monthKey: string) => void;
}

const SOURCE_LABELS: Record<TransactionSource, string> = {
  manual: 'Manual',
  chat: 'Chat',
  gmail: 'Gmail',
  csv: 'CSV Wallet',
  reconcile: 'Extracto PDF',
  whatsapp: 'WhatsApp',
};

export const MovementsView: React.FC<Props> = ({
  transactions,
  allTransactions,
  reconciliations,
  allCategories,
  monthKey,
  currency,
  accounts,
  onAddNew,
  onEdit,
  onOpenReconcile,
  onOpenPdfReport,
  onOpenCategories,
  onSelectMonth,
}) => {
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType | 'reconciled'>('all');
  const [categoryFilter, setCategoryFilter] = useState('Todas');
  const [accountFilter, setAccountFilter] = useState('Todas');

  const activeBase = scope === 'month' ? transactions : allTransactions;

  const visibleReconciliations = useMemo(() => {
    if (scope === 'all') return reconciliations;
    return reconciliations.filter((r) => r.monthKey === monthKey);
  }, [reconciliations, scope, monthKey]);

  const latestOtherMonth = useMemo(() => {
    if (transactions.length > 0 || allTransactions.length === 0) return null;
    const months = Array.from(new Set(allTransactions.map((t) => t.monthKey).filter(Boolean))).sort(
      (a, b) => b.localeCompare(a)
    );
    return months.find((m) => m !== monthKey) || null;
  }, [transactions.length, allTransactions, monthKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeBase.filter((tx) => {
      if (typeFilter === 'reconciled') {
        if (!tx.reconciled && tx.source !== 'reconcile') return false;
      } else if (typeFilter !== 'all' && tx.type !== typeFilter) {
        return false;
      }
      if (categoryFilter !== 'Todas' && tx.category !== categoryFilter) return false;
      if (accountFilter !== 'Todas' && tx.account !== accountFilter) return false;
      if (!q) return true;
      return (
        tx.merchant.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.note.toLowerCase().includes(q) ||
        tx.account.toLowerCase().includes(q)
      );
    });
  }, [activeBase, search, typeFilter, categoryFilter, accountFilter]);

  const totals = useMemo(() => {
    let inc = 0;
    let exp = 0;
    let reconciledCount = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') inc += tx.amount;
      else if (tx.type === 'expense') exp += tx.amount;
      if (tx.reconciled || tx.source === 'reconcile') reconciledCount++;
    }
    return { inc, exp, reconciledCount };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white rounded-3xl border border-black/[0.06] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8E8E93] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar comercio, categoría, nota o cuenta..."
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#F5F5F7] text-sm text-[#1D1D1F] placeholder:text-[#8E8E93] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenReconcile}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 h-11 rounded-xl bg-[#F5F5F7] text-[#1D1D1F] text-xs font-semibold hover:bg-[#EBEBF0] transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-[#C89B63]" />
              Extracto PDF
            </button>
            <button
              type="button"
              onClick={onOpenPdfReport}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 h-11 rounded-xl bg-[#F5F5F7] text-[#1D1D1F] text-xs font-semibold hover:bg-[#EBEBF0] transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4 text-[#0071E3]" />
              Reporte PDF
            </button>
            <button
              type="button"
              onClick={onAddNew}
              className="inline-flex items-center justify-center gap-1.5 px-4 h-11 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Nuevo movimiento
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Period Scope Toggle */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F5F5F7]">
            <button
              type="button"
              onClick={() => setScope('month')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                scope === 'month' ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
              }`}
            >
              Este mes ({transactions.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                scope === 'all' ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
              }`}
            >
              Todos los meses ({allTransactions.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F5F5F7]">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'expense', label: 'Gastos' },
                { id: 'income', label: 'Ingresos' },
                { id: 'transfer', label: 'Transferencias' },
                { id: 'reconciled', label: 'Conciliados' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  typeFilter === opt.id ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filtrar por categoría"
            className="h-9 px-3 rounded-xl bg-[#F5F5F7] text-xs font-medium text-[#1D1D1F] focus:outline-none"
          >
            <option value="Todas">Todas las categorías</option>
            {allCategories.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            aria-label="Filtrar por cuenta"
            className="h-9 px-3 rounded-xl bg-[#F5F5F7] text-xs font-medium text-[#1D1D1F] focus:outline-none"
          >
            <option value="Todas">Todas las cuentas</option>
            {accounts.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenCategories}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] hover:bg-[#EBEBF0] transition-colors whitespace-nowrap"
          >
            <FolderTree className="w-3.5 h-3.5 text-[#C89B63]" />
            Categorías
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-black/[0.06] text-xs text-[#6E6E73]">
          <span>{filtered.length} movimientos</span>
          <span aria-hidden="true">·</span>
          <span>
            Ingresos:{' '}
            <strong className="font-mono-num text-[#16A34A]">
              {formatMoney(totals.inc, currency)}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Gastos:{' '}
            <strong className="font-mono-num text-[#1D1D1F]">
              {formatMoney(totals.exp, currency)}
            </strong>
          </span>
          {totals.reconciledCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-[#16A34A] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {totals.reconciledCount} conciliados
              </span>
            </>
          )}
        </div>
      </div>

      {/* Helpful banner when current month is empty but other months have saved movements */}
      {scope === 'month' && latestOtherMonth && (
        <div className="bg-white rounded-2xl border border-black/[0.06] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Calendar className="w-4 h-4 text-[#0071E3] shrink-0" />
            <p className="text-xs text-[#1D1D1F]">
              No hay movimientos en <strong>{formatMonthLabel(monthKey)}</strong>, pero tienes{' '}
              <strong>{allTransactions.length}</strong> movimientos guardados en otros meses (el más
              reciente es <strong>{formatMonthLabel(latestOtherMonth)}</strong>).
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectMonth(latestOtherMonth)}
              className="px-3.5 py-2 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] transition-colors whitespace-nowrap"
            >
              Ir a {formatMonthLabel(latestOtherMonth)}
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className="px-3.5 py-2 rounded-xl bg-[#F5F5F7] text-[#1D1D1F] text-xs font-semibold hover:bg-[#EBEBF0] transition-colors whitespace-nowrap"
            >
              Ver todos los meses
            </button>
          </div>
        </div>
      )}

      {/* Reconciled Statements Strip inside Movements */}
      {visibleReconciliations.length > 0 && (
        <section className="bg-white rounded-3xl border border-black/[0.06] p-5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#16A34A]" />
              <h3 className="font-display text-sm font-bold text-[#1D1D1F]">
                Conciliaciones registradas ({visibleReconciliations.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={onOpenReconcile}
              className="text-xs font-semibold text-[#0071E3] hover:underline"
            >
              Subir otro extracto
            </button>
          </div>
          <div className="divide-y divide-black/[0.06]">
            {visibleReconciliations.slice(0, 5).map((rep) => (
              <div
                key={rep.id}
                className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1D1D1F] truncate">
                    {rep.account} · {formatMonthLabel(rep.monthKey)} · {rep.fileName}
                  </p>
                  <p className="text-[11px] text-[#6E6E73] mt-0.5">
                    {rep.statementCount} movimientos en extracto · {rep.matchedCount} confirmados ·{' '}
                    {rep.missingCount} faltantes detectados
                  </p>
                </div>
                <span className="font-mono-num text-xs font-semibold text-[#16A34A] shrink-0">
                  Conciliado · {formatMoney(rep.totalStatementAmount, currency)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Transactions List */}
      <div className="bg-white rounded-3xl border border-black/[0.06] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <p className="font-display text-base font-bold text-[#1D1D1F]">
              No hay movimientos que coincidan
            </p>
            <p className="text-xs text-[#6E6E73] mt-1">
              Prueba cambiando a "Todos los meses", limpiando los filtros o subiendo tu extracto en
              PDF.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-black/[0.06]">
            {filtered.map((tx) => (
              <button
                key={tx.id}
                type="button"
                onClick={() => onEdit(tx)}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#FAFAFC] transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      tx.type === 'income'
                        ? 'bg-[#ECFDF5] text-[#16A34A]'
                        : tx.type === 'transfer'
                        ? 'bg-[#EFF6FF] text-[#0071E3]'
                        : 'bg-[#F5F5F7] text-[#1D1D1F]'
                    }`}
                  >
                    {tx.type === 'income' ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : tx.type === 'transfer' ? (
                      <ArrowLeftRight className="w-4 h-4" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-[#1D1D1F] truncate">
                        {tx.merchant || tx.category}
                      </p>
                      {(tx.reconciled || tx.source === 'reconcile') && (
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-[#16A34A] shrink-0"
                          aria-label="Conciliado"
                        />
                      )}
                    </div>
                    <p className="text-xs text-[#6E6E73] truncate mt-0.5">
                      {tx.category} · {tx.account} · {tx.date}
                      {tx.note ? ` · ${tx.note}` : ''}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p
                    className={`font-mono-num text-sm font-semibold ${
                      tx.type === 'income'
                        ? 'text-[#16A34A]'
                        : tx.type === 'transfer'
                        ? 'text-[#0071E3]'
                        : 'text-[#1D1D1F]'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                    {formatMoney(tx.amount, currency)}
                  </p>
                  <p className="text-[11px] text-[#8E8E93] mt-0.5">
                    {SOURCE_LABELS[tx.source] || tx.source}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
