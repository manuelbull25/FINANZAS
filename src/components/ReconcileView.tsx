import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  FileText,
  FileUp,
  Loader2,
  Printer,
  Search,
} from 'lucide-react';
import { reconcileStatementItems, ReconciliationMatchResult } from '../lib/financeMath';
import {
  CategoryMeta,
  CurrencyCode,
  ExtractedTransactionDraft,
  formatMoney,
  getCategoryColor,
  ReconciliationReportRecord,
  StatementCardSummary,
  StatementLineItem,
  TransactionRecord,
} from '../types';

interface Props {
  monthKey: string;
  currency: CurrencyCode;
  accounts: string[];
  allCategories: CategoryMeta[];
  allTransactions: TransactionRecord[];
  reports: ReconciliationReportRecord[];
  preselectedAccount?: string;
  onImportMissing: (
    rows: ExtractedTransactionDraft[],
    matchedTxIds: string[],
    report: Omit<ReconciliationReportRecord, 'id' | 'userId'>,
    cardSummaryToSync?: { accountName: string; summary: StatementCardSummary } | null
  ) => Promise<void>;
  onOpenMonthlyPdfReport: () => void;
}

type DiffViewTab = 'missing' | 'all_pdf' | 'expenses_pdf' | 'income_pdf' | 'matched' | 'only_app';

