import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Building2,
  CreditCard,
  FileText,
  FolderTree,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  computeAccountSummaries,
  computeDebtPayoffPlan,
  ComputedAccountSummary,
} from '../lib/financeMath';
import {
  ACCOUNT_KIND_LABELS,
  AccountKind,
  CATEGORY_COLOR_SWATCHES,
  CurrencyCode,
  ExtractedTransactionDraft,
  FinancialAccountRecord,
  formatMoney,
  getTodayIso,
  TransactionRecord,
} from '../types';

interface Props {
  catName: string;
  currency: CurrencyCode;
  monthKey: string;
  products: FinancialAccountRecord[];
  allTransactions: TransactionRecord[];
  onSaveProduct: (
    input: Omit<FinancialAccountRecord, 'id' | 'userId' | 'isVirtual'>,
    existingId?: string
  ) => Promise<void>;
  onDeleteProduct: (product: FinancialAccountRecord) => Promise<void>;
  onUploadStatementForAccount: (accountName: string) => void;
  onQuickPayCard: (draft: ExtractedTransactionDraft) => void;
  onOpenCategories: () => void;
}

type KindFilter = 'all' | 'credit_card' | 'bank' | 'cash' | 'investment';

function ProductIcon({ kind, className }: { kind: AccountKind; className?: string }) {
  switch (kind) {
    case 'cash':
      return <Banknote className={className} />;
    case 'credit_card':
      return <CreditCard className={className} />;
    case 'savings':
      return <PiggyBank className={className} />;
    case 'investment':
      return <TrendingUp className={className} />;
    default:
      return <Landmark className={className} />;
  }
}

