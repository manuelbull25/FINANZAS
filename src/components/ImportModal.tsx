import React, { useRef, useState } from 'react';
import { Check, FileSpreadsheet, Mail, RefreshCw, Upload, X } from 'lucide-react';
import { parseWalletCsv, WalletCsvParseResult } from '../lib/walletCsv';
import {
  CurrencyCode,
  ExtractedTransactionDraft,
  formatMoney,
  TransactionSource,
} from '../types';

interface Props {
  open: boolean;
  initialTab?: 'gmail' | 'csv';
  currency: CurrencyCode;
  accounts: string[];
  hasGmailToken: boolean;
  existingExternalIds: string[];
  onReconnectGmail: () => Promise<string | null>;
  onImportTransactions: (
    rows: ExtractedTransactionDraft[],
    source: TransactionSource,
    extraAccounts?: string[]
  ) => Promise<void>;
  onClose: () => void;
}

export const ImportModal: React.FC<Props> = ({
  open,
  initialTab = 'gmail',
  currency,
  accounts,
  hasGmailToken,
  existingExternalIds,
  onReconnectGmail,
  onImportTransactions,
  onClose,
}) => {
  const [tab, setTab] = useState<'gmail' | 'csv'>(initialTab);
  const [days, setDays] = useState<60 | 14>(60);
  const [isScanning, setIsScanning] = useState(false);
  const [scanSummary, setScanSummary] = useState<string | null>(null);
  const [gmailRows, setGmailRows] = useState<ExtractedTransactionDraft[]>([]);
  const [selectedGmailIdx, setSelectedGmailIdx] = useState<Set<number>>(new Set());

  const [csvResult, setCsvResult] = useState<WalletCsvParseResult | null>(null);
  const [csvScope, setCsvScope] = useState<'60d' | 'all'>('60d');
  const [csvFileName, setCsvFileName] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError(null);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const runGmailScan = async () => {
    setError(null);
    setScanSummary(null);
    setIsScanning(true);
    try {
      let token = hasGmailToken ? (await import('../firebase')).getAccessToken() : null;
      if (!token) {
        token = await onReconnectGmail();
      }
      if (!token) {
        setError('Necesitas autorizar el acceso a Google para leer tus correos de Gmail.');
        setIsScanning(false);
        return;
      }

      const resp = await fetch('/api/gmail/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          days,
          existingExternalIds,
          accounts,
        }),
      });

      const data = await resp.json();
      if (resp.status === 401) {
        setError(data.error || 'Tu sesión de Gmail expiró. Pulsa el botón de nuevo para reconectar.');
        setIsScanning(false);
        return;
      }
      if (!resp.ok) {
        throw new Error(data.error || 'Error al sincronizar Gmail.');
      }

      const found: ExtractedTransactionDraft[] = Array.isArray(data.transactions)
        ? data.transactions
        : [];
      setGmailRows(found);
      setSelectedGmailIdx(new Set(found.map((_, i) => i)));
      setScanSummary(
        `Revisamos ${data.scannedCount || 0} correos recientes (${data.skippedDuplicates || 0} ya registrados) y detectamos ${found.length} movimiento${found.length === 1 ? '' : 's'}.`
      );
    } catch (err: any) {
      setError(err?.message || 'No se pudo completar la lectura de Gmail.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleImportGmail = async () => {
    const chosen = gmailRows.filter((_, i) => selectedGmailIdx.has(i));
    if (chosen.length === 0) return;
    setIsImporting(true);
    setError(null);
    try {
      await onImportTransactions(chosen, 'gmail');
      setGmailRows([]);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Error al guardar los movimientos de Gmail.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseWalletCsv(text);
      if (parsed.allRows.length === 0) {
        setError('No encontramos filas válidas en este CSV. Verifica que sea un export de Wallet.');
        return;
      }
      setCsvResult(parsed);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportCsv = async () => {
    if (!csvResult) return;
    const targetRows = csvScope === '60d' ? csvResult.lastTwoMonthsRows : csvResult.allRows;
    const existingSet = new Set(existingExternalIds);
    const freshRows = targetRows.filter((r) => !r.externalId || !existingSet.has(r.externalId));
    if (freshRows.length === 0) {
      setError('Todos esos movimientos ya estaban importados.');
      return;
    }
    setIsImporting(true);
    setError(null);
    try {
      await onImportTransactions(freshRows, 'csv', csvResult.detectedAccounts);
      setCsvResult(null);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Error al importar el CSV.');
    } finally {
      setIsImporting(false);
    }
  };

  const activeCsvPreview = csvResult
    ? csvScope === '60d'
      ? csvResult.lastTwoMonthsRows
      : csvResult.allRows
    : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-3xl border border-black/[0.06] p-6 max-h-[90vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1D1D1F]">
              Importar movimientos
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              Trae tus últimos 2 meses desde Gmail o desde tu archivo de Wallet
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-xl bg-[#F5F5F7] flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tab */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F5F5F7] mb-5">
          <button
            type="button"
            onClick={() => setTab('gmail')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold rounded-lg transition-all ${
              tab === 'gmail' ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
            }`}
          >
            <Mail className="w-4 h-4 text-[#0071E3]" />
            Desde Gmail
          </button>
          <button
            type="button"
            onClick={() => setTab('csv')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold rounded-lg transition-all ${
              tab === 'csv' ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
            Archivo CSV de Wallet
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        {tab === 'gmail' ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#F5F5F7] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#1D1D1F]">
                  Rango de búsqueda en Gmail
                </p>
                <p className="text-xs text-[#6E6E73] mt-0.5">
                  Detectamos compras, pagos, facturas y transferencias reales ignorando publicidad.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-black/[0.06] shrink-0">
                <button
                  type="button"
                  onClick={() => setDays(60)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    days === 60 ? 'bg-[#1D1D1F] text-white' : 'text-[#6E6E73]'
                  }`}
                >
                  Últimos 2 meses
                </button>
                <button
                  type="button"
                  onClick={() => setDays(14)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    days === 14 ? 'bg-[#1D1D1F] text-white' : 'text-[#6E6E73]'
                  }`}
                >
                  14 días
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={runGmailScan}
              disabled={isScanning}
              className="w-full h-12 rounded-xl bg-[#0071E3] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#0077ED] disabled:opacity-55 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
              {isScanning
                ? 'Leyendo facturas y alertas bancarias...'
                : hasGmailToken
                ? 'Buscar movimientos en Gmail'
                : 'Conectar Gmail y buscar movimientos'}
            </button>

            {scanSummary && (
              <p className="text-xs text-[#6E6E73] text-center">{scanSummary}</p>
            )}

            {gmailRows.length > 0 && (
              <div className="border border-black/[0.06] rounded-2xl overflow-hidden">
                <div className="max-h-72 overflow-y-auto divide-y divide-black/[0.06]">
                  {gmailRows.map((row, idx) => {
                    const checked = selectedGmailIdx.has(idx);
                    return (
                      <label
                        key={`${row.externalId}-${idx}`}
                        className="flex items-center gap-3 px-4 py-3 hover:bg-[#F5F5F7] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setSelectedGmailIdx((prev) => {
                              const next = new Set(prev);
                              if (next.has(idx)) next.delete(idx);
                              else next.add(idx);
                              return next;
                            });
                          }}
                          className="w-4 h-4 rounded accent-[#0071E3]"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-[#1D1D1F] truncate">
                            {row.merchant}
                          </p>
                          <p className="text-xs text-[#6E6E73] truncate">
                            {row.category} · {row.account} · {row.date}
                          </p>
                        </div>
                        <span
                          className={`font-mono-num text-sm font-semibold shrink-0 ${
                            row.type === 'income' ? 'text-[#16A34A]' : 'text-[#1D1D1F]'
                          }`}
                        >
                          {row.type === 'income' ? '+' : '-'}
                          {formatMoney(row.amount, currency)}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <div className="p-3.5 bg-[#FAFAFC] border-t border-black/[0.06] flex items-center justify-between">
                  <span className="text-xs text-[#6E6E73]">
                    {selectedGmailIdx.size} seleccionados
                  </span>
                  <button
                    type="button"
                    onClick={handleImportGmail}
                    disabled={isImporting || selectedGmailIdx.size === 0}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D1D1F] text-white text-xs font-semibold hover:bg-black disabled:opacity-45"
                  >
                    <Check className="w-4 h-4" />
                    {isImporting ? 'Guardando...' : 'Importar seleccionados'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv,text/plain"
              onChange={handleCsvFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-2xl border border-dashed border-[#C7C7CC] bg-[#FAFAFC] hover:bg-[#F5F5F7] p-7 text-center transition-colors"
            >
              <Upload className="w-6 h-6 text-[#0071E3] mx-auto mb-2" />
              <p className="text-sm font-semibold text-[#1D1D1F]">
                {csvFileName || 'Selecciona tu archivo CSV exportado de Wallet'}
              </p>
              <p className="text-xs text-[#6E6E73] mt-1">
                Compatible con wallet_records.csv (mapea automáticamente tus categorías y cuentas)
              </p>
            </button>

            {csvResult && (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-[#F5F5F7] p-4">
                  <div>
                    <p className="text-sm font-semibold text-[#1D1D1F]">
                      {csvResult.allRows.length} registros encontrados
                    </p>
                    <p className="text-xs text-[#6E6E73] mt-0.5">
                      Cuentas detectadas: {csvResult.detectedAccounts.join(', ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-black/[0.06] shrink-0">
                    <button
                      type="button"
                      onClick={() => setCsvScope('60d')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        csvScope === '60d' ? 'bg-[#1D1D1F] text-white' : 'text-[#6E6E73]'
                      }`}
                    >
                      Últimos 2 meses ({csvResult.lastTwoMonthsRows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCsvScope('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        csvScope === 'all' ? 'bg-[#1D1D1F] text-white' : 'text-[#6E6E73]'
                      }`}
                    >
                      Todo ({csvResult.allRows.length})
                    </button>
                  </div>
                </div>

                <div className="border border-black/[0.06] rounded-2xl overflow-hidden">
                  <div className="max-h-56 overflow-y-auto divide-y divide-black/[0.06]">
                    {activeCsvPreview.slice(0, 30).map((row, idx) => (
                      <div key={idx} className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#1D1D1F] truncate">
                            {row.merchant}
                          </p>
                          <p className="text-xs text-[#6E6E73] truncate">
                            {row.category} · {row.account} · {row.date}
                          </p>
                        </div>
                        <span
                          className={`font-mono-num text-xs font-semibold shrink-0 ${
                            row.type === 'income' ? 'text-[#16A34A]' : 'text-[#1D1D1F]'
                          }`}
                        >
                          {row.type === 'income' ? '+' : '-'}
                          {formatMoney(row.amount, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="p-3.5 bg-[#FAFAFC] border-t border-black/[0.06] flex items-center justify-between">
                    <span className="text-xs text-[#6E6E73]">
                      Se importarán {activeCsvPreview.length} movimientos
                    </span>
                    <button
                      type="button"
                      onClick={handleImportCsv}
                      disabled={isImporting || activeCsvPreview.length === 0}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] disabled:opacity-45"
                    >
                      <Check className="w-4 h-4" />
                      {isImporting ? 'Importando...' : 'Confirmar importación'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
