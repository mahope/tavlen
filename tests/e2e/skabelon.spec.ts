// Checks the fixed frame. Kept in every tool; the night's own tests go in tests/acceptance/.
// Klasse B: som skabelon/tests/e2e/skabelon.spec.ts, tilpasset Tavlen.
import { expect, test } from '@playwright/test';

test('rammen har AI-mærke, skifteseddel, privatliv og misbrugsknap', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-shipbymorning-ai]')).toBeVisible();
  const footer = page.locator('[data-shipbymorning-footer]');
  await expect(footer).toContainText('Bygget af Ship by Morning, en AI-fabrik.');
  await expect(footer).toContainText('julekalender med fire låger');
  await expect(footer.getByRole('link', { name: 'Se koden' })).toHaveAttribute('href', /^https:\/\//);
  await expect(footer.getByRole('link', { name: 'Læs hvordan det blev bygget' })).toHaveAttribute('href', /^https:\/\//);
  const report = page.locator('[data-shipbymorning-report]');
  await expect(report).toHaveAttribute('href', /^mailto:/);
  const privacy = page.locator('[data-shipbymorning-privacy]');
  await privacy.locator('summary').click();
  await expect(privacy).toContainText('Ingen cookies');
});

test('sætter ingen cookies og bruger ingen lagring ved indlæsning', async ({ page, context }) => {
  await page.goto('/');
  await page.getByTestId('vaerktoej-seddel').click();
  const f = await page.getByTestId('flade').boundingBox();
  if (!f) throw new Error('ingen flade');
  await page.mouse.click(f.x + f.width / 2, f.y + f.height / 2);
  await page.getByTestId('seddel-tekst').fill('Hej med dig');
  await page.keyboard.press('Escape');
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('sprogskift skifter rammen til engelsk', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('[data-shipbymorning-footer]')).toContainText('Built by Ship by Morning, an AI factory.');
  await expect(page.locator('[data-shipbymorning-footer]')).toContainText('Advent calendar with four doors');
});

test('tavlen virker lokalt uden backend, og deling fejler pænt', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('forbindelse')).toHaveText('Kun i din browser');
  await page.getByTestId('vaerktoej-seddel').click();
  const f = await page.getByTestId('flade').boundingBox();
  if (!f) throw new Error('ingen flade');
  await page.mouse.click(f.x + f.width / 2, f.y + f.height / 2);
  await page.getByTestId('seddel-tekst').fill('Første seddel');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('seddel')).toContainText('Første seddel');
  // Uden Worker (vite preview) kan rummet ikke oprettes; sedlerne bliver.
  await page.getByRole('button', { name: 'Del tavle' }).click();
  await expect(page.getByRole('alert')).toContainText('kunne ikke deles');
  await expect(page.getByTestId('seddel')).toContainText('Første seddel');
});
