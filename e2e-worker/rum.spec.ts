// To browsere i samme rum mod den rigtige Worker (wrangler dev): en seddel fra den ene
// dukker op hos den anden, og begge ser, at de er to.
import { expect, test } from '@playwright/test';

test('en seddel går fra den ene browser til den anden', async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  await a.goto('/');
  await a.getByRole('textbox', { name: 'Ny seddel' }).fill('Lokal før deling');
  await a.getByRole('button', { name: 'Tilføj' }).click();
  await a.getByRole('button', { name: 'Del med andre' }).click();
  await expect(a.getByText('Forbundet')).toBeVisible();
  const link = await a.getByRole('textbox', { name: 'Link til rummet' }).inputValue();
  expect(link).toMatch(/#rum=[0-9a-f]{64}$/);

  const b = await (await browser.newContext()).newPage();
  await b.goto(link);
  await expect(b.getByText('2 i rummet')).toBeVisible();
  await expect(a.getByText('2 i rummet')).toBeVisible();
  // Det lokale indhold fulgte med ind i rummet.
  await expect(b.getByRole('listitem')).toContainText('Lokal før deling');

  await b.getByRole('textbox', { name: 'Ny seddel' }).fill('Hej fra B');
  await b.getByRole('button', { name: 'Tilføj' }).click();
  await expect(a.getByRole('listitem').filter({ hasText: 'Hej fra B' })).toBeVisible();

  await a.getByRole('button', { name: 'Fjern sedlen Hej fra B' }).click();
  await expect(b.getByRole('listitem').filter({ hasText: 'Hej fra B' })).toHaveCount(0);
  await a.screenshot({ path: 'test-results/rum-a.png', fullPage: true });
});