export const ReconcileView: React.FC<Props> = ({
  monthKey,
  currency,
  accounts,
  allCategories,
  allTransactions,
  reports,
  preselectedAccount,
  onImportMissing,
  onOpenMonthlyPdfReport,
}) => {
  const [account, setAccount] = useState(preselectedAccount || accounts[0] || 'BBVA');
  const [fileName, setFileName] = useState('');
  const [detectedBank, setDetectedBank] = useState('');
  const [periodNote, setPeriodNote] = useState('');
  const [cardSummary, setCardSummary] = useState<StatementCardSummary | null>(null);
  const [syncCardDebt, setSyncCardDebt] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statementItems, setStatementItems] = useState<StatementLineItem[]>([]);
  const [matchResult, setMatchResult] = useState<ReconciliationMatchResult | null>(null);
  const [selectedMissingIdx, setSelectedMissingIdx] = useState<Set<number>>(new Set());
  const [categoryOverrides, setCategoryOverrides] = useState<Record<number, string>>({});
  const [viewTab, setViewTab] = useState<DiffViewTab>('missing');
  const [searchQuery, setSearchQuery] = useState('');
  const [doneBanner, setDoneBanner] = useState<string | null>(null);
  const [inputMode, setInputMode] = useState<'file' | 'paste'>('file');
  const [pastedStatementText, setPastedStatementText] = useState('');

  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (preselectedAccount && accounts.includes(preselectedAccount)) {
      setAccount(preselectedAccount);
    }
  }, [preselectedAccount, accounts]);

  const submitParseRequest = async (bodyPayload: Record<string, unknown>) => {
    const resp = await fetch('/api/reconcile/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload),
    });

    const rawText = await resp.text();
    let data: any = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      throw new Error(
        resp.status === 413
          ? 'El archivo es demasiado pesado (máximo 12 MB). Intenta comprimir el PDF o pegar el texto.'
          : 'El servidor no pudo leer este archivo. Verifica que no tenga contraseña.'
      );
    }

    if (!resp.ok) throw new Error(data.error || 'Error al analizar el extracto PDF.');

    const items: StatementLineItem[] = Array.isArray(data.items) ? data.items : [];
    if (items.length === 0) {
      setError(
        'No se detectaron movimientos en el archivo. Si el PDF tiene contraseña, ábrelo y guárdalo con "Imprimir → Guardar como PDF" o usa la opción "Pegar texto".'
      );
      setStatementItems([]);
      setMatchResult(null);
      setCardSummary(null);
      return;
    }

    const statementMonths = new Set(
      items.map((it) => it.date.slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m))
    );
    const relevantAppTxs =
      statementMonths.size > 0
        ? allTransactions.filter((t) => statementMonths.has(t.monthKey))
        : allTransactions.filter((t) => t.monthKey === monthKey);

    const matched = reconcileStatementItems(items, relevantAppTxs, account);
    setDetectedBank(String(data.detectedBank || account));
    setPeriodNote(String(data.periodNote || monthKey));
    setCardSummary(data.cardSummary || null);
    setSyncCardDebt(Boolean(data.cardSummary));
    setStatementItems(items);
    setMatchResult(matched);
    setSelectedMissingIdx(new Set(matched.missingFromApp.map((_, i) => i)));
    setViewTab(matched.missingFromApp.length > 0 ? 'missing' : 'all_pdf');
  };

  const processFile = async (file: File) => {
    setError(null);
    setDoneBanner(null);
    setFileName(file.name);
    setDetectedBank('');
    setPeriodNote('');
    setCategoryOverrides({});
    setSearchQuery('');

    if (file.size === 0) {
      setError('El archivo seleccionado está vacío (0 bytes). Verifica el archivo e intenta de nuevo.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('El archivo supera el límite de 12 MB. Comprime el PDF o pega el texto del extracto.');
      return;
    }

    setIsParsing(true);
    try {
      const isTextLike =
        file.type === 'text/csv' ||
        file.type === 'text/plain' ||
        file.name.toLowerCase().endsWith('.csv') ||
        file.name.toLowerCase().endsWith('.txt');

      let bodyPayload: Record<string, unknown>;
      const customCategoryNames = allCategories.map((c) => c.name);
      if (isTextLike) {
        const textContent = await file.text();
        if (!textContent.trim()) {
          throw new Error('El archivo de texto está vacío.');
        }
        bodyPayload = {
          textContent,
          fileName: file.name,
          monthKey,
          account,
          customCategories: customCategoryNames,
        };
      } else {
        const fileDataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
          reader.readAsDataURL(file);
        });
        bodyPayload = {
          fileDataUrl,
          fileName: file.name,
          monthKey,
          account,
          customCategories: customCategoryNames,
        };
      }

      await submitParseRequest(bodyPayload);
    } catch (err: any) {
      setError(err?.message || 'No se pudo leer el extracto.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleAnalyzePastedText = async () => {
    if (!pastedStatementText.trim()) return;
    setError(null);
    setDoneBanner(null);
    setFileName(`Extracto pegado (${account})`);
    setDetectedBank('');
    setPeriodNote('');
    setCategoryOverrides({});
    setSearchQuery('');
    setIsParsing(true);
    try {
      await submitParseRequest({
        textContent: pastedStatementText.trim(),
        fileName: `extracto_${account}.txt`,
        monthKey,
        account,
        customCategories: allCategories.map((c) => c.name),
      });
    } catch (err: any) {
      setError(err?.message || 'No se pudo analizar el texto pegado.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    await processFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processFile(file);
    }
  };

  const pdfAnalytics = useMemo(() => {
    let income = 0;
    let expenses = 0;
    let transfers = 0;
    const byCat = new Map<string, number>();

    for (const item of statementItems) {
      if (item.type === 'income') income += item.amount;
      else if (item.type === 'expense') {
        expenses += item.amount;
        byCat.set(item.category, (byCat.get(item.category) || 0) + item.amount);
      } else {
        transfers += item.amount;
      }
    }

    const categories = Array.from(byCat.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        pct: expenses > 0 ? Math.round((amount / expenses) * 100) : 0,
        color: getCategoryColor(category, allCategories),
      }))
      .sort((a, b) => b.amount - a.amount);

    return {
      income,
      expenses,
      transfers,
      net: income - expenses,
      categories,
    };
  }, [statementItems]);

  const matchedStatementSet = useMemo(() => {
    if (!matchResult) return new Set<StatementLineItem>();
    return new Set(matchResult.matched.map((m) => m.statement));
  }, [matchResult]);

  const handleCompleteReconciliation = async () => {
    if (!matchResult || isFinalizing) return;
    setIsFinalizing(true);
    setError(null);
    try {
      const missingChosen = matchResult.missingFromApp
        .map((item, idx) => ({ item, idx }))
        .filter(({ idx }) => selectedMissingIdx.has(idx))
        .map(({ item, idx }) => ({
          type: item.type,
          amount: item.amount,
          category: categoryOverrides[idx] || item.category,
          account: account === 'Todas' ? accounts[0] || 'BBVA' : account,
          paymentType: account.toLowerCase().includes('tc') ? 'Tarjeta crédito' : 'Tarjeta débito',
          merchant: item.merchant,
          note: item.note || `Extracto ${fileName}`,
          date: item.date,
          externalId: `rec:${monthKey}:${account}:${item.date}:${item.amount}:${idx}`.slice(0, 160),
        }));

      const monthFreq = new Map<string, number>();
      for (const it of statementItems) {
        const mk = it.date.slice(0, 7);
        if (/^\d{4}-\d{2}$/.test(mk)) {
          monthFreq.set(mk, (monthFreq.get(mk) || 0) + 1);
        }
      }
      const dominantMonthKey =
        Array.from(monthFreq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || monthKey;

      const matchedTxIds = matchResult.matched.map((m) => m.tx.id);
      const totalStatementAmount = statementItems.reduce((acc, it) => acc + it.amount, 0);

      await onImportMissing(
        missingChosen,
        matchedTxIds,
        {
          monthKey: dominantMonthKey,
          account,
          fileName: fileName || 'extracto.pdf',
          statementCount: statementItems.length,
          matchedCount: matchResult.matched.length,
          missingCount: matchResult.missingFromApp.length,
          totalStatementAmount,
          status: 'completed',
        },
        cardSummary && syncCardDebt && account !== 'Todas'
          ? { accountName: account, summary: cardSummary }
          : null
      );

      setDoneBanner(
        `Extracto conciliado (${dominantMonthKey}): ${matchResult.matched.length} movimientos confirmados y ${missingChosen.length} faltantes agregados a Movimientos.`
      );
      setMatchResult(null);
      setStatementItems([]);
      setCardSummary(null);
      setFileName('');
    } catch (err: any) {
      setError(err?.message || 'No se pudo finalizar la conciliación.');
    } finally {
      setIsFinalizing(false);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filterBySearch = (merchant: string, category: string, note: string) =>
    !q ||
    merchant.toLowerCase().includes(q) ||
    category.toLowerCase().includes(q) ||
    note.toLowerCase().includes(q);

  const toggleAllMissing = () => {
    if (!matchResult) return;
    if (selectedMissingIdx.size === matchResult.missingFromApp.length) {
      setSelectedMissingIdx(new Set());
    } else {
      setSelectedMissingIdx(new Set(matchResult.missingFromApp.map((_, i) => i)));
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload & PDF Statement Setup Panel */}
      <section className="bg-white rounded-3xl border border-black/[0.06] p-6 sm:p-8 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1D1D1F]">
              Extractos en PDF y conciliación mensual
            </h2>
            <p className="text-xs text-[#6E6E73] mt-1 max-w-2xl leading-relaxed">
              Sube el extracto de tu banco o tarjeta en PDF para ver al instante todos tus gastos,
              compras e ingresos desglosados por categoría y detectar exactamente qué faltó por
              registrar este mes.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3 shrink-0">
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                Cuenta del extracto
              </label>
              <select
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="h-10 px-3.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] focus:outline-none"
              >
                {accounts.map((acc) => (
                  <option key={acc} value={acc}>
                    {acc}
                  </option>
                ))}
                <option value="Todas">Todas las cuentas</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onOpenMonthlyPdfReport}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#F5F5F7] hover:bg-[#EBEBF0] text-xs font-semibold text-[#1D1D1F] transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4 text-[#0071E3]" />
              Ver reporte del mes en PDF
            </button>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F5F5F7]">
          <button
            type="button"
            onClick={() => setInputMode('file')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              inputMode === 'file' ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
            }`}
          >
            Subir archivo (PDF / CSV / Foto)
          </button>
          <button
            type="button"
            onClick={() => setInputMode('paste')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              inputMode === 'paste' ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
            }`}
          >
            Pegar texto del extracto
          </button>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".pdf,application/pdf,.csv,.txt,image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {inputMode === 'file' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
          >
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={isParsing}
              className={`w-full rounded-2xl border border-dashed p-8 text-center transition-colors disabled:opacity-60 ${
                isDragging
                  ? 'border-[#0071E3] bg-[#F5F9FF]'
                  : 'border-[#C7C7CC] bg-[#FAFAFC] hover:bg-[#F5F5F7]'
              }`}
            >
              {isParsing ? (
                <Loader2 className="w-8 h-8 text-[#0071E3] animate-spin mx-auto mb-2.5" />
              ) : (
                <FileUp className="w-8 h-8 text-[#0071E3] mx-auto mb-2.5" />
              )}
              <p className="text-sm font-semibold text-[#1D1D1F]">
                {isParsing
                  ? `Leyendo ${fileName} y extrayendo gastos, compras e ingresos...`
                  : fileName || 'Arrastra o sube tu extracto bancario en PDF'}
              </p>
              <p className="text-xs text-[#6E6E73] mt-1">
                PDF sin contraseña de BBVA, Nu, Bancolombia y otros bancos (también CSV o foto) ·
                Mes {monthKey}
              </p>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <textarea
              rows={6}
              value={pastedStatementText}
              onChange={(e) => setPastedStatementText(e.target.value)}
              placeholder="Si tu PDF bancario tiene contraseña, ábrelo, selecciona y copia los movimientos (Ctrl+A, Ctrl+C) y pégalos aquí..."
              className="w-full rounded-2xl bg-[#FAFAFC] border border-black/[0.08] p-4 text-xs text-[#1D1D1F] placeholder:text-[#8E8E93] focus:bg-white focus:border-[#0071E3] focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleAnalyzePastedText}
                disabled={isParsing || !pastedStatementText.trim()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] disabled:opacity-50"
              >
                {isParsing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isParsing ? 'Analizando texto...' : 'Analizar extracto pegado'}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        {doneBanner && (
          <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] px-4 py-3 text-xs text-[#15803D] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{doneBanner}</span>
          </div>
        )}
      </section>

      {/* Complete PDF Breakdown + Reconciliation Workspace */}
      {matchResult && statementItems.length > 0 && (
        <div className="space-y-6">
          {/* PDF Financial Overview (Ingresos, Gastos y Compras, Transferencias, Balance) */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 text-xs text-[#6E6E73]">
                <FileText className="w-4 h-4 text-[#0071E3]" />
                <span className="font-semibold text-[#1D1D1F]">{fileName}</span>
                <span aria-hidden="true">·</span>
                <span>{detectedBank || account}</span>
                <span aria-hidden="true">·</span>
                <span>{periodNote || monthKey}</span>
                <span aria-hidden="true">·</span>
                <span>{statementItems.length} movimientos detectados</span>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
                <p className="text-xs text-[#6E6E73]">Ingresos en PDF</p>
                <p className="font-mono-num text-xl font-bold text-[#16A34A] mt-1">
                  {formatMoney(pdfAnalytics.income, currency)}
                </p>
                <p className="text-[11px] text-[#8E8E93] mt-0.5">
                  {statementItems.filter((i) => i.type === 'income').length} abonos / ingresos
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
                <p className="text-xs text-[#6E6E73]">Gastos y compras en PDF</p>
                <p className="font-mono-num text-xl font-bold text-[#1D1D1F] mt-1">
                  {formatMoney(pdfAnalytics.expenses, currency)}
                </p>
                <p className="text-[11px] text-[#8E8E93] mt-0.5">
                  {statementItems.filter((i) => i.type === 'expense').length} compras y cargos
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
                <p className="text-xs text-[#6E6E73]">Transferencias en PDF</p>
                <p className="font-mono-num text-xl font-bold text-[#0071E3] mt-1">
                  {formatMoney(pdfAnalytics.transfers, currency)}
                </p>
                <p className="text-[11px] text-[#8E8E93] mt-0.5">
                  {statementItems.filter((i) => i.type === 'transfer').length} traslados / pagos TC
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
                <p className="text-xs text-[#6E6E73]">Balance del extracto</p>
                <p
                  className={`font-mono-num text-xl font-bold mt-1 ${
                    pdfAnalytics.net >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                  }`}
                >
                  {formatMoney(pdfAnalytics.net, currency)}
                </p>
                <p className="text-[11px] text-[#8E8E93] mt-0.5">
                  {matchResult.matched.length} coinciden · {matchResult.missingFromApp.length}{' '}
                  faltan
                </p>
              </div>
            </div>

            {cardSummary && (
              <div className="bg-white rounded-2xl border border-black/[0.06] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CreditCard className="w-5 h-5 text-[#0071E3] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-[#1D1D1F]">
                      Resumen de tarjeta detectado en este PDF
                    </p>
                    <p className="text-xs text-[#6E6E73] mt-0.5">
                      {cardSummary.totalDebt ? `Deuda total: ${formatMoney(cardSummary.totalDebt, currency)}` : ''}
                      {cardSummary.minimumPayment ? ` · Pago mínimo: ${formatMoney(cardSummary.minimumPayment, currency)}` : ''}
                      {cardSummary.creditLimit ? ` · Cupo: ${formatMoney(cardSummary.creditLimit, currency)}` : ''}
                      {cardSummary.interestRateEA ? ` · Tasa: ${cardSummary.interestRateEA}% EA` : ''}
                    </p>
                  </div>
                </div>
                {account !== 'Todas' && (
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1D1D1F] cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={syncCardDebt}
                      onChange={(e) => setSyncCardDebt(e.target.checked)}
                      className="w-4 h-4 accent-[#0071E3]"
                    />
                    Actualizar datos en {account}
                  </label>
                )}
              </div>
            )}
          </section>

          {/* Categories detected inside the PDF */}
          {pdfAnalytics.categories.length > 0 && (
            <section className="bg-white rounded-3xl border border-black/[0.06] p-6">
              <h3 className="font-display text-sm font-bold text-[#1D1D1F] mb-4">
                En qué se fue el dinero en este PDF
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3.5">
                {pdfAnalytics.categories.slice(0, 8).map((cat) => (
                  <div key={cat.category}>
                    <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                      <span className="font-semibold text-[#1D1D1F] truncate">{cat.category}</span>
                      <span className="font-mono-num text-[#1D1D1F] shrink-0">
                        {formatMoney(cat.amount, currency)}{' '}
                        <span className="text-[#8E8E93]">({cat.pct}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#EFEFF4] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(4, cat.pct)}%`,
                          backgroundColor: cat.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Interactive PDF & Reconciliation Table */}
          <section className="bg-white rounded-3xl border border-black/[0.06] overflow-hidden">
            <div className="px-6 py-4 border-b border-black/[0.06] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                    Explorador del extracto y conciliación
                  </h3>
                  <p className="text-xs text-[#6E6E73]">
                    Revisa tus compras, gastos e ingresos del PDF y agrega los que faltaron
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCompleteReconciliation}
                  disabled={isFinalizing}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] disabled:opacity-50 whitespace-nowrap"
                >
                  <Check className="w-4 h-4" />
                  {isFinalizing
                    ? 'Guardando...'
                    : `Agregar ${selectedMissingIdx.size} faltantes y cerrar`}
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F5F5F7]">
                  {(
                    [
                      {
                        id: 'missing',
                        label: `Faltantes (${matchResult.missingFromApp.length})`,
                      },
                      {
                        id: 'all_pdf',
                        label: `Todo el PDF (${statementItems.length})`,
                      },
                      {
                        id: 'expenses_pdf',
                        label: `Gastos y compras (${statementItems.filter((i) => i.type === 'expense').length})`,
                      },
                      {
                        id: 'income_pdf',
                        label: `Ingresos (${statementItems.filter((i) => i.type === 'income').length})`,
                      },
                      {
                        id: 'matched',
                        label: `Coinciden (${matchResult.matched.length})`,
                      },
                      {
                        id: 'only_app',
                        label: `Solo en app (${matchResult.onlyInApp.length})`,
                      },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setViewTab(t.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        viewTab === t.id ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="relative sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#8E8E93] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar en el PDF..."
                    className="w-full h-9 pl-8 pr-3 rounded-xl bg-[#F5F5F7] text-xs text-[#1D1D1F] placeholder:text-[#8E8E93] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Tab 1: Missing items with checkboxes and inline category editor */}
            {viewTab === 'missing' && (
              <div>
                {matchResult.missingFromApp.length === 0 ? (
                  <div className="p-10 text-center">
                    <CheckCircle2 className="w-7 h-7 text-[#16A34A] mx-auto mb-2" />
                    <p className="text-sm font-semibold text-[#1D1D1F]">
                      ¡Excelente! Todos los movimientos de este PDF ya estaban registrados.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="px-6 py-2.5 bg-[#FAFAFC] border-b border-black/[0.06] flex items-center justify-between text-xs text-[#6E6E73]">
                      <button
                        type="button"
                        onClick={toggleAllMissing}
                        className="font-semibold text-[#0071E3] hover:underline"
                      >
                        {selectedMissingIdx.size === matchResult.missingFromApp.length
                          ? 'Desmarcar todos'
                          : 'Seleccionar todos'}
                      </button>
                      <span>{selectedMissingIdx.size} seleccionados para agregar</span>
                    </div>
                    <div className="divide-y divide-black/[0.06] max-h-[440px] overflow-y-auto">
                      {matchResult.missingFromApp.map((item, idx) => {
                        const catValue = categoryOverrides[idx] || item.category;
                        if (!filterBySearch(item.merchant, catValue, item.note)) return null;
                        return (
                          <div
                            key={`${item.date}-${item.amount}-${idx}`}
                            className="flex flex-wrap sm:flex-nowrap items-center gap-3 px-6 py-3.5 hover:bg-[#FAFAFC]"
                          >
                            <input
                              type="checkbox"
                              checked={selectedMissingIdx.has(idx)}
                              onChange={() => {
                                setSelectedMissingIdx((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(idx)) next.delete(idx);
                                  else next.add(idx);
                                  return next;
                                });
                              }}
                              aria-label={`Seleccionar ${item.merchant}`}
                              className="w-4 h-4 accent-[#0071E3] shrink-0"
                            />
                            <AlertCircle className="w-4 h-4 text-[#D97706] shrink-0" />
                            <div className="flex-1 min-w-[180px]">
                              <p className="text-sm font-semibold text-[#1D1D1F] truncate">
                                {item.merchant}
                              </p>
                              <p className="text-xs text-[#6E6E73] truncate">
                                {item.date}
                                {item.note ? ` · ${item.note}` : ''}
                              </p>
                            </div>
                            <select
                              value={catValue}
                              onChange={(e) =>
                                setCategoryOverrides((prev) => ({
                                  ...prev,
                                  [idx]: e.target.value,
                                }))
                              }
                              aria-label="Cambiar categoría"
                              className="h-8 px-2.5 rounded-lg bg-[#F5F5F7] text-xs text-[#1D1D1F] focus:outline-none"
                            >
                              {allCategories.map((c) => (
                                <option key={c.name} value={c.name}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                            <span
                              className={`font-mono-num text-sm font-semibold shrink-0 min-w-[96px] text-right ${
                                item.type === 'income' ? 'text-[#16A34A]' : 'text-[#1D1D1F]'
                              }`}
                            >
                              {item.type === 'income' ? '+' : '-'}
                              {formatMoney(item.amount, currency)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Tab 2, 3, 4: All PDF / Expenses & Purchases / Income */}
            {(viewTab === 'all_pdf' || viewTab === 'expenses_pdf' || viewTab === 'income_pdf') && (
              <div className="divide-y divide-black/[0.06] max-h-[460px] overflow-y-auto">
                {statementItems
                  .filter((item) => {
                    if (viewTab === 'expenses_pdf' && item.type !== 'expense') return false;
                    if (viewTab === 'income_pdf' && item.type !== 'income') return false;
                    return filterBySearch(item.merchant, item.category, item.note);
                  })
                  .map((item, idx) => {
                    const isMatched = matchedStatementSet.has(item);
                    return (
                      <div
                        key={`pdf-${idx}`}
                        className="px-6 py-3.5 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              item.type === 'income'
                                ? 'bg-[#ECFDF5] text-[#16A34A]'
                                : item.type === 'transfer'
                                ? 'bg-[#EFF6FF] text-[#0071E3]'
                                : 'bg-[#F5F5F7] text-[#1D1D1F]'
                            }`}
                          >
                            {item.type === 'income' ? (
                              <ArrowDownLeft className="w-4 h-4" />
                            ) : item.type === 'transfer' ? (
                              <ArrowLeftRight className="w-4 h-4" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#1D1D1F] truncate">
                              {item.merchant}
                            </p>
                            <p className="text-xs text-[#6E6E73] truncate">
                              {item.category} · {item.date} ·{' '}
                              <span
                                className={
                                  isMatched
                                    ? 'text-[#16A34A] font-medium'
                                    : 'text-[#D97706] font-medium'
                                }
                              >
                                {isMatched ? 'Ya registrado' : 'Faltante en app'}
                              </span>
                            </p>
                          </div>
                        </div>

                        <span
                          className={`font-mono-num text-sm font-semibold shrink-0 ${
                            item.type === 'income'
                              ? 'text-[#16A34A]'
                              : item.type === 'transfer'
                              ? 'text-[#0071E3]'
                              : 'text-[#1D1D1F]'
                          }`}
                        >
                          {item.type === 'income' ? '+' : item.type === 'expense' ? '-' : ''}
                          {formatMoney(item.amount, currency)}
                        </span>
                      </div>
                    );
                  })}
              </div>
            )}

            {/* Tab 5: Matched items */}
            {viewTab === 'matched' && (
              <div className="divide-y divide-black/[0.06] max-h-[440px] overflow-y-auto">
                {matchResult.matched.length === 0 ? (
                  <p className="p-8 text-center text-xs text-[#6E6E73]">
                    Aún no había movimientos previos coincidentes para esta cuenta en {monthKey}.
                  </p>
                ) : (
                  matchResult.matched
                    .filter((m) =>
                      filterBySearch(m.statement.merchant, m.statement.category, m.tx.note)
                    )
                    .map(({ statement, tx }) => (
                      <div
                        key={tx.id}
                        className="px-6 py-3.5 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#1D1D1F] truncate">
                              {statement.merchant}
                            </p>
                            <p className="text-xs text-[#6E6E73] truncate">
                              PDF {statement.date} ↔ App: {tx.merchant} ({tx.date})
                            </p>
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-semibold text-[#16A34A] shrink-0">
                          {formatMoney(statement.amount, currency)}
                        </span>
                      </div>
                    ))
                )}
              </div>
            )}

            {/* Tab 6: Only in App */}
            {viewTab === 'only_app' && (
              <div className="divide-y divide-black/[0.06] max-h-[440px] overflow-y-auto">
                {matchResult.onlyInApp.length === 0 ? (
                  <p className="p-8 text-center text-xs text-[#6E6E73]">
                    No hay movimientos extra registrados en tu app fuera del extracto.
                  </p>
                ) : (
                  matchResult.onlyInApp
                    .filter((tx) => filterBySearch(tx.merchant, tx.category, tx.note))
                    .map((tx) => (
                      <div
                        key={tx.id}
                        className="px-6 py-3.5 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1D1D1F] truncate">
                            {tx.merchant || tx.category}
                          </p>
                          <p className="text-xs text-[#6E6E73] truncate">
                            {tx.category} · {tx.account} · {tx.date}
                          </p>
                        </div>
                        <span className="font-mono-num text-sm font-semibold text-[#6E6E73] shrink-0">
                          {formatMoney(tx.amount, currency)}
                        </span>
                      </div>
                    ))
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Past Reconciliation Reports */}
      <section className="bg-white rounded-3xl border border-black/[0.06] p-6">
        <h3 className="font-display text-base font-bold text-[#1D1D1F] mb-4">
          Historial de extractos conciliados
        </h3>
        {reports.length === 0 ? (
          <div className="py-6 text-center">
            <FileCheck2 className="w-6 h-6 text-[#8E8E93] mx-auto mb-2" />
            <p className="text-xs text-[#6E6E73]">
              Cuando subas y concilies tu primer extracto en PDF quedará guardado aquí como respaldo.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-black/[0.06]">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-[#1D1D1F]">
                    {rep.account} · {rep.monthKey}
                  </p>
                  <p className="text-xs text-[#6E6E73] mt-0.5">
                    {rep.fileName} · {rep.matchedCount} confirmados · {rep.missingCount} faltantes
                    detectados
                  </p>
                </div>
                <span className="font-mono-num text-xs font-semibold text-[#16A34A]">
                  Cerrado · {formatMoney(rep.totalStatementAmount, currency)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
