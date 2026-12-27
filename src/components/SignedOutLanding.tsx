import React from 'react';
import { ShieldCheck, Mail, FileCheck2, MessageCircleHeart } from 'lucide-react';
import { CAT_MOOD_ASSETS } from '../types';

interface Props {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<Props> = ({ onSignIn, isSigningIn, notice }) => {
  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-6 flex items-center justify-between gap-8">
        <span className="font-display text-lg font-bold tracking-tight text-[#1D1D1F] whitespace-nowrap shrink-0">
          Miel Finanzas
        </span>
        <span className="text-xs text-[#6E6E73] whitespace-nowrap shrink-0">
          Privado · Tu cuenta de Google
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 pb-16 pt-4">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: Editorial Value Proposition & Official Google Sign-In */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-black/[0.06] p-8 sm:p-11 flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-[#8A6D46] mb-3">
                Tu salud financiera, sin complicaciones
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#1D1D1F] leading-[1.15] mb-5">
                Ordena tus finanzas desde cero con calma y claridad.
              </h1>
              <p className="text-[15px] text-[#6E6E73] leading-relaxed mb-8 max-w-xl">
                Conecta tu cuenta de Google para empezar limpio, sincronizar facturas y alertas
                bancarias desde Gmail cuando tú quieras, conciliar tus extractos de fin de mes y
                registrar compras hablando o enviando fotos a tu gatica asistente.
              </p>

              <div className="space-y-4 mb-9 border-t border-black/[0.06] pt-6">
                <div className="flex items-start gap-3.5">
                  <Mail className="w-5 h-5 text-[#0071E3] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-[#1D1D1F]">
                      Lectura inteligente de Gmail (solo lectura)
                    </p>
                    <p className="text-xs text-[#6E6E73] mt-0.5">
                      Importa opcionalmente los últimos 2 meses de compras y facturas o sincroniza
                      nuevos correos con tu permiso.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <MessageCircleHeart className="w-5 h-5 text-[#C89B63] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-[#1D1D1F]">
                      Tu gatica crema es tu chat financiero
                    </p>
                    <p className="text-xs text-[#6E6E73] mt-0.5">
                      Envíale comprobantes, notas de voz o texto rápido. Su estado evoluciona según
                      tus hábitos de ahorro y presupuesto.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <FileCheck2 className="w-5 h-5 text-[#16A34A] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-[#1D1D1F]">
                      Conciliación de extractos y pronóstico mensual
                    </p>
                    <p className="text-xs text-[#6E6E73] mt-0.5">
                      Sube tu extracto bancario al cierre de mes para detectar en segundos qué
                      gastos faltaron por registrar.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              {notice && (
                <div className="mb-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs text-[#B91C1C]">
                  {notice}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  className="gsi-material-button"
                >
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="w-5 h-5 shrink-0"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                  <span>{isSigningIn ? 'Conectando...' : 'Sign in with Google'}</span>
                </button>

                <span className="inline-flex items-center gap-1.5 text-xs text-[#6E6E73]">
                  <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                  Tus datos solo los ves tú
                </span>
              </div>
            </div>
          </div>

          {/* Right: Cream Cat Companion Showcase */}
          <div className="lg:col-span-5 bg-[#FAF8F5] rounded-3xl border border-black/[0.06] p-8 flex flex-col items-center justify-center text-center">
            <div className="w-56 h-56 sm:w-64 sm:h-64 rounded-3xl overflow-hidden bg-[#FAF8F5] mb-6 animate-cat-float">
              <img
                src={CAT_MOOD_ASSETS.calm.src}
                alt="Gatica color crema compañera financiera"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <h2 className="font-display text-xl font-bold text-[#1D1D1F] mb-2">
              Conoce a Miel, tu gatica financiera
            </h2>
            <p className="text-sm text-[#6E6E73] leading-relaxed max-w-xs">
              Cambia de expresión según cómo cuidas tu presupuesto: tranquila, saludable, atenta,
              alerta o celebrando tus metas contigo.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
