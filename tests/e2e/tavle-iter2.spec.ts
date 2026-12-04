// Iteration 2: vis hele tavlen, kopiér-feedback, størrelse fra tastaturet og værktøjslinjen med piletaster.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { boks, flade, hjul, nySeddel, punkt, visTavle, zoomProcent, type Rekt } from '../acceptance/hjaelp';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await visTavle(page);
});

function inden(ydre: Rekt, indre: Rekt): boolean {
  return indre.x >= ydre.x - 1 && indre.y >= ydre.y - 1 && indre.x + indre.width <= ydre.x + ydre.width + 1 && indre.y + indre.height <= ydre.y + ydre.height + 1;
}

async function alleSynlige(page: Page, sedler: Locator[]): Promise<boolean> {
  const f = await flade(page);
  for (const s of sedler) if (!inden(f, await boks(s))) return false;
  return true;
}

test('Vis hele tavlen bringer sedler uden for skærmen tilbage, også med Shift+1', async ({ page }) => {
  const tilpas = page.getByTestId('zoom-tilpas');
  await expect(tilpas).toBeDisabled();
  const a = await nySeddel(page, 0.3, 0.3, 'Venstre');
  const b = await nySeddel(page, 0.7, 0.7, 'Højre');
  await expect(tilpas).toBeEnabled();

  // Zoom langt ind og panorér væk, så ingen af sedlerne er på skærmen.
  for (let i = 0; i < 6; i++) await page.getByTestId('zoom-ind').click();
  const m = await punkt(page, 0.5, 0.5);
  await hjul(page, m.x, m.y, 4_000, 4_000);
  expect(await alleSynlige(page, [a, b])).toBe(false);

  await tilpas.click();
  await expect.poll(() => alleSynlige(page, [a, b])).toBe(true);
  const z = await zoomProcent(page);
  expect(z).toBeGreaterThanOrEqual(10);
  expect(z).toBeLessThanOrEqual(400);

  // Genvejen gør det samme.
  await hjul(page, m.x, m.y, -5_000, 3_000);
  expect(await alleSynlige(page, [a, b])).toBe(false);
  await page.keyboard.press('Shift+Digit1');
  await expect.poll(() => alleSynlige(page, [a, b])).toBe(true);
});
