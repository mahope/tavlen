// Tavlens T1- og T2-funktioner (SPEC.md 3): rammer, pen, PDF, markører, fortryd og genveje.
// Kører mod statisk dist/ uden Worker; rummet mockes med relæet fra acceptancetestene.
import { expect, test, type Page } from '@playwright/test';
import { boks, hjul, midte, nySeddel, punkt, traek, visTavle, zoomProcent } from '../acceptance/hjaelp';
import { RUM_ID, Relae } from '../acceptance/relae';

async function hent(page: Page, testid: string): Promise<{ navn: string; bytes: Uint8Array }> {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId(testid).click()]);
  const dele: Uint8Array[] = [];
  for await (const d of await download.createReadStream()) dele.push(d as Uint8Array);
  const bytes = new Uint8Array(dele.reduce((n, d) => n + d.length, 0));
  let o = 0;
  for (const d of dele) {
    bytes.set(d, o);
    o += d.length;
  }
  return { navn: download.suggestedFilename(), bytes };
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await visTavle(page);
});

test('T1-1: pen tegner en streg i valgt farve og tykkelse, som kan slettes', async ({ page }) => {
  await page.getByTestId('vaerktoej-pen').click();
  await page.getByRole('button', { name: 'Rød' }).click();
  await page.getByRole('button', { name: 'Tykkelse 8' }).click();
  await traek(page, await punkt(page, 0.3, 0.5), await punkt(page, 0.6, 0.6));
  const streg = page.getByTestId('streg');
  await expect(streg).toHaveCount(1);
  await expect(streg.locator('path').last()).toHaveAttribute('stroke-width', '8');
  await expect(streg.locator('path').last()).toHaveAttribute('stroke', '#dc2626');
  await page.getByTestId('vaerktoej-vaelg').click();
  const p = await punkt(page, 0.6, 0.6);
  await page.mouse.click(p.x, p.y);
  await expect(streg).toHaveAttribute('data-valgt', 'true');
  await page.keyboard.press('Delete');
  await expect(page.getByTestId('streg')).toHaveCount(0);
});

test('T1-2: en ramme med titel flytter sedlerne i den med', async ({ page }) => {
  await page.getByTestId('vaerktoej-ramme').click();
  await traek(page, await punkt(page, 0.2, 0.2), await punkt(page, 0.75, 0.75));
  const felt = page.getByTestId('ramme-titel-felt');
  await expect(felt).toBeFocused();
  await felt.fill('<i>Gruppe</i>');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('ramme-titel')).toHaveText('<i>Gruppe</i>');
  const inde = await nySeddel(page, 0.45, 0.5, 'Inde');
  const ude = await nySeddel(page, 0.9, 0.9, 'Ude');
  const foerInde = await boks(inde);
  const foerUde = await boks(ude);
  const titel = midte(await boks(page.getByTestId('ramme-titel')));
  await traek(page, titel, { x: titel.x + 40, y: titel.y + 30 });
  await expect.poll(async () => (await boks(inde)).x - foerInde.x).toBeGreaterThan(36);
  expect(Math.abs((await boks(inde)).y - foerInde.y - 30)).toBeLessThan(4);
  expect((await boks(ude)).x).toBeCloseTo(foerUde.x, 0);
});

test('T1-3: hele tavlen hentes som PDF', async ({ page }) => {
  await nySeddel(page, 0.4, 0.4, 'I PDF');
  const { navn, bytes } = await hent(page, 'hent-pdf');
  expect(navn).toMatch(/\.pdf$/);
  expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
  expect(new TextDecoder('latin1').decode(bytes.slice(-8))).toContain('%%EOF');
});

test('T2-1: fortryd og gentag oprettelse, flytning og sletning', async ({ page }) => {
  const s = await nySeddel(page, 0.4, 0.4, 'Fortryd mig');
  const foer = await boks(s);
  const m = midte(foer);
  await traek(page, m, { x: m.x + 50, y: m.y });
  await expect.poll(async () => (await boks(s)).x - foer.x).toBeGreaterThan(45);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => Math.abs((await boks(s)).x - foer.x)).toBeLessThan(2);
  await page.keyboard.press('Control+Shift+z');
  await expect.poll(async () => (await boks(s)).x - foer.x).toBeGreaterThan(45);
  await page.mouse.click(m.x + 50, m.y);
  await page.keyboard.press('Delete');
  await expect(page.getByTestId('seddel')).toHaveCount(0);
  await page.getByTestId('fortryd').click();
  await expect(page.getByTestId('seddel')).toContainText('Fortryd mig');
  await page.getByTestId('fortryd').click();
  await page.getByTestId('fortryd').click();
  await expect(page.getByTestId('seddel')).toHaveCount(0);
  await page.getByTestId('gentag').click();
  await expect(page.getByTestId('seddel')).toContainText('Fortryd mig');
});

