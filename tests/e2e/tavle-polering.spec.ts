// Den venlige første oplevelse og håndtaget til at ændre størrelse (iteration 1).
import { expect, test } from '@playwright/test';
import { boks, midte, nySeddel, traek, visTavle } from '../acceptance/hjaelp';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await visTavle(page);
});

test('en tom tavle viser en kort hjælp, der forsvinder med første seddel', async ({ page }) => {
  const hjaelp = page.getByText('Tavlen er tom');
  await expect(hjaelp).toBeVisible();
  // Hjælpen fanger ingen klik: en seddel kan lægges midt i den.
  await page.getByTestId('vaerktoej-seddel').click();
  await expect(hjaelp).toBeHidden();
  await expect(page.getByText('Klik på tavlen for at lægge en seddel.')).toBeVisible();
  await page.getByTestId('vaerktoej-vaelg').click();
  await nySeddel(page, 0.5, 0.5, 'Første');
  await expect(hjaelp).toBeHidden();
  await page.getByTestId('seddel').click();
  await page.keyboard.press('Delete');
  await expect(hjaelp).toBeVisible();
});

test('håndtaget ændrer sedlens størrelse, og fortryd sætter den tilbage', async ({ page }) => {
  const seddel = await nySeddel(page, 0.4, 0.4, 'Stor');
  await seddel.click();
  const haandtag = page.getByTestId('haandtag');
  await expect(haandtag).toBeVisible();
  const foer = await boks(seddel);
  const h = midte(await boks(haandtag));
  await traek(page, h, { x: h.x + 80, y: h.y + 40 });
  await expect.poll(async () => Math.round((await boks(seddel)).width - foer.width)).toBe(80);
  expect(Math.round((await boks(seddel)).height - foer.height)).toBe(40);
  // Positionen er uændret: kun størrelsen.
  expect(Math.round((await boks(seddel)).x)).toBe(Math.round(foer.x));
  await page.getByTestId('fortryd').click();
  await expect.poll(async () => Math.round((await boks(seddel)).width)).toBe(Math.round(foer.width));
});
