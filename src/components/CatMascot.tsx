import React, { useState } from 'react';
import { CAT_MOOD_ASSETS, CatMood } from '../types';

interface Props {
  mood: CatMood;
  catName: string;
  size?: 'sm' | 'md' | 'lg';
  interactive?: boolean;
  onPet?: (reaction: string) => void;
  className?: string;
}

const PET_REACTIONS: Record<CatMood, string[]> = {
  calm: [
    'Miau… todo en calma. ¿Registramos un movimiento juntos?',
    'Ronroneo suave. Empezar ordenado es el mejor hábito.',
    'Aquí estoy cuando quieras revisar tu mes.',
  ],
  thriving: [
    '¡Prrr! Me haces sentir muy orgullosa con ese ahorro.',
    '¡Qué disciplina! Tu yo del futuro te lo va a agradecer.',
    'Tus categorías se ven limpias y saludables.',
  ],
  curious: [
    'Miau… estoy atenta a tus gastos de esta semana.',
    '¿Tienes un recibo o captura? Mándamelo por el chat.',
    'Revisemos qué categoría está subiendo más rápido.',
  ],
  worried: [
    'Miau suave… no pasa nada, ajustemos el presupuesto juntos.',
    'Respira tranquilo, todavía podemos cuidar el resto del mes.',
    'Cuéntame en el chat qué pagos faltan y armamos un plan.',
  ],
  celebrating: [
    '¡Miauuu! ¡Ese paso suma muchísimo a tu tranquilidad!',
    '¡Choca esa patita! Así se construye salud financiera.',
    '¡Excelente trabajo ordenando tus cuentas!',
  ],
};

export const CatMascot: React.FC<Props> = ({
  mood,
  catName,
  size = 'md',
  interactive = true,
  onPet,
  className = '',
}) => {
  const [isPurring, setIsPurring] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [petIndex, setPetIndex] = useState(0);

  const asset = CAT_MOOD_ASSETS[mood] || CAT_MOOD_ASSETS.calm;
  const dims =
    size === 'sm'
      ? 'w-12 h-12 rounded-2xl'
      : size === 'lg'
      ? 'w-36 h-36 sm:w-44 sm:h-44 rounded-3xl'
      : 'w-20 h-20 rounded-2xl';

  const handleClick = () => {
    if (!interactive) return;
    setIsPurring(true);
    const list = PET_REACTIONS[mood] || PET_REACTIONS.calm;
    const msg = list[petIndex % list.length];
    setPetIndex((prev) => prev + 1);
    onPet?.(msg);
    window.setTimeout(() => setIsPurring(false), 540);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={!interactive}
      aria-label={`Acariciar a ${catName}, estado ${asset.label}`}
      className={`relative overflow-hidden bg-[#FAF8F5] border border-black/[0.06] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] transition-transform ${
        interactive ? 'cursor-pointer hover:scale-[1.03] active:scale-[0.98]' : 'cursor-default'
      } ${isPurring ? 'animate-cat-purr' : size === 'lg' ? 'animate-cat-float' : ''} ${dims} ${className}`}
    >
      {!imgError ? (
        <img
          src={asset.src}
          alt={`${catName} — ${asset.label}`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover select-none"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#FAF5EB] text-[#8A6D46] p-2">
          <svg viewBox="0 0 64 64" className="w-10 h-10" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M16 26L14 12L26 20H38L50 12L48 26C52 31 52 42 46 48C41 53 23 53 18 48C12 42 12 31 16 26Z" />
            <circle cx="25" cy="34" r="2.2" fill="currentColor" />
            <circle cx="39" cy="34" r="2.2" fill="currentColor" />
            <path d="M29 41C31 43 33 43 35 41" strokeLinecap="round" />
          </svg>
          <span className="text-[11px] font-semibold mt-1">{catName}</span>
        </div>
      )}
    </button>
  );
};