export const AccountsView: React.FC<Props> = ({
  catName,
  currency,
  monthKey,
  products,
  allTransactions,
  onSaveProduct,
  onDeleteProduct,
  onUploadStatementForAccount,
  onQuickPayCard,
  onOpenCategories,
}) => {
  const [filter, setFilter] = useState<KindFilter>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<FinancialAccountRecord | null>(null);

  // Debt payoff simulator state
  const [strategy, setStrategy] = useState<'avalanche' | 'snowball'>('avalanche');
  const [customDebtBudget, setCustomDebtBudget] = useState<string>('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiPlan, setAiPlan] = useState<{
    headline: string;
    recommendedStrategy: string;
    steps: string[];
  } | null>(null);

  // Editor form state
  const [name, setName] = useState('');
  const [kind, setKind] = useState<AccountKind>('checking');
  const [institution, setInstitution] = useState('');
  const [color, setColor] = useState('#0071E3');
  const [initialBalance, setInitialBalance] = useState('0');
  const [creditLimit, setCreditLimit] = useState('0');
  const [statementDay, setStatementDay] = useState('0');
  const [dueDay, setDueDay] = useState('0');
  const [interestRateEA, setInterestRateEA] = useState('28');
  const [minimumPayment, setMinimumPayment] = useState('0');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const summary = useMemo(
    () => computeAccountSummaries(products, allTransactions, monthKey),
    [products, allTransactions, monthKey]
  );

  const visibleItems = useMemo(() => {
    return summary.items.filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'credit_card') return item.product.kind === 'credit_card';
      if (filter === 'cash') return item.product.kind === 'cash';
      if (filter === 'investment') return item.product.kind === 'investment';
      return item.product.kind === 'checking' || item.product.kind === 'savings';
    });
  }, [summary.items, filter]);

  const creditCards = useMemo(
    () => summary.items.filter((i) => i.product.kind === 'credit_card'),
    [summary.items]
  );

  const defaultSuggestedBudget = useMemo(() => {
    const mins = creditCards.reduce((acc, c) => {
      if (c.currentBalance <= 0) return acc;
      const fallbackMin = Math.max(50000, Math.round(c.currentBalance * 0.05));
      return acc + (c.product.minimumPayment > 0 ? c.product.minimumPayment : Math.min(c.currentBalance, fallbackMin));
    }, 0);
    return mins > 0 ? Math.round(mins * 1.4) : 0;
  }, [creditCards]);

  const parsedBudget = Number(customDebtBudget.replace(/[^\d.]/g, ''));
  const payoffPlan = useMemo(
    () =>
      computeDebtPayoffPlan(
        creditCards,
        parsedBudget > 0 ? parsedBudget : defaultSuggestedBudget,
        strategy
      ),
    [creditCards, parsedBudget, defaultSuggestedBudget, strategy]
  );

  const openNewProduct = (defaultKind: AccountKind = 'checking') => {
    setEditingProduct(null);
    setName('');
    setKind(defaultKind);
    setInstitution(defaultKind === 'cash' ? 'Efectivo' : '');
    setColor(defaultKind === 'credit_card' ? '#004481' : defaultKind === 'cash' ? '#16A34A' : '#0071E3');
    setInitialBalance('0');
    setCreditLimit('0');
    setStatementDay(defaultKind === 'credit_card' ? '15' : '0');
    setDueDay(defaultKind === 'credit_card' ? '5' : '0');
    setInterestRateEA(defaultKind === 'credit_card' ? '28' : '0');
    setMinimumPayment('0');
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditProduct = (prod: FinancialAccountRecord) => {
    setEditingProduct(prod);
    setName(prod.name);
    setKind(prod.kind);
    setInstitution(prod.institution);
    setColor(prod.color || '#0071E3');
    setInitialBalance(String(prod.initialBalance || 0));
    setCreditLimit(String(prod.creditLimit || 0));
    setStatementDay(String(prod.statementDay || 0));
    setDueDay(String(prod.dueDay || 0));
    setInterestRateEA(String(prod.interestRateEA || (prod.kind === 'credit_card' ? 28 : 0)));
    setMinimumPayment(String(prod.minimumPayment || 0));
    setFormError(null);
    setEditorOpen(true);
  };

  const handleSubmitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('Escribe un nombre para el producto financiero.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await onSaveProduct(
        {
          name: cleanName,
          kind,
          institution: institution.trim() || (kind === 'cash' ? 'Efectivo' : cleanName),
          color,
          initialBalance: Number(initialBalance) || 0,
          creditLimit: kind === 'credit_card' ? Math.max(0, Number(creditLimit) || 0) : 0,
          statementDay: kind === 'credit_card' ? Math.max(0, Math.min(31, Number(statementDay) || 0)) : 0,
          dueDay: kind === 'credit_card' ? Math.max(0, Math.min(31, Number(dueDay) || 0)) : 0,
          interestRateEA: kind === 'credit_card' ? Math.max(0, Math.min(100, Number(interestRateEA) || 0)) : 0,
          minimumPayment: kind === 'credit_card' ? Math.max(0, Number(minimumPayment) || 0) : 0,
        },
        editingProduct?.id
      );
      setEditorOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'No se pudo guardar el producto.');
    } finally {
      setSaving(false);
    }
  };

  const requestAiDebtPlan = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const resp = await fetch('/api/debt/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          catName,
          currency,
          monthlyBudget: payoffPlan.effectiveMonthlyBudget,
          strategy,
          totalLiquid: summary.totalLiquid,
          cards: creditCards.map((c) => ({
            name: c.product.name,
            institution: c.product.institution,
            debt: c.currentBalance,
            creditLimit: c.product.creditLimit,
            utilizationPct: c.utilizationPct,
            interestRateEA: c.product.interestRateEA || 28,
            minimumPayment: c.product.minimumPayment,
            dueDay: c.product.dueDay,
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'No pude generar el plan de deudas.');
      setAiPlan(data);
    } catch (err: any) {
      setAiError(err?.message || 'Error al consultar el plan con tu gatica.');
    } finally {
      setAiLoading(false);
    }
  };

  const handlePayCardClick = (item: ComputedAccountSummary, suggestedAmount?: number) => {
    const amount = suggestedAmount || item.product.minimumPayment || item.currentBalance || 100000;
    onQuickPayCard({
      type: 'transfer',
      amount: Math.max(1, Math.round(amount)),
      category: 'Transferencias',
      account: item.product.name,
      paymentType: 'Transferencia',
      merchant: `Abono a ${item.product.name}`,
      note: 'Pago a tarjeta de crédito',
      date: getTodayIso(),
    });
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Net Worth & Product Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
          <p className="text-xs text-[#6E6E73]">Disponible (Efectivo y Bancos)</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#1D1D1F] mt-1.5">
            {formatMoney(summary.totalLiquid, currency)}
          </p>
          <p className="text-[11px] text-[#8E8E93] mt-1">Liquidez inmediata</p>
        </div>

        <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
          <p className="text-xs text-[#6E6E73]">Ahorro e Inversión</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#16A34A] mt-1.5">
            {formatMoney(summary.totalSavingsAndInvest, currency)}
          </p>
          <p className="text-[11px] text-[#8E8E93] mt-1">Cajitas, ahorros y fondos</p>
        </div>

        <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
          <p className="text-xs text-[#6E6E73]">Deuda en Tarjetas</p>
          <p
            className={`font-mono-num text-xl sm:text-2xl font-bold mt-1.5 ${
              summary.totalCreditDebt > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
            }`}
          >
            {formatMoney(summary.totalCreditDebt, currency)}
          </p>
          <p className="text-[11px] text-[#8E8E93] mt-1">
            {creditCards.length} tarjeta{creditCards.length === 1 ? '' : 's'} registrada
            {creditCards.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
          <p className="text-xs text-[#6E6E73]">Patrimonio neto</p>
          <p
            className={`font-mono-num text-xl sm:text-2xl font-bold mt-1.5 ${
              summary.netWorth >= 0 ? 'text-[#0071E3]' : 'text-[#DC2626]'
            }`}
          >
            {formatMoney(summary.netWorth, currency)}
          </p>
          <p className="text-[11px] text-[#8E8E93] mt-1">Activos menos deudas</p>
        </div>
      </section>

      {/* Row 2: Multi-Account Products Header & Filter Bar */}
      <section className="bg-white rounded-3xl border border-black/[0.06] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1D1D1F]">
              Tus productos financieros
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              Controla por separado tu efectivo, cuentas bancarias, tarjetas de crédito e
              inversiones
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenCategories}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-[#F5F5F7] text-[#1D1D1F] text-xs font-semibold hover:bg-[#EBEBF0] transition-colors whitespace-nowrap"
            >
              <FolderTree className="w-4 h-4 text-[#C89B63]" />
              Categorías
            </button>
            <button
              type="button"
              onClick={() => openNewProduct('credit_card')}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-[#F5F5F7] text-[#1D1D1F] text-xs font-semibold hover:bg-[#EBEBF0] transition-colors whitespace-nowrap"
            >
              <CreditCard className="w-4 h-4 text-[#0071E3]" />
              Nueva tarjeta
            </button>
            <button
              type="button"
              onClick={() => openNewProduct('checking')}
              className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Nuevo producto
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F5F5F7] w-fit">
          {(
            [
              { id: 'all', label: `Todos (${summary.items.length})` },
              {
                id: 'credit_card',
                label: `Tarjetas (${creditCards.length})`,
              },
              {
                id: 'bank',
                label: `Bancos y ahorro (${summary.items.filter((i) => i.product.kind === 'checking' || i.product.kind === 'savings').length})`,
              },
              {
                id: 'cash',
                label: `Efectivo (${summary.items.filter((i) => i.product.kind === 'cash').length})`,
              },
              {
                id: 'investment',
                label: `Inversión (${summary.items.filter((i) => i.product.kind === 'investment').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                filter === tab.id ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        {visibleItems.length === 0 ? (
          <div className="py-10 text-center">
            <Building2 className="w-7 h-7 text-[#8E8E93] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#1D1D1F]">
              No hay productos en esta categoría
            </p>
            <p className="text-xs text-[#6E6E73] mt-1">
              Agrega tu cuenta bancaria, efectivo o tarjeta de crédito para llevar el saldo al día.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleItems.map((item) => {
              const { product } = item;
              const isCard = product.kind === 'credit_card';

              return (
                <div
                  key={product.id}
                  className="rounded-2xl border border-black/[0.08] p-5 bg-[#FAFAFC] flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: product.color || '#0071E3' }}
                        >
                          <ProductIcon kind={product.kind} className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-sm font-bold text-[#1D1D1F] truncate">
                            {product.name}
                          </h3>
                          <p className="text-xs text-[#6E6E73] truncate">
                            {ACCOUNT_KIND_LABELS[product.kind]}
                            {product.institution && product.institution !== product.name
                              ? ` · ${product.institution}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditProduct(product)}
                        aria-label={`Editar ${product.name}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#6E6E73] hover:bg-white hover:text-[#1D1D1F] transition-colors shrink-0"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Configurar
                      </button>
                    </div>

                    <div className="mt-4 flex items-baseline justify-between gap-2">
                      <div>
                        <p className="text-[11px] text-[#6E6E73]">
                          {isCard ? 'Deuda actual estimada' : 'Saldo actual'}
                        </p>
                        <p
                          className={`font-mono-num text-xl font-bold mt-0.5 ${
                            isCard
                              ? item.currentBalance > 0
                                ? 'text-[#DC2626]'
                                : 'text-[#16A34A]'
                              : item.currentBalance < 0
                              ? 'text-[#DC2626]'
                              : 'text-[#1D1D1F]'
                          }`}
                        >
                          {formatMoney(item.currentBalance, currency)}
                        </p>
                      </div>

                      <div className="text-right text-[11px] text-[#6E6E73]">
                        <p>
                          Mes: +{formatMoney(item.monthInflow, currency)} / -
                          {formatMoney(item.monthOutflow, currency)}
                        </p>
                        <p className="text-[#8E8E93] mt-0.5">{item.txCount} movimientos</p>
                      </div>
                    </div>

                    {/* Credit Card Specific Details */}
                    {isCard && (
                      <div className="mt-4 pt-3.5 border-t border-black/[0.06] space-y-2.5">
                        {product.creditLimit > 0 ? (
                          <div>
                            <div className="flex items-center justify-between text-[11px] text-[#6E6E73] mb-1">
                              <span>
                                Uso del cupo: <strong className="text-[#1D1D1F]">{item.utilizationPct}%</strong>
                              </span>
                              <span className="font-mono-num">
                                Disponible: {formatMoney(item.availableCredit, currency)}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[#E5E5EA] overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${Math.max(item.currentBalance > 0 ? 3 : 0, item.utilizationPct)}%`,
                                  backgroundColor:
                                    item.utilizationPct >= 75
                                      ? '#DC2626'
                                      : item.utilizationPct >= 45
                                      ? '#D97706'
                                      : '#16A34A',
                                }}
                              />
                            </div>
                          </div>
                        ) : (
                          <p className="text-[11px] text-[#8E8E93]">
                            Pulsa "Configurar" o sube un extracto PDF para guardar cupo, tasa y
                            pago mínimo.
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6E6E73]">
                          {product.minimumPayment > 0 && (
                            <span>
                              Pago mínimo:{' '}
                              <strong className="font-mono-num text-[#1D1D1F]">
                                {formatMoney(product.minimumPayment, currency)}
                              </strong>
                            </span>
                          )}
                          {product.interestRateEA > 0 && (
                            <span>
                              Tasa:{' '}
                              <strong className="font-mono-num text-[#1D1D1F]">
                                {product.interestRateEA}% EA
                              </strong>
                            </span>
                          )}
                          {product.statementDay > 0 && <span>Corte día {product.statementDay}</span>}
                          {product.dueDay > 0 && <span>Límite día {product.dueDay}</span>}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Quick Actions */}
                  <div className="pt-3 border-t border-black/[0.06] flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onUploadStatementForAccount(product.name)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-black/[0.08] text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#C89B63]" />
                      Subir extracto PDF
                    </button>

                    {isCard && (
                      <button
                        type="button"
                        onClick={() => handlePayCardClick(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] transition-colors"
                      >
                        Registrar abono
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Row 3: Credit Card Debt Payoff Planner */}
      {creditCards.length > 0 && (
        <section className="bg-white rounded-3xl border border-black/[0.06] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#1D1D1F]">
                Plan para pagar deudas de tarjetas de crédito
              </h2>
              <p className="text-xs text-[#6E6E73] mt-1 max-w-2xl leading-relaxed">
                Sube tus extractos PDF o configura el saldo y tasa de cada tarjeta para calcular la
                ruta más rápida para quedar en $0 pagando menos intereses.
              </p>
            </div>

            <button
              type="button"
              onClick={requestAiDebtPlan}
              disabled={aiLoading || payoffPlan.totalDebt === 0}
              className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-xl bg-[#FAF8F5] border border-black/[0.08] text-xs font-semibold text-[#1D1D1F] hover:bg-[#F3EFE8] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4 text-[#C89B63]" />
              {aiLoading ? 'Calculando estrategia...' : `Pedir plan de pago a ${catName}`}
            </button>
          </div>

          {payoffPlan.totalDebt === 0 ? (
            <div className="rounded-2xl bg-[#FAFAFC] border border-black/[0.06] p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-[#1D1D1F]">
                Tus tarjetas están en $0 o aún no tienen saldo inicial cargado
              </p>
              <p className="text-xs text-[#6E6E73] max-w-lg mx-auto">
                Sube el último extracto PDF de tu tarjeta (TC BBVA, TC NU, etc.) o pulsa "Configurar"
                en una tarjeta para ingresar su deuda actual y generar el plan de pago mes a mes.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 rounded-2xl bg-[#F5F5F7]">
                <div className="lg:col-span-5">
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1.5">
                    Método de pago
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white border border-black/[0.06]">
                    <button
                      type="button"
                      onClick={() => setStrategy('avalanche')}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors ${
                        strategy === 'avalanche' ? 'bg-[#1D1D1F] text-white' : 'text-[#6E6E73]'
                      }`}
                    >
                      Avalancha (tasa alta)
                    </button>
                    <button
                      type="button"
                      onClick={() => setStrategy('snowball')}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors ${
                        strategy === 'snowball' ? 'bg-[#1D1D1F] text-white' : 'text-[#6E6E73]'
                      }`}
                    >
                      Bola de nieve (menor saldo)
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-4">
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1.5">
                    Cuánto puedes destinar al mes ({currency})
                  </label>
                  <input
                    type="number"
                    min={payoffPlan.totalMinimums}
                    step="any"
                    value={customDebtBudget || String(defaultSuggestedBudget)}
                    onChange={(e) => setCustomDebtBudget(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-xl bg-white border border-black/[0.06] text-sm font-mono-num font-semibold text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                  <p className="text-[11px] text-[#8E8E93] mt-1">
                    Suma mínima sugerida: {formatMoney(payoffPlan.totalMinimums, currency)}
                  </p>
                </div>

                <div className="lg:col-span-3 flex flex-col justify-center">
                  <p className="text-[11px] text-[#6E6E73]">Libre de tarjetas en</p>
                  <p className="font-mono-num text-xl font-bold text-[#0071E3] mt-0.5">
                    {payoffPlan.monthsToDebtFree}{' '}
                    {payoffPlan.monthsToDebtFree === 1 ? 'mes' : 'meses'}
                  </p>
                  <p className="text-[11px] text-[#16A34A] font-medium mt-0.5">
                    Ahorras {formatMoney(payoffPlan.interestSavedVsMinimum, currency)} en intereses
                  </p>
                </div>
              </div>

              {/* Priority Payoff Order */}
              <div className="divide-y divide-black/[0.06] border border-black/[0.06] rounded-2xl overflow-hidden">
                {payoffPlan.cards.map((card) => {
                  const matchedSummary = creditCards.find((c) => c.product.id === card.id);
                  return (
                    <div
                      key={card.id}
                      className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 bg-white"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1D1D1F]">
                          {card.priorityOrder}. {card.name}
                          {card.priorityOrder === 1 && (
                            <span className="text-xs font-semibold text-[#0071E3] ml-2">
                              Prioridad principal
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[#6E6E73] mt-0.5">
                          Saldo: <strong className="font-mono-num">{formatMoney(card.debt, currency)}</strong> · Tasa{' '}
                          {card.interestRateEA}% EA · Mínimo {formatMoney(card.minimumPayment, currency)} ·
                          Se liquida en {card.monthsToPayoff}{' '}
                          {card.monthsToPayoff === 1 ? 'mes' : 'meses'}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <p className="text-[11px] text-[#6E6E73]">Abono recomendado este mes</p>
                          <p className="font-mono-num text-sm font-bold text-[#1D1D1F]">
                            {formatMoney(card.recommendedFirstMonthPayment, currency)}
                          </p>
                        </div>
                        {matchedSummary && (
                          <button
                            type="button"
                            onClick={() =>
                              handlePayCardClick(matchedSummary, card.recommendedFirstMonthPayment)
                            }
                            className="px-3 py-2 rounded-xl bg-[#EFF6FF] text-[#0071E3] text-xs font-semibold hover:bg-[#DBEAFE] transition-colors"
                          >
                            Abonar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {aiError && (
                <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3">
                  {aiError}
                </p>
              )}

              {aiPlan && (
                <div className="rounded-2xl bg-[#FAF8F5] border border-black/[0.06] p-5 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-[#8A6D46]">
                      Plan personalizado de {catName} · {aiPlan.recommendedStrategy}
                    </p>
                    <p className="text-sm font-bold text-[#1D1D1F] mt-1">{aiPlan.headline}</p>
                  </div>
                  <ul className="space-y-1.5">
                    {aiPlan.steps.map((step, i) => (
                      <li key={i} className="text-xs text-[#4B4B50] leading-relaxed">
                        {i + 1}. {step}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Product Editor Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setEditorOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-black/[0.06] p-6 max-h-[92vh] overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-lg font-bold text-[#1D1D1F]">
                {editingProduct ? `Configurar ${editingProduct.name}` : 'Nuevo producto financiero'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Cerrar"
                className="w-9 h-9 rounded-xl bg-[#F5F5F7] flex items-center justify-center text-[#6E6E73]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs text-[#B91C1C]">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmitProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">
                    Tipo de producto
                  </label>
                  <select
                    value={kind}
                    onChange={(e) => {
                      const nextKind = e.target.value as AccountKind;
                      setKind(nextKind);
                      if (nextKind === 'credit_card' && (!interestRateEA || interestRateEA === '0')) {
                        setInterestRateEA('28');
                      }
                    }}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
                  >
                    <option value="checking">Cuenta bancaria</option>
                    <option value="savings">Cuenta de ahorro / Cajita</option>
                    <option value="cash">Efectivo / Billetera</option>
                    <option value="credit_card">Tarjeta de crédito</option>
                    <option value="investment">Inversión / Fondo</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">
                    Nombre del producto
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej: TC BBVA, Efectivo, NU Cajitas"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">
                    Banco o entidad
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    placeholder="Ej: BBVA, Nu, Bancolombia, Skandia"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">
                    {kind === 'credit_card'
                      ? `Deuda inicial / último corte (${currency})`
                      : `Saldo inicial (${currency})`}
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm font-mono-num text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
              </div>

              {kind === 'credit_card' && (
                <div className="space-y-3.5 p-4 rounded-2xl bg-[#F5F5F7]">
                  <p className="text-xs font-semibold text-[#1D1D1F]">
                    Datos de tu tarjeta de crédito (para calcular pagos y alertas)
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                        Cupo total ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={creditLimit}
                        onChange={(e) => setCreditLimit(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-black/[0.06] text-xs font-mono-num text-[#1D1D1F]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                        Pago mínimo ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={minimumPayment}
                        onChange={(e) => setMinimumPayment(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-black/[0.06] text-xs font-mono-num text-[#1D1D1F]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                        Tasa % EA
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={interestRateEA}
                        onChange={(e) => setInterestRateEA(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-black/[0.06] text-xs font-mono-num text-[#1D1D1F]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                        Día corte
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="31"
                        value={statementDay}
                        onChange={(e) => setStatementDay(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-black/[0.06] text-xs font-mono-num text-[#1D1D1F]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                        Día pago
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="31"
                        value={dueDay}
                        onChange={(e) => setDueDay(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-black/[0.06] text-xs font-mono-num text-[#1D1D1F]"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">Color</label>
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

              <div className="pt-3 border-t border-black/[0.06] flex items-center justify-between gap-3">
                {editingProduct && products.length > 1 ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteProduct(editingProduct);
                      setEditorOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
                  >
                    <Trash2 className="w-4 h-4" />
                    Eliminar
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] disabled:opacity-50"
                  >
                    {saving ? 'Guardando...' : 'Guardar producto'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
