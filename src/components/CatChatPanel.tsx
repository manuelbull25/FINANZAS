import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Mic,
  MicOff,
  Pencil,
  Send,
  X,
  MessageSquareText,
} from 'lucide-react';
import {
  CAT_MOOD_ASSETS,
  CatMood,
  ChatMessageRecord,
  CurrencyCode,
  ExtractedTransactionDraft,
  formatMoney,
  getTodayIso,
} from '../types';
import { CatMascot } from './CatMascot';

interface Props {
  catName: string;
  currency: CurrencyCode;
  accounts: string[];
  mood: CatMood;
  moodMessage: string;
  messages: ChatMessageRecord[];
  financialSummary: Record<string, unknown>;
  onSendMessage: (userText: string, imageDataUrl?: string) => Promise<{
    reply: string;
    mood: CatMood;
    extractedTransaction: ExtractedTransactionDraft | null;
  }>;
  onSaveExtracted: (tx: ExtractedTransactionDraft) => Promise<void>;
  onEditExtracted: (tx: ExtractedTransactionDraft) => void;
  onOpenWhatsAppTool: () => void;
  initialDraftText?: string;
  onConsumeInitialDraft?: () => void;
}

const QUICK_PROMPTS = [
  'Almuerzo 26.000 con BBVA',
  'Comida Reynera 165.000 débito BBVA',
  '¿Cómo voy con mi presupuesto este mes?',
  'Dame 3 consejos para mejorar mi salud financiera',
];

