// Iteration 2: vis hele tavlen, kopiér-feedback, størrelse fra tastaturet og værktøjslinjen med piletaster.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { boks, flade, hjul, nySeddel, punkt, visTavle, zoomProcent, type Rekt } from '../acceptance/hjaelp';
import { RUM_ID, Relae } from '../acceptance/relae';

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

test('"Kopieret" går tilbage til "Kopiér" efter et par sekunder', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const relae = new Relae();
  await relae.installer(context);
  await page.route('**/api/rum', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: RUM_ID }) }));
  await page.getByTestId('opret-tavle').click();
  const link = page.getByTestId('tavle-link');
  await expect(link).toHaveValue(new RegExp(`#rum=${RUM_ID}$`));
  const kopier = page.getByRole('button', { name: 'Kopiér', exact: true });
  await kopier.click();
  await expect(page.getByRole('button', { name: 'Kopieret', exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Linket er kopieret.' })).toHaveCount(1);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await link.inputValue());
  await expect(kopier).toBeVisible({ timeout: 4_000 });
  await expect(page.getByRole('button', { name: 'Kopieret', exact: true })).toHaveCount(0);
});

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