test('T2-2: tastaturgenveje, men ikke mens der skrives', async ({ page }) => {
  await page.keyboard.press('n');
  await expect(page.getByTestId('vaerktoej-seddel')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('a');
  await expect(page.getByTestId('vaerktoej-pil')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('f');
  await expect(page.getByTestId('vaerktoej-ramme')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('p');
  await expect(page.getByTestId('vaerktoej-pen')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('v');
  await expect(page.getByTestId('vaerktoej-vaelg')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('+');
  await expect.poll(() => zoomProcent(page)).toBeGreaterThan(100);
  await page.keyboard.press('0');
  await expect.poll(() => zoomProcent(page)).toBe(100);
  await page.keyboard.press('-');
  await expect.poll(() => zoomProcent(page)).toBeLessThan(100);
  await page.keyboard.press('0');

  await page.keyboard.press('n');
  const p = await punkt(page, 0.4, 0.4);
  await page.mouse.click(p.x, p.y);
  await page.keyboard.type('vnap+0');
  await expect(page.getByTestId('seddel-tekst')).toHaveValue('vnap+0');
  await expect(page.getByTestId('vaerktoej-seddel')).toHaveAttribute('aria-pressed', 'true');
  expect(await zoomProcent(page)).toBe(100);
});

test('T0-4: zoom og panorering er uafhængige af sedlernes valg', async ({ page }) => {
  const s = await nySeddel(page, 0.4, 0.4, 'Ved zoom');
  const p = await punkt(page, 0.5, 0.5);
  await hjul(page, p.x, p.y, 0, -50, true);
  await expect.poll(() => zoomProcent(page)).toBeGreaterThan(105);
  await expect(s).toBeVisible();
});

test('T1-4: andres markører vises i en farve, og antal deltagere', async ({ context }) => {
  const relae = new Relae();
  await relae.installer(context);
  const a = await context.newPage();
  const b = await context.newPage();
  for (const p of [a, b]) {
    await p.goto(`/#rum=${RUM_ID}`);
    await visTavle(p);
    await expect(p.getByTestId('forbindelse')).toHaveAttribute('data-status', 'forbundet', { timeout: 5000 });
  }
  await expect(a.getByTestId('deltagere')).toContainText('2');
  await expect(b.getByTestId('deltagere')).toContainText('2');
  const p = await punkt(a, 0.5, 0.5);
  await a.mouse.move(p.x, p.y);
  await a.mouse.move(p.x + 20, p.y + 20, { steps: 3 });
  const mk = b.getByTestId('markoer');
  await expect(mk).toHaveCount(1, { timeout: 2000 });
  await expect(mk).toHaveAttribute('style', /color: (hsl|rgb)/);
  await a.close();
  await expect(b.getByTestId('deltagere')).toContainText('1', { timeout: 3000 });
  await expect(b.getByTestId('markoer')).toHaveCount(0, { timeout: 7000 });
});

test('T0-2/T0-4: en finger flytter en seddel, to fingre zoomer (touch)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'touch via CDP');
  const s = await nySeddel(page, 0.4, 0.4, 'Fingerflyt');
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, punkter: { x: number; y: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: punkter.map((p, id) => ({ x: p.x, y: p.y, id })) });
  const foer = await boks(s);
  const m = midte(foer);
  await touch('touchStart', [m]);
  for (let i = 1; i <= 6; i++) await touch('touchMove', [{ x: m.x + i * 10, y: m.y + i * 5 }]);
  await touch('touchEnd', []);
  await expect.poll(async () => (await boks(s)).x - foer.x).toBeGreaterThan(55);

  const c = await punkt(page, 0.55, 0.6);
  await touch('touchStart', [{ x: c.x - 40, y: c.y }]);
  await touch('touchStart', [{ x: c.x - 40, y: c.y }, { x: c.x + 40, y: c.y }]);
  for (let i = 1; i <= 6; i++) await touch('touchMove', [{ x: c.x - 40 - i * 8, y: c.y }, { x: c.x + 40 + i * 8, y: c.y }]);
  await touch('touchEnd', []);
  await expect.poll(() => zoomProcent(page)).toBeGreaterThan(180);
  await expect(page.getByTestId('seddel')).toHaveCount(1);
});