export const CatChatPanel: React.FC<Props> = ({
  catName,
  currency,
  mood,
  moodMessage,
  messages,
  onSendMessage,
  onSaveExtracted,
  onEditExtracted,
  onOpenWhatsAppTool,
  initialDraftText,
  onConsumeInitialDraft,
}) => {
  const [input, setInput] = useState('');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [petBubble, setPetBubble] = useState<string | null>(null);
  const [pendingTx, setPendingTx] = useState<ExtractedTransactionDraft | null>(null);
  const [isSavingTx, setIsSavingTx] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, pendingTx, isSending]);

  useEffect(() => {
    if (initialDraftText && initialDraftText.trim()) {
      setInput(initialDraftText);
      onConsumeInitialDraft?.();
    }
  }, [initialDraftText, onConsumeInitialDraft]);

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('La imagen es muy pesada. Elige una foto menor a 10 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreview(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const toggleVoice = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setErrorMsg('Tu navegador no soporta dictado por voz. Puedes escribir o subir foto.');
      return;
    }
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    setErrorMsg(null);
    const rec = new SpeechRecognition();
    rec.lang = 'es-CO';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
      setIsListening(false);
    };
    rec.onerror = () => {
      setIsListening(false);
      setErrorMsg('No pude escuchar el audio. Verifica el permiso del micrófono.');
    };
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const submitMessage = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    const img = imagePreview;
    if (!text && !img) return;
    if (isSending) return;

    setIsSending(true);
    setErrorMsg(null);
    setInput('');
    setImagePreview(null);

    try {
      const result = await onSendMessage(
        text || 'Adjunté este comprobante para registrarlo',
        img || undefined
      );
      if (result.extractedTransaction) {
        setPendingTx(result.extractedTransaction);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'No pude responder en este momento. Intenta de nuevo.');
    } finally {
      setIsSending(false);
    }
  };

  const handleConfirmPending = async () => {
    if (!pendingTx || isSavingTx) return;
    setIsSavingTx(true);
    try {
      await onSaveExtracted(pendingTx);
      setPendingTx(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudo guardar el movimiento.');
    } finally {
      setIsSavingTx(false);
    }
  };

  const asset = CAT_MOOD_ASSETS[mood];

  return (
    <div className="bg-white rounded-3xl border border-black/[0.06] flex flex-col h-[calc(100vh-148px)] lg:h-[calc(100vh-116px)] min-h-[520px] overflow-hidden">
      {/* Interactive Cat Header */}
      <div className="px-5 py-4 border-b border-black/[0.06] bg-[#FAF8F5] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <CatMascot
            mood={mood}
            catName={catName}
            size="sm"
            onPet={(reaction) => {
              setPetBubble(reaction);
              window.setTimeout(() => setPetBubble(null), 4200);
            }}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-[#1D1D1F] truncate">
                {catName}
              </h2>
              <span className="text-xs text-[#6E6E73]">·</span>
              <span className={`text-xs font-semibold ${asset.toneClass}`}>
                {asset.label}
              </span>
            </div>
            <p className="text-xs text-[#6E6E73] truncate mt-0.5">
              {petBubble || moodMessage}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenWhatsAppTool}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-black/[0.08] text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <MessageSquareText className="w-3.5 h-3.5 text-[#16A34A]" />
          WhatsApp
        </button>
      </div>

      {/* Chat Stream */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4 bg-white">
        {messages.length === 0 && (
          <div className="flex flex-col items-center text-center py-6 max-w-md mx-auto">
            <CatMascot
              mood={mood}
              catName={catName}
              size="lg"
              onPet={(reaction) => {
                setPetBubble(reaction);
                window.setTimeout(() => setPetBubble(null), 4200);
              }}
              className="mb-4"
            />
            <h3 className="font-display text-lg font-bold text-[#1D1D1F]">
              Hola, soy {catName}
            </h3>
            <p className="text-sm text-[#6E6E73] mt-1.5 leading-relaxed">
              Tócame cuando quieras saludarme. Escríbeme un gasto, dicta por voz o súbeme una foto
              de un comprobante y yo lo registro por ti.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full mt-5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => submitMessage(q)}
                  className="text-left px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] hover:bg-[#EBEBF0] text-xs font-medium text-[#1D1D1F] transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex items-end gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              {!isUser && (
                <CatMascot mood={msg.mood || mood} catName={catName} size="sm" interactive={false} />
              )}
              <div
                className={`max-w-[82%] sm:max-w-[74%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  isUser
                    ? 'bg-[#0071E3] text-white rounded-br-md'
                    : 'bg-[#FAF8F5] text-[#1D1D1F] border border-black/[0.06] rounded-bl-md'
                }`}
              >
                {msg.attachedReceipt && (
                  <p className={`text-[11px] mb-1 ${isUser ? 'text-white/80' : 'text-[#6E6E73]'}`}>
                    Comprobante adjunto
                  </p>
                )}
                <p className="whitespace-pre-wrap">{msg.text}</p>
              </div>
            </div>
          );
        })}

        {isSending && (
          <div className="flex items-center gap-2.5">
            <CatMascot mood="curious" catName={catName} size="sm" interactive={false} />
            <div className="rounded-2xl rounded-bl-md bg-[#FAF8F5] border border-black/[0.06] px-4 py-3 text-xs text-[#6E6E73]">
              {catName} está revisando tus números...
            </div>
          </div>
        )}

        {/* Extracted Transaction Confirmation Card */}
        {pendingTx && (
          <div className="ml-0 sm:ml-14 max-w-md rounded-2xl border border-[#0071E3]/25 bg-[#F5F9FF] p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-[#0071E3]">
                Movimiento detectado · Listo para guardar
              </span>
              <button
                type="button"
                onClick={() => setPendingTx(null)}
                aria-label="Descartar movimiento"
                className="p-1 text-[#6E6E73] hover:text-[#1D1D1F]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-baseline justify-between gap-4 mb-1">
              <p className="font-display text-base font-bold text-[#1D1D1F] truncate">
                {pendingTx.merchant || pendingTx.category}
              </p>
              <p
                className={`font-mono-num text-base font-semibold shrink-0 ${
                  pendingTx.type === 'income' ? 'text-[#16A34A]' : 'text-[#1D1D1F]'
                }`}
              >
                {pendingTx.type === 'income' ? '+' : '-'}
                {formatMoney(pendingTx.amount, currency)}
              </p>
            </div>

            <p className="text-xs text-[#6E6E73] mb-3.5">
              {pendingTx.category} · {pendingTx.account} · {pendingTx.date || getTodayIso()}
              {pendingTx.note ? ` · ${pendingTx.note}` : ''}
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmPending}
                disabled={isSavingTx}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] transition-colors min-h-[40px]"
              >
                <Check className="w-4 h-4" />
                {isSavingTx ? 'Guardando...' : 'Guardar movimiento'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onEditExtracted(pendingTx);
                  setPendingTx(null);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-black/[0.08] text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors min-h-[40px]"
              >
                <Pencil className="w-3.5 h-3.5" />
                Editar
              </button>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="p-3.5 border-t border-black/[0.06] bg-[#FAFAFC]">
        {errorMsg && (
          <div className="mb-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs text-[#B91C1C] flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} aria-label="Cerrar error">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {imagePreview && (
          <div className="mb-2.5 flex items-center gap-3 bg-white rounded-xl border border-black/[0.08] p-2 w-fit">
            <img
              src={imagePreview}
              alt="Vista previa de comprobante"
              className="w-12 h-12 rounded-lg object-cover"
            />
            <div className="pr-1">
              <p className="text-xs font-medium text-[#1D1D1F]">Comprobante listo</p>
              <p className="text-[11px] text-[#6E6E73]">Envíalo para extraer el gasto</p>
            </div>
            <button
              type="button"
              onClick={() => setImagePreview(null)}
              aria-label="Quitar imagen"
              className="p-1.5 rounded-lg text-[#6E6E73] hover:bg-[#F5F5F7]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitMessage();
          }}
          className="flex items-center gap-2"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImagePick}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Subir foto de comprobante o factura"
            aria-label="Subir foto de comprobante"
            className="w-11 h-11 rounded-xl bg-white border border-black/[0.08] flex items-center justify-center text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors shrink-0"
          >
            <Camera className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={toggleVoice}
            title="Dictar gasto por voz"
            aria-label={isListening ? 'Detener dictado' : 'Dictar por voz'}
            className={`w-11 h-11 rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
              isListening
                ? 'bg-[#DC2626] border-[#DC2626] text-white'
                : 'bg-white border-black/[0.08] text-[#1D1D1F] hover:bg-[#F5F5F7]'
            }`}
          >
            {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Escribe un gasto, sube comprobante o pregunta a ${catName}...`}
            className="flex-1 h-11 px-4 rounded-xl bg-white border border-black/[0.08] text-sm text-[#1D1D1F] placeholder:text-[#8E8E93] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/15"
          />

          <button
            type="submit"
            disabled={isSending || (!input.trim() && !imagePreview)}
            aria-label="Enviar mensaje"
            className="w-11 h-11 rounded-xl bg-[#0071E3] text-white flex items-center justify-center hover:bg-[#0077ED] disabled:opacity-45 transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
