// Iteration 2: vis hele tavlen, kopiér-feedback, størrelse fra tastaturet og værktøjslinjen med piletaster.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { boks, flade, hjul, nySeddel, punkt, traek, visTavle, zoomProcent, type Rekt } from '../acceptance/hjaelp';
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

test('"Kopieret" går tilbage til "Kopiér link" efter et par sekunder', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const relae = new Relae();
  await relae.installer(context);
  await page.route('**/api/rum', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: RUM_ID }) }));
  await page.getByTestId('opret-tavle').click();
  const link = page.getByTestId('tavle-link');
  await expect(link).toHaveValue(new RegExp(`#rum=${RUM_ID}$`));
  const kopier = page.getByRole('button', { name: 'Kopiér link', exact: true });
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

test('Shift+Alt+piletaster ændrer en fokuseret seddels størrelse, og Ctrl+Z fortryder', async ({ page }) => {
  const seddel = await nySeddel(page, 0.4, 0.4, 'Vokser');
  await seddel.focus();
  await expect(seddel).toHaveAttribute('data-valgt', 'true');
  const foer = await boks(seddel);
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+Alt+ArrowRight');
  await page.keyboard.press('Shift+Alt+ArrowDown');
  await page.keyboard.press('Shift+Alt+ArrowDown');
  await expect.poll(async () => Math.round((await boks(seddel)).width - foer.width)).toBe(30);
  const efter = await boks(seddel);
  expect(Math.round(efter.height - foer.height)).toBe(20);
  // Kun størrelsen: øverste venstre hjørne står stille.
  expect(Math.round(efter.x)).toBe(Math.round(foer.x));
  expect(Math.round(efter.y)).toBe(Math.round(foer.y));
  await expect(page.getByRole('status').filter({ hasText: 'Størrelse 190 × 140' })).toHaveCount(1);
  // Mindre end 40 går ikke.
  for (let i = 0; i < 20; i++) await page.keyboard.press('Shift+Alt+ArrowLeft');
  await expect.poll(async () => Math.round((await boks(seddel)).width)).toBe(40);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => Math.round((await boks(seddel)).width)).toBe(50);
});

test('en ramme kan nås med Tab, flyttes med sine sedler og ændre størrelse fra tastaturet', async ({ page }) => {
  await page.getByTestId('vaerktoej-ramme').click();
  await traek(page, await punkt(page, 0.2, 0.2), await punkt(page, 0.7, 0.75));
  await page.getByTestId('ramme-titel-felt').fill('Plan');
  await page.keyboard.press('Enter');
  const greb = page.getByRole('button', { name: 'Ramme: Plan' });
  await expect(greb).toBeFocused();
  const ramme = page.getByTestId('ramme');
  const inde = await nySeddel(page, 0.4, 0.5, 'Inde');
  const foerRamme = await boks(ramme);
  const foerInde = await boks(inde);

  await greb.focus();
  await expect(ramme).toHaveAttribute('data-valgt', 'true');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  await expect.poll(async () => Math.round((await boks(inde)).x - foerInde.x)).toBe(10);
  expect(Math.round((await boks(inde)).y - foerInde.y)).toBe(50);
  expect(Math.round((await boks(ramme)).x - foerRamme.x)).toBe(10);

  await page.keyboard.press('Shift+Alt+ArrowRight');
  await expect.poll(async () => Math.round((await boks(ramme)).width - foerRamme.width)).toBe(10);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => Math.round((await boks(ramme)).width)).toBe(Math.round(foerRamme.width));

  // Enter retter titlen, og fokus kommer tilbage til rammen bagefter.
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('ramme-titel-felt')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(greb).toBeFocused();
  await page.keyboard.press('Delete');
  await expect(ramme).toHaveCount(0);
});

