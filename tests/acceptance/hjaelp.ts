// Hjælpere til tavlens Playwright-tests (SPEC.md 2.3 og 2.4). Kun @playwright/test importeres.
import { expect, type Locator, type Page } from '@playwright/test';

export interface Rekt {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Ruller tavlen (værktøjslinje, status og flade) til midten af skærmen. */
export async function visTavle(page: Page): Promise<void> {
  const tavle = page.getByTestId('tavle');
  await expect(tavle).toBeVisible();
  await tavle.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
}

/** Den synlige del af fladen i skærmkoordinater. */
export async function flade(page: Page): Promise<Rekt> {
  const f = page.getByTestId('flade');
  await expect(f).toBeVisible();
  const b = await f.boundingBox();
  if (!b) throw new Error('fladen har ingen bounding box');
  const vp = page.viewportSize() ?? { width: 1280, height: 720 };
  const x = Math.max(0, b.x);
  const y = Math.max(0, b.y);
  const width = Math.min(vp.width, b.x + b.width) - x;
  const height = Math.min(vp.height, b.y + b.height) - y;
  return { x, y, width, height };
}

/** Et punkt på fladen, angivet som andel af den synlige del (0..1). */
export async function punkt(page: Page, fx: number, fy: number): Promise<{ x: number; y: number }> {
  const r = await flade(page);
  return { x: r.x + r.width * fx, y: r.y + r.height * fy };
}

export async function boks(l: Locator): Promise<Rekt> {
  const b = await l.boundingBox();
  if (!b) throw new Error('elementet har ingen bounding box');
  return b;
}

export function midte(r: Rekt): { x: number; y: number } {
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

/** Opretter en seddel med værktøjet Seddel ved et punkt (andele af fladen) og skriver teksten. */
export async function nySeddel(page: Page, fx: number, fy: number, tekst: string): Promise<Locator> {
  const foer = await page.getByTestId('seddel').count();
  await page.getByTestId('vaerktoej-seddel').click();
  const p = await punkt(page, fx, fy);
  await page.mouse.click(p.x, p.y);
  const felt = page.getByTestId('seddel-tekst');
  await expect(felt).toBeVisible();
  await expect(felt).toBeFocused();
  await felt.fill(tekst);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('seddel-tekst')).toHaveCount(0);
  await expect(page.getByTestId('seddel')).toHaveCount(foer + 1);
  return page.getByTestId('seddel').filter({ hasText: tekst });
}

/** Trækker med musen i små skridt. */
export async function traek(page: Page, fra: { x: number; y: number }, til: { x: number; y: number }): Promise<void> {
  await page.mouse.move(fra.x, fra.y);
  await page.mouse.down();
  await page.mouse.move(fra.x + (til.x - fra.x) / 2, fra.y + (til.y - fra.y) / 2, { steps: 5 });
  await page.mouse.move(til.x, til.y, { steps: 5 });
  await page.mouse.up();
}

/** Zoom i procent fra test-id'et zoom. */
export async function zoomProcent(page: Page): Promise<number> {
  const t = (await page.getByTestId('zoom').textContent()) ?? '';
  const m = /(\d+(?:[.,]\d+)?)/.exec(t);
  if (!m?.[1]) throw new Error(`kan ikke læse zoom fra "${t}"`);
  return Number(m[1].replace(',', '.'));
}

/** Sender et wheel-event til fladen (som mus, touchpad eller touchpad-knib med ctrlKey). */
export async function hjul(page: Page, x: number, y: number, deltaX: number, deltaY: number, ctrlKey = false): Promise<void> {
  await page.getByTestId('flade').evaluate(
    (el, a) => {
      el.dispatchEvent(
        new WheelEvent('wheel', {
          deltaX: a.deltaX,
          deltaY: a.deltaY,
          deltaMode: 0,
          ctrlKey: a.ctrlKey,
          clientX: a.x,
          clientY: a.y,
          bubbles: true,
          cancelable: true,
          composed: true,
        }),
      );
    },
    { x, y, deltaX, deltaY, ctrlKey },
  );
}
