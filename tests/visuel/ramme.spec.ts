// Rammen må aldrig gå i stykker: header med AI-mærke, skifteseddel, privatliv og
// misbrugsknap skal se ud som baselines i lys og mørk, på mobil og desktop.
// Builderne må ikke ændre denne fil eller baselines (rammen, se README).
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
});

test('header med AI-mærket', async ({ page }) => {
  await expect(page.locator('header').first()).toHaveScreenshot('header.png');
});

test('skifteseddel med privatliv foldet ud', async ({ page }) => {
  const footer = page.locator('[data-shipbymorning-footer]');
  await footer.locator('[data-shipbymorning-privacy] summary').click();
  await expect(footer).toHaveScreenshot('skifteseddel.png');
});

test('misbrugsknappen har synligt fokus', async ({ page }) => {
  const knap = page.locator('[data-shipbymorning-report]');
  await knap.focus();
  await expect(knap).toHaveScreenshot('misbrugsknap-fokus.png');
});
