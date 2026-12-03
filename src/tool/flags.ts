// Feature-flag (SPEC.md 2.6). Et flag, der er false, skjuler funktionens UI helt.
export const FLAGS = {
  pen: true, // T1-1 frihåndstegning
  rammer: true, // T1-2 rammer
  pdf: true, // T1-3 PDF-eksport
  markoerer: true, // T1-4 andres markører og antal deltagere
  fortryd: true, // T2-1 fortryd/gentag
  genveje: true, // T2-2 tastaturgenveje
} as const;
