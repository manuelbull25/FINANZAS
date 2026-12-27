import React, { useState } from 'react';
import { Check, Copy, MessageSquareText, Sparkles, X } from 'lucide-react';
import { CurrencyCode, ExtractedTransactionDraft, formatMoney, getTodayIso } from '../types';

interface Props {
  open: boolean;
  currency: CurrencyCode;
  accounts: string[];
  onClose: () => void;
  onImportTransactions: (rows: ExtractedTransactionDraft[]) => Promise<void>;
}

export const WhatsAppModal: React.FC<Props> = ({
  open,
  currency,
  accounts,
  onClose,
  onImportTransactions,
}) => {
  const [text, setText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parsedRows, setParsedRows] = useState<ExtractedTransactionDraft[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const webhookUrl = `${window.location.origin}/api/whatsapp/webhook`;

  const handleParse = async () => {
    if (!text.trim()) return;
    setIsParsing(true);
    setError(null);
    try {
      const resp = await fetch('/api/whatsapp/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          accounts,
          today: getTodayIso(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'No se pudo analizar el mensaje.');
      const txs: ExtractedTransactionDraft[] = Array.isArray(data.transactions)
        ? data.transactions
        : [];
      if (txs.length === 0) {
        setError('No detectamos ningún monto o gasto en el texto pegado.');
      }
      setParsedRows(txs);
    } catch (err: any) {
      setError(err?.message || 'Error al analizar.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleSave = async () => {
    if (parsedRows.length === 0 || isSaving) return;
    setIsSaving(true);
    try {
      await onImportTransactions(parsedRows);
      setText('');
      setParsedRows([]);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'No se pudieron guardar los movimientos.');
    } finally {
      setIsSaving(false);
    }
  };

  const copyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-3xl border border-black/[0.06] p-6 max-h-[90vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <MessageSquareText className="w-5 h-5 text-[#16A34A]" />
            <h2 className="font-display text-lg font-bold text-[#1D1D1F]">
              Registro desde WhatsApp
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-xl bg-[#F5F5F7] flex items-center justify-center text-[#6E6E73]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#6E6E73] leading-relaxed mb-4">
          Reenvía o pega aquí tus mensajes de WhatsApp (o alertas de banco/Nequi/BBVA) — incluso
          varios gastos a la vez — y los convertimos en movimientos listos para guardar.
        </p>

        {error && (
          <div className="mb-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        <textarea
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Ejemplo:\nCafé Juan Valdez 18.500 BBVA\nTaxi terminal 12.000 efectivo\nCompra aprobada TC BBVA por $89.900 en Crepes`}
          className="w-full p-3.5 rounded-2xl bg-[#F5F5F7] text-sm text-[#1D1D1F] placeholder:text-[#8E8E93] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none mb-3"
        />

        <button
          type="button"
          onClick={handleParse}
          disabled={isParsing || !text.trim()}
          className="w-full h-11 rounded-xl bg-[#0071E3] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#0077ED] disabled:opacity-50"
        >
          <Sparkles className="w-4 h-4" />
          {isParsing ? 'Analizando mensajes...' : 'Extraer movimientos'}
        </button>

        {parsedRows.length > 0 && (
          <div className="mt-4 border border-black/[0.06] rounded-2xl overflow-hidden">
            <div className="divide-y divide-black/[0.06] max-h-52 overflow-y-auto">
              {parsedRows.map((row, idx) => (
                <div key={idx} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1D1D1F] truncate">{row.merchant}</p>
                    <p className="text-xs text-[#6E6E73] truncate">
                      {row.category} · {row.account} · {row.date}
                    </p>
                  </div>
                  <span className="font-mono-num text-sm font-semibold text-[#1D1D1F] shrink-0">
                    {row.type === 'income' ? '+' : '-'}
                    {formatMoney(row.amount, currency)}
                  </span>
                </div>
              ))}
            </div>
            <div className="p-3 bg-[#FAFAFC] border-t border-black/[0.06] flex justify-end">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D]"
              >
                <Check className="w-4 h-4" />
                {isSaving ? 'Guardando...' : `Guardar ${parsedRows.length} movimiento(s)`}
              </button>
            </div>
          </div>
        )}

        {/* Optional Meta Cloud API Webhook info */}
        <details className="mt-5 pt-4 border-t border-black/[0.06]">
          <summary className="text-xs font-medium text-[#6E6E73] cursor-pointer hover:text-[#1D1D1F]">
            Opcional: conectar un número propio de WhatsApp Business (avanzado)
          </summary>
          <p className="text-[11px] text-[#6E6E73] mt-2 mb-2 leading-relaxed">
            No necesitas esto para usar la app. Solo si alguna vez creas una app en Meta for
            Developers, usa esta dirección como webhook:
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 px-3 py-2 rounded-xl bg-[#F5F5F7] text-[11px] font-mono text-[#1D1D1F] truncate">
              {webhookUrl}
            </code>
            <button
              type="button"
              onClick={copyWebhook}
              className="px-3 py-2 rounded-xl bg-[#F5F5F7] hover:bg-[#EBEBF0] text-xs font-medium text-[#1D1D1F] inline-flex items-center gap-1 shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        </details>
      </div>
    </div>
  );
};
