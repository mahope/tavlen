// Eksempelværktøj til klasse B: fælles sedler, som flere kan skrive i samtidig. Builderne
// erstatter alt i src/tool/ (eksporten Tool skal blive) og reglerne i worker/app.ts.
// useRum() fra rammen giver elementer, status og deling; værktøjet virker også lokalt.
import { useId, useState } from 'react';
import { useLang } from '../shipbymorning/Frame';
import { useRum, type RumStatus } from '../shipbymorning/rum';
import type { Seddel } from '../../worker/app';

const text = {
  da: {
    label: 'Ny seddel',
    add: 'Tilføj',
    remove: (t: string) => `Fjern sedlen ${t}`,
    empty: 'Ingen sedler endnu.',
    share: 'Del med andre',
    sharing: 'Opretter rum …',
    shareFailed: 'Rummet kunne ikke oprettes. Sedlerne er stadig her.',
    link: 'Link til rummet',
    copy: 'Kopiér link',
    copied: 'Kopieret',
    people: (n: number) => (n === 1 ? '1 i rummet' : `${n} i rummet`),
    status: { lokal: 'Kun i din browser', forbinder: 'Forbinder …', forbundet: 'Forbundet', afbrudt: 'Afbrudt, prøver igen …', fuldt: 'Rummet er fuldt' } satisfies Record<RumStatus, string>,
  },
  en: {
    label: 'New note',
    add: 'Add',
    remove: (t: string) => `Remove the note ${t}`,
    empty: 'No notes yet.',
    share: 'Share with others',
    sharing: 'Creating room …',
    shareFailed: 'The room could not be created. Your notes are still here.',
    link: 'Link to the room',
    copy: 'Copy link',
    copied: 'Copied',
    people: (n: number) => (n === 1 ? '1 in the room' : `${n} in the room`),
    status: { lokal: 'Only in your browser', forbinder: 'Connecting …', forbundet: 'Connected', afbrudt: 'Disconnected, retrying …', fuldt: 'The room is full' } satisfies Record<RumStatus, string>,
  },
};

function nytId(): string {
  const b = new Uint8Array(9);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 16);
}

const FARVE_KLASSE: Record<Seddel['farve'], string> = {
  gul: 'border-l-lamp',
  blaa: 'border-l-ink',
  groen: 'border-l-muted',
};

export function Tool() {
  const { lang } = useLang();
  const s = text[lang];
  const id = useId();
  const rum = useRum<Seddel & { [k: string]: string }>();
  const [ny, setNy] = useState('');
  const [deler, setDeler] = useState<'nej' | 'ja' | 'fejl'>('nej');
  const [kopieret, setKopieret] = useState(false);

  const sedler = Object.entries(rum.elementer);

  async function del() {
    setDeler('ja');
    try {
      await rum.del();
      setDeler('nej');
    } catch {
      setDeler('fejl');
    }
  }

  return (
    <section aria-labelledby={`${id}-label`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          {s.status[rum.status]}
          {rum.id && rum.status === 'forbundet' ? ` · ${s.people(rum.antal)}` : ''}
        </p>
        {!rum.id && (
          <button
            type="button"
            onClick={() => void del()}
            disabled={deler === 'ja'}
            className="min-h-11 rounded-md border border-line px-4 text-sm font-medium text-ink hover:bg-surface disabled:opacity-50"
          >
            {deler === 'ja' ? s.sharing : s.share}
          </button>
        )}
      </div>
      {deler === 'fejl' && (
        <p role="alert" className="mt-2 text-sm text-ink">
          {s.shareFailed}
        </p>
      )}
      {rum.link && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label htmlFor={`${id}-link`} className="text-sm text-muted">
            {s.link}
          </label>
          <input id={`${id}-link`} readOnly value={rum.link} className="min-w-0 flex-1 rounded-md border border-line bg-field px-3 py-2 text-sm text-ink" />
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(rum.link ?? '').then(() => setKopieret(true));
            }}
            className="min-h-11 rounded-md px-3 text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            {kopieret ? s.copied : s.copy}
          </button>
        </div>
      )}

      <form
        className="mt-6 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const t = ny.trim().slice(0, 500);
          if (!t) return;
          rum.saet(nytId(), { type: 'seddel', tekst: t, farve: 'gul' });
          setNy('');
        }}
      >
        <label id={`${id}-label`} htmlFor={`${id}-input`} className="sr-only">
          {s.label}
        </label>
        <input
          id={`${id}-input`}
          value={ny}
          maxLength={500}
          onChange={(e) => setNy(e.target.value)}
          placeholder={s.label}
          className="min-w-0 flex-1 rounded-md border border-line bg-field px-4 py-3 text-base text-ink placeholder:text-muted focus-visible:border-ink"
        />
        <button type="submit" className="min-h-11 rounded-md bg-ink px-4 font-medium text-paper">
          {s.add}
        </button>
      </form>

      {sedler.length === 0 ? (
        <p className="mt-6 text-muted">{s.empty}</p>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {sedler.map(([eid, el]) => (
            <li key={eid} className={`flex items-start justify-between gap-3 rounded-md border border-line border-l-4 bg-surface px-4 py-3 ${FARVE_KLASSE[el.farve]}`}>
              <p className="break-words text-ink">{el.tekst}</p>
              <button type="button" aria-label={s.remove(el.tekst)} onClick={() => rum.slet(eid)} className="min-h-11 min-w-11 rounded-md text-muted hover:text-ink">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
