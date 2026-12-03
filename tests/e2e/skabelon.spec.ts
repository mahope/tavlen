// Checks the fixed frame. Kept in every tool; the night's own tests go in tests/acceptance/.
// Klasse B (skabelon-b): som skabelon/tests/e2e/skabelon.spec.ts, men med eksemplet med delte sedler.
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
  await page.getByRole('textbox', { name: 'Ny seddel' }).fill('Hej med dig');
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

test('eksempelværktøjet virker lokalt uden backend', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Kun i din browser')).toBeVisible();
  await page.getByRole('textbox', { name: 'Ny seddel' }).fill('Første seddel');
  await page.getByRole('button', { name: 'Tilføj' }).click();
  await expect(page.getByRole('listitem')).toContainText('Første seddel');
  // Uden Worker (vite preview) kan rummet ikke oprettes; sedlerne bliver.
  await page.getByRole('button', { name: 'Del med andre' }).click();
  await expect(page.getByRole('alert')).toContainText('Rummet kunne ikke oprettes');
  await expect(page.getByRole('listitem')).toContainText('Første seddel');
  await page.getByRole('button', { name: 'Fjern sedlen Første seddel' }).click();
  await expect(page.getByText('Ingen sedler endnu.')).toBeVisible();
});