test('værktøjslinjen er ét Tab-stop med piletaster, Home og End', async ({ page }) => {
  const linje = page.getByRole('toolbar');
  const tabStop = linje.locator('button[tabindex="0"]');
  // Uden fokus er Tab-stoppet det valgte værktøj.
  await expect(tabStop).toHaveCount(1);
  await expect(tabStop).toHaveAttribute('data-testid', 'vaerktoej-vaelg');

  await page.getByTestId('vaerktoej-vaelg').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('vaerktoej-seddel')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  // Rundt: fra første til sidste aktive knap.
  await expect(page.getByTestId('hent-pdf')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(page.getByTestId('vaerktoej-vaelg')).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.getByTestId('hent-pdf')).toBeFocused();
  // Inaktive knapper springes over: Slet, fortryd og gentag er inaktive på en tom tavle.
  await page.getByTestId('vaerktoej-pen').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('zoom-ud')).toBeFocused();

  // Tab forlader linjen, og Shift+Tab kommer tilbage til den sidst brugte knap.
  await page.keyboard.press('Tab');
  expect(await linje.evaluate((el) => el.contains(document.activeElement))).toBe(false);
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByTestId('zoom-ud')).toBeFocused();
  await expect(tabStop).toHaveCount(1);
});

test.describe('mobil (390 × 844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('en delt tavle har status, deltagere og Kopiér link på én række', async ({ page, context }) => {
    const relae = new Relae();
    await relae.installer(context);
    await page.route('**/api/rum', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: RUM_ID }) }));
    await page.goto('/');
    await visTavle(page);
    await page.getByTestId('opret-tavle').click();
    await expect(page.getByTestId('forbindelse')).toHaveAttribute('data-status', 'forbundet', { timeout: 5_000 });
    const link = page.getByTestId('tavle-link');
    await expect(link).toHaveValue(new RegExp(`#rum=${RUM_ID}$`));
    await expect(link).toBeHidden();
    const kopier = page.getByRole('button', { name: 'Kopiér link', exact: true });
    const midt = async (l: typeof kopier) => { const b = await boks(l); return b.y + b.height / 2; };
    const y = await midt(page.getByTestId('forbindelse'));
    expect(Math.abs((await midt(kopier)) - y)).toBeLessThan(2);
    expect(Math.abs((await midt(page.getByTestId('deltagere'))) - y)).toBeLessThan(2);
    // Værktøjslinjen ligger lige under: rækken er ikke brudt.
    expect((await boks(page.getByRole('toolbar'))).y - y).toBeLessThan(40);
  });

  test('uden udklipsholder kommer linkfeltet frem med fokus, så det kan kopieres i hånden', async ({ page, context }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    const relae = new Relae();
    await relae.installer(context);
    await page.route('**/api/rum', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: RUM_ID }) }));
    await page.goto('/');
    await visTavle(page);
    await page.getByTestId('opret-tavle').click();
    const link = page.getByTestId('tavle-link');
    await expect(link).toBeHidden();
    await page.getByRole('button', { name: 'Kopiér link', exact: true }).click();
    await expect(link).toBeVisible();
    await expect(link).toBeFocused();
  });
});

test('PNG-eksportens sedler har papir-look: blød skygge under og limkant øverst', async ({ page }) => {
  await nySeddel(page, 0.5, 0.5, 'x');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('hent-png').click()]);
  const dele: Buffer[] = [];
  for await (const d of await download.createReadStream()) dele.push(d as Buffer);
  const base64 = Buffer.concat(dele).toString('base64');
  // Billedet afkodes i browseren; én seddel på 160 × 120 ligger 40 px (margen) inde.
  const px = await page.evaluate(async (b64) => {
    // Uden fetch: sidens CSP tillader ikke data:-URL'er i connect-src.
    const bytes = Uint8Array.from(atob(b64), (t) => t.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('intet canvas');
    ctx.drawImage(bmp, 0, 0);
    const lys = (x: number, y: number) => {
      const d = ctx.getImageData(x, y, 1, 1).data;
      return (d[0] ?? 0) + (d[1] ?? 0) + (d[2] ?? 0);
    };
    return { str: [bmp.width, bmp.height], baggrund: lys(100, 2), underSeddel: lys(100, 166), top: lys(190, 41), midt: lys(190, 100) };
  }, base64);
  expect(px.str).toEqual([240, 200]);
  // Skyggen rækker et stykke ned under sedlen.
  expect(px.underSeddel).toBeLessThan(px.baggrund - 6);
  // Limkanten gør toppen af sedlen en anelse mørkere end midten.
  expect(px.top).toBeLessThan(px.midt - 6);
});
