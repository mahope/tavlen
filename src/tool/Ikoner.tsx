// Små ikoner til værktøjslinjen. Rene SVG-stier, ingen eksterne ressourcer.
import type { ReactNode } from 'react';

function Ikon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

export const IkonVaelg = () => (
  <Ikon>
    <path d="M5 3l14 8-6 1.5L10 19z" />
  </Ikon>
);
export const IkonSeddel = () => (
  <Ikon>
    <path d="M4 4h16v11l-5 5H4z" />
    <path d="M15 20v-5h5" />
  </Ikon>
);
export const IkonPil = () => (
  <Ikon>
    <path d="M4 20L20 4" />
    <path d="M11 4h9v9" />
  </Ikon>
);
export const IkonRamme = () => (
  <Ikon>
    <rect x="3" y="4" width="18" height="16" rx="1" />
    <path d="M3 9h18" />
  </Ikon>
);
export const IkonPen = () => (
  <Ikon>
    <path d="M4 20l1-4L16 5l3 3L8 19z" />
    <path d="M14 7l3 3" />
  </Ikon>
);
export const IkonSlet = () => (
  <Ikon>
    <path d="M4 7h16" />
    <path d="M9 7V4h6v3" />
    <path d="M6 7l1 13h10l1-13" />
  </Ikon>
);
export const IkonFortryd = () => (
  <Ikon>
    <path d="M9 14L4 9l5-5" />
    <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
  </Ikon>
);
export const IkonGentag = () => (
  <Ikon>
    <path d="M15 14l5-5-5-5" />
    <path d="M20 9H10a6 6 0 0 0 0 12h3" />
  </Ikon>
);
export const IkonPlus = () => (
  <Ikon>
    <path d="M12 5v14M5 12h14" />
  </Ikon>
);
export const IkonMinus = () => (
  <Ikon>
    <path d="M5 12h14" />
  </Ikon>
);
/** Fire hjørner om en lille boks: vis hele tavlen. */
export const IkonTilpas = () => (
  <Ikon>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    <rect x="9" y="9" width="6" height="6" rx="1" />
  </Ikon>
);
export const IkonHent =({ tekst }: { tekst: string }) => (
  <span className="flex flex-col items-center gap-px leading-none">
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12" />
      <path d="M7 10l5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
    <span className="text-xs font-semibold">{tekst}</span>
  </span>
);
export const IkonPerson = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0z" />
  </svg>
);
