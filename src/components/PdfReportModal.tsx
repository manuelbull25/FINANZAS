import React, { useMemo, useState } from 'react';
import { Printer, X } from 'lucide-react';
import {
  CurrencyCode,
  formatMoney,
  formatMonthLabel,
  TransactionRecord,
  TransactionType,
} from '../types';

interface Props {
  open: boolean;
  monthKey: string;
  currency: CurrencyCode;
  transactions: TransactionRecord[];
  onClose: () => void;
}

export const PdfReportModal: React.FC<Props> = ({
  open,
  monthKey,
  currency,
  transactions,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | TransactionType>('all');

  const summary = useMemo(() => {
    let income = 0;
    let expenses = 0;
    let transfers = 0;
    const byCat = new Map<string, number>();

    for (const tx of transactions) {
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') {
        expenses += tx.amount;
        byCat.set(tx.category, (byCat.get(tx.category) || 0) + tx.amount);
      } else {
        transfers += tx.amount;
      }
    }

    const categories = Array.from(byCat.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        pct: expenses > 0 ? Math.round((amount / expenses) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    return { income, expenses, transfers, net: income - expenses, categories };
  }, [transactions]);

  const visibleRows = useMemo(
    () => (filter === 'all' ? transactions : transactions.filter((t) => t.type === filter)),
    [transactions, filter]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-0 sm:p-6 print:static print:bg-white print:p-0"
      onClick={onClose}
    >
      <div
        className="print-only-sheet w-full sm:max-w-4xl bg-white rounded-t-3xl sm:rounded-3xl border border-black/[0.08] max-h-[92vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Action Bar (hidden when printing to PDF) */}
        <div className="no-print sticky top-0 z-10 bg-white/95 backdrop-blur-md border-b border-black/[0.06] px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#1D1D1F]">
              Reporte en PDF · {formatMonthLabel(monthKey)}
            </h2>
            <p className="text-xs text-[#6E6E73]">
              Vista limpia de tus ingresos, gastos y compras lista para guardar como PDF
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] min-h-[40px]"
            >
              <Printer className="w-4 h-4" />
              Guardar / Imprimir PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar reporte PDF"
              className="w-10 h-10 rounded-xl bg-[#F5F5F7] flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Content */}
        <div className="p-6 sm:p-10 space-y-8">
          <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-black/[0.08] pb-5">
            <div>
              <p className="text-xs font-semibold text-[#8A6D46]">Miel Finanzas</p>
              <h1 className="font-display text-2xl font-bold text-[#1D1D1F] mt-1">
                Resumen financiero · {formatMonthLabel(monthKey)}
              </h1>
            </div>
            <p className="text-xs text-[#6E6E73] font-mono-num">
              {transactions.length} movimientos registrados
            </p>
          </div>

          {/* 4-Metric Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-[#F5F5F7] p-4">
              <p className="text-xs text-[#6E6E73]">Ingresos</p>
              <p className="font-mono-num text-lg font-bold text-[#16A34A] mt-1">
                {formatMoney(summary.income, currency)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F5F5F7] p-4">
              <p className="text-xs text-[#6E6E73]">Gastos y compras</p>
              <p className="font-mono-num text-lg font-bold text-[#1D1D1F] mt-1">
                {formatMoney(summary.expenses, currency)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F5F5F7] p-4">
              <p className="text-xs text-[#6E6E73]">Transferencias</p>
              <p className="font-mono-num text-lg font-bold text-[#0071E3] mt-1">
                {formatMoney(summary.transfers, currency)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F5F5F7] p-4">
              <p className="text-xs text-[#6E6E73]">Balance neto</p>
              <p
                className={`font-mono-num text-lg font-bold mt-1 ${
                  summary.net >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                }`}
              >
                {formatMoney(summary.net, currency)}
              </p>
            </div>
          </div>

          {/* Category Breakdown */}
          {summary.categories.length > 0 && (
            <div>
              <h3 className="font-display text-sm font-bold text-[#1D1D1F] mb-3">
                Gastos y compras por categoría
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5">
                {summary.categories.map((cat) => (
                  <div
                    key={cat.category}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-black/[0.06]"
                  >
                    <span className="font-medium text-[#1D1D1F]">{cat.category}</span>
                    <span className="font-mono-num text-[#1D1D1F]">
                      {formatMoney(cat.amount, currency)}{' '}
                      <span className="text-[#8E8E93]">({cat.pct}%)</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Filter tabs (hidden on print) */}
          <div className="no-print flex items-center gap-1 p-1 rounded-xl bg-[#F5F5F7] w-fit">
            {(
              [
                { id: 'all', label: `Todos (${transactions.length})` },
                {
                  id: 'expense',
                  label: `Gastos y compras (${transactions.filter((t) => t.type === 'expense').length})`,
                },
                {
                  id: 'income',
                  label: `Ingresos (${transactions.filter((t) => t.type === 'income').length})`,
                },
                {
                  id: 'transfer',
                  label: `Transferencias (${transactions.filter((t) => t.type === 'transfer').length})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  filter === opt.id ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Detailed Table */}
          <div>
            <h3 className="font-display text-sm font-bold text-[#1D1D1F] mb-3">
              Detalle de movimientos
            </h3>
            {visibleRows.length === 0 ? (
              <p className="text-xs text-[#6E6E73] py-6 text-center">
                No hay movimientos registrados en este mes para mostrar.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-black/[0.1] text-[11px] font-semibold text-[#6E6E73]">
                      <th className="py-2 pr-3">Fecha</th>
                      <th className="py-2 pr-3">Comercio / Detalle</th>
                      <th className="py-2 pr-3">Categoría</th>
                      <th className="py-2 pr-3">Cuenta</th>
                      <th className="py-2 text-right">Monto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] text-xs">
                    {visibleRows.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2.5 pr-3 font-mono-num text-[#6E6E73] whitespace-nowrap">
                          {tx.date}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="font-semibold text-[#1D1D1F]">
                            {tx.merchant || tx.category}
                          </span>
                          {tx.note && (
                            <span className="text-[#8E8E93] ml-1.5">· {tx.note}</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-[#6E6E73]">{tx.category}</td>
                        <td className="py-2.5 pr-3 text-[#6E6E73] whitespace-nowrap">
                          {tx.account}
                        </td>
                        <td
                          className={`py-2.5 text-right font-mono-num font-semibold whitespace-nowrap ${
                            tx.type === 'income' ? 'text-[#16A34A]' : 'text-[#1D1D1F]'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                          {formatMoney(tx.amount, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
