// Farver til tavlen. Fladen er altid lys som en rigtig whiteboard, også i mørk tilstand,
// så PNG/PDF og skærm ser ens ud.
import type { SeddelFarve, StregFarve } from '../../worker/app';

export const SEDDEL_FYLD: Record<SeddelFarve, string> = {
  gul: '#fde68a',
  roed: '#fecaca',
  groen: '#bbf7d0',
  blaa: '#bfdbfe',
  lilla: '#ddd6fe',
};

export const STREG_FARVE: Record<StregFarve, string> = {
  sort: '#1f2937',
  roed: '#dc2626',
  blaa: '#2563eb',
  groen: '#16a34a',
};

export const BLAEK = '#1f2937';
export const PIL_FARVE = '#334155';
export const RAMME_KANT = '#64748b';
export const RAMME_FYLD = 'rgba(148, 163, 184, 0.12)';
export const FLADE = '#f8fafc';
export const VALGT = '#2563eb';

/** Farve til en deltagers markør, afledt af forbindelses-id'et (samme id, samme farve). */
export function deltagerFarve(id: string): string {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hue = (h >>> 0) % 360;
  return `hsl(${hue} 75% 42%)`;
}
