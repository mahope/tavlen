// To browsere i samme rum mod den rigtige Worker (wrangler dev): en seddel og en pil fra den
// ene dukker op hos den anden, markøren ses, og begge ser, at de er to.
import { expect, test, type Page } from '@playwright/test';

async function nySeddel(p: Page, fx: number, fy: number, tekst: string) {
  await p.getByTestId('tavle').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await p.getByTestId('vaerktoej-seddel').click();
  const f = await p.getByTestId('flade').boundingBox();
  if (!f) throw new Error('ingen flade');
  await p.mouse.click(f.x + f.width * fx, f.y + f.height * fy);
  await p.getByTestId('seddel-tekst').fill(tekst);
  await p.keyboard.press('Escape');
  return p.getByTestId('seddel').filter({ hasText: tekst });
}

test('sedler, pile og markører går fra den ene browser til den anden', async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  await a.goto('/');
  await nySeddel(a, 0.3, 0.3, 'Lokal før deling');
  await a.getByTestId('opret-tavle').click();
  await expect(a.getByTestId('forbindelse')).toHaveAttribute('data-status', 'forbundet');
  const link = await a.getByTestId('tavle-link').inputValue();
  expect(link).toMatch(/#rum=[0-9a-f]{64}$/);

  const b = await (await browser.newContext()).newPage();
  await b.goto(link);
  await expect(b.getByTestId('deltagere')).toContainText('2');
  await expect(a.getByTestId('deltagere')).toContainText('2');
  // Det lokale indhold fulgte med ind i rummet.
  await expect(b.getByTestId('seddel').filter({ hasText: 'Lokal før deling' })).toBeVisible();

  const svar = await nySeddel(b, 0.7, 0.7, 'Hej fra B');
  await expect(a.getByTestId('seddel').filter({ hasText: 'Hej fra B' })).toBeVisible({ timeout: 1000 });

  // Pil fra A's seddel til B's.
  await a.getByTestId('tavle').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await a.getByTestId('vaerktoej-pil').click();
  const fra = await a.getByTestId('seddel').filter({ hasText: 'Lokal før deling' }).boundingBox();
  const til = await a.getByTestId('seddel').filter({ hasText: 'Hej fra B' }).boundingBox();
  if (!fra || !til) throw new Error('ingen sedler');
  await a.mouse.move(fra.x + fra.width / 2, fra.y + fra.height / 2);
  await a.mouse.down();
  await a.mouse.move(til.x + til.width / 2, til.y + til.height / 2, { steps: 8 });
  await a.mouse.up();
  await expect(b.getByTestId('pil')).toHaveCount(1, { timeout: 1000 });

  // Markøren fra A ses hos B.
  await a.mouse.move(fra.x - 30, fra.y + 200, { steps: 4 });
  await expect(b.getByTestId('markoer')).toHaveCount(1, { timeout: 2000 });

  // Sletning hos B fjerner sedlen og pilen hos A.
  const m = await svar.boundingBox();
  if (!m) throw new Error('ingen seddel');
  await b.mouse.click(m.x + m.width / 2, m.y + m.height / 2);
  await b.keyboard.press('Delete');
  await expect(a.getByTestId('seddel').filter({ hasText: 'Hej fra B' })).toHaveCount(0, { timeout: 1000 });
  await expect(a.getByTestId('pil')).toHaveCount(0, { timeout: 1000 });
  await a.screenshot({ path: 'test-results/rum-a.png', fullPage: true });
});
