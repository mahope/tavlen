// Acceptancetests for Tavlen (SPEC.md). Kører mod statisk dist/ uden Worker: rummets
// POST /api/rum og WebSocket mockes her (relae.ts), så realtid kan testes med to sider.
import { expect, test, type Page } from '@playwright/test';
import { boks, flade, hjul, midte, nySeddel, punkt, traek, visTavle, zoomProcent } from './hjaelp';
import { RUM_ID, Relae } from './relae';

const TOL = 4;

/** Fejler testen, hvis siden henter noget fra en anden vært (forbud: ingen eksterne ressourcer). */
function kunSammeVaert(page: Page): string[] {
  const fremmede: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol === 'data:' || u.protocol === 'blob:') return;
    if (u.host !== new URL(page.url() === 'about:blank' ? r.url() : page.url()).host) fremmede.push(r.url());
  });
  return fremmede;
}

async function mockOpretRum(page: Page, svar: { status: number; id?: string }): Promise<{ kald: number }> {
  const taeller = { kald: 0 };
  await page.route('**/api/rum', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    taeller.kald++;
    if (svar.status !== 200) return route.fulfill({ status: svar.status, body: 'nede' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: svar.id }) });
  });
  return taeller;
}

test.describe('T0-1 opret en tavle med et delbart link', () => {
  test('T0-1: én knap opretter et rum, giver et link med rum-id, og indholdet følger med', async ({ page, context }) => {
    const relae = new Relae();
    await relae.installer(context);
    const opret = await mockOpretRum(page, { status: 200, id: RUM_ID });
    await page.goto('/');
    await visTavle(page);
    await expect(page.getByTestId('forbindelse')).toHaveAttribute('data-status', 'lokal');
    await nySeddel(page, 0.4, 0.4, 'Med ind i rummet');

    await page.getByTestId('opret-tavle').click();
    await expect(page).toHaveURL(new RegExp(`#rum=${RUM_ID}$`));
    expect(opret.kald).toBe(1);
    const link = page.getByTestId('tavle-link');
    await expect(link).toHaveValue(new RegExp(`^https?://[^/]+/.*#rum=${RUM_ID}$`));
    await expect(page.getByTestId('forbindelse')).toHaveAttribute('data-status', 'forbundet', { timeout: 5000 });
    await expect(page.getByTestId('opret-tavle')).toBeHidden();

    await expect
      .poll(() => Object.values(relae.elementer).filter((e) => e.type === 'seddel' && e.tekst === 'Med ind i rummet').length, { timeout: 5000 })
      .toBe(1);

    // En anden browser med linket ser tavlen.
    const anden = await context.newPage();
    await anden.goto(await link.inputValue());
    await visTavle(anden);
    await expect(anden.getByTestId('forbindelse')).toHaveAttribute('data-status', 'forbundet', { timeout: 5000 });
    await expect(anden.getByTestId('seddel').filter({ hasText: 'Med ind i rummet' })).toBeVisible();
  });

  test('T0-1: kan rummet ikke oprettes, vises en fejl, og tavlen virker videre lokalt', async ({ page }) => {
    await mockOpretRum(page, { status: 503 });
    await page.goto('/');
    await visTavle(page);
    await nySeddel(page, 0.4, 0.4, 'Bliver her');
    await page.getByTestId('opret-tavle').click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByTestId('forbindelse')).toHaveAttribute('data-status', 'lokal');
    await expect(page.getByTestId('seddel').filter({ hasText: 'Bliver her' })).toBeVisible();
    expect(page.url()).not.toContain('#rum=');
  });
});

test.describe('T0-2 sedler', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await visTavle(page);
  });

  test('T0-2: tilføj en seddel med tekst, vist som tekst og ikke som HTML', async ({ page }) => {
    const tekst = '<b>fed</b> & <img src=x onerror="window.__xss=1">';
    const seddel = await nySeddel(page, 0.4, 0.4, tekst);
    await expect(seddel).toContainText(tekst);
    await expect(seddel.locator('b, img')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });

  test('T0-2: flyt en seddel med musen', async ({ page }) => {
    const seddel = await nySeddel(page, 0.35, 0.4, 'Flyt mig');
    const foer = await boks(seddel);
    const m = midte(foer);
    await traek(page, m, { x: m.x + 60, y: m.y + 40 });
    await expect.poll(async () => (await boks(seddel)).x - foer.x).toBeGreaterThan(60 - TOL);
    const efter = await boks(seddel);
    expect(Math.abs(efter.x - foer.x - 60)).toBeLessThan(TOL);
    expect(Math.abs(efter.y - foer.y - 40)).toBeLessThan(TOL);
  });

  test('T0-2: ret teksten i en seddel', async ({ page }) => {
    const seddel = await nySeddel(page, 0.4, 0.4, 'Første udkast');
    const m = midte(await boks(seddel));
    await page.mouse.dblclick(m.x, m.y);
    const felt = page.getByTestId('seddel-tekst');
    await expect(felt).toBeVisible();
    await expect(felt).toHaveValue('Første udkast');
    await felt.fill('Rettet tekst');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('seddel-tekst')).toHaveCount(0);
    await expect(page.getByTestId('seddel')).toHaveCount(1);
    await expect(page.getByTestId('seddel')).toContainText('Rettet tekst');
    await expect(page.getByTestId('seddel')).not.toContainText('Første udkast');
  });

  test('T0-2: slet en valgt seddel med Delete', async ({ page }) => {
    const seddel = await nySeddel(page, 0.4, 0.4, 'Slet mig');
    const m = midte(await boks(seddel));
    await page.mouse.click(m.x, m.y);
    await expect(seddel).toHaveAttribute('data-valgt', 'true');
    await page.keyboard.press('Delete');
    await expect(page.getByTestId('seddel')).toHaveCount(0);
  });

  test('T0-2: slet en valgt seddel med knappen (til touch)', async ({ page }) => {
    const seddel = await nySeddel(page, 0.4, 0.4, 'Slet mig med knap');
    const m = midte(await boks(seddel));
    await page.mouse.click(m.x, m.y);
    await expect(seddel).toHaveAttribute('data-valgt', 'true');
    await page.getByTestId('slet').click();
    await expect(page.getByTestId('seddel')).toHaveCount(0);
  });
});

test.describe('T0-3 pile', () => {
  test('T0-3: en pil mellem to sedler følger med, når en seddel flyttes', async ({ page }) => {
    await page.goto('/');
    await visTavle(page);
    const a = await nySeddel(page, 0.3, 0.3, 'Fra');
    const b = await nySeddel(page, 0.7, 0.72, 'Til');
    const idA = await a.getAttribute('data-id');
    const idB = await b.getAttribute('data-id');
    expect(idA).toBeTruthy();
    expect(idB).toBeTruthy();

    await page.getByTestId('vaerktoej-pil').click();
    await traek(page, midte(await boks(a)), midte(await boks(b)));
    const pil = page.getByTestId('pil');
    await expect(pil).toHaveCount(1);
    await expect(pil).toHaveAttribute('data-fra', idA ?? '');
    await expect(pil).toHaveAttribute('data-til', idB ?? '');

    const foer = await boks(pil);
    const mA = midte(await boks(a));
    await traek(page, mA, { x: mA.x - 40, y: mA.y + 60 });
    await expect
      .poll(async () => {
        const efter = await boks(pil);
        return Math.abs(efter.x - foer.x) + Math.abs(efter.y - foer.y) + Math.abs(efter.height - foer.height);
      })
      .toBeGreaterThan(20);
    await expect(pil).toHaveAttribute('data-fra', idA ?? '');

    // Slettes en seddel, forsvinder pilen også.
    const mB = midte(await boks(b));
    await page.mouse.click(mB.x, mB.y);
    await page.keyboard.press('Delete');
    await expect(page.getByTestId('pil')).toHaveCount(0);
    await expect(page.getByTestId('seddel')).toHaveCount(1);
  });
});

test.describe('T0-4 panorér og zoom', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await visTavle(page);
  });

  test('T0-4: træk på tom flade panorerer', async ({ page }) => {
    const seddel = await nySeddel(page, 0.35, 0.35, 'Fast punkt');
    const foer = await boks(seddel);
    const fra = await punkt(page, 0.72, 0.75);
    await traek(page, fra, { x: fra.x - 50, y: fra.y - 40 });
    await expect.poll(async () => foer.x - (await boks(seddel)).x).toBeGreaterThan(50 - TOL);
    const efter = await boks(seddel);
    expect(Math.abs(efter.x - foer.x + 50)).toBeLessThan(TOL);
    expect(Math.abs(efter.y - foer.y + 40)).toBeLessThan(TOL);
    await expect(page.getByTestId('seddel')).toHaveCount(1);
  });

  test('T0-4: mus og touchpad (wheel) panorerer uden grænser', async ({ page }) => {
    const seddel = await nySeddel(page, 0.35, 0.35, 'Fast punkt');
    const foer = await boks(seddel);
    const p = await punkt(page, 0.72, 0.75);
    await hjul(page, p.x, p.y, 30, 100);
    await expect.poll(async () => foer.y - (await boks(seddel)).y).toBeGreaterThan(100 - TOL);
    const efter = await boks(seddel);
    expect(Math.abs(efter.x - foer.x + 30)).toBeLessThan(TOL);
    expect(Math.abs(efter.y - foer.y + 100)).toBeLessThan(TOL);

    // Langt væk og tilbage igen: fladen er uendelig.
    for (let i = 0; i < 25; i++) await hjul(page, p.x, p.y, 4000, -4000);
    await expect.poll(async () => (await seddel.boundingBox())?.x ?? -1e9).toBeLessThan(-50_000);
    for (let i = 0; i < 25; i++) await hjul(page, p.x, p.y, -4000, 4000);
    await expect.poll(async () => Math.abs((await boks(seddel)).x - efter.x)).toBeLessThan(TOL);
    expect(Math.abs((await boks(seddel)).y - efter.y)).toBeLessThan(TOL);
  });

  test('T0-4: touchpad-knib (ctrl+wheel) zoomer omkring markøren', async ({ page }) => {
    const seddel = await nySeddel(page, 0.4, 0.4, 'Zoom her');
    expect(await zoomProcent(page)).toBeCloseTo(100, 0);
    const foer = await boks(seddel);
    const m = midte(foer);
    await hjul(page, m.x, m.y, 0, -50, true);
    await expect.poll(() => zoomProcent(page)).toBeGreaterThan(100);
    const efter = await boks(seddel);
    expect(efter.width).toBeGreaterThan(foer.width * 1.05);
    const me = midte(efter);
    expect(Math.abs(me.x - m.x)).toBeLessThan(TOL);
    expect(Math.abs(me.y - m.y)).toBeLessThan(TOL);

    await hjul(page, m.x, m.y, 0, 120, true);
    await expect.poll(() => zoomProcent(page)).toBeLessThan(100);
    const ud = midte(await boks(seddel));
    expect(Math.abs(ud.x - m.x)).toBeLessThan(TOL);
    expect(Math.abs(ud.y - m.y)).toBeLessThan(TOL);
  });

  test('T0-4: zoom-knapper og grænser for zoom', async ({ page }) => {
    await nySeddel(page, 0.4, 0.4, 'Knapper');
    const start = await zoomProcent(page);
    expect(start).toBeCloseTo(100, 0);
    await page.getByTestId('zoom-ind').click();
    await expect.poll(() => zoomProcent(page)).toBeGreaterThan(start);
    await page.getByTestId('zoom-ud').click();
    await page.getByTestId('zoom-ud').click();
    await expect.poll(() => zoomProcent(page)).toBeLessThan(start);
    for (let i = 0; i < 40; i++) await page.getByTestId('zoom-ud').click();
    await expect.poll(() => zoomProcent(page)).toBeGreaterThanOrEqual(10);
    expect(await zoomProcent(page)).toBeLessThanOrEqual(11);
    for (let i = 0; i < 60; i++) await page.getByTestId('zoom-ind').click();
    await expect.poll(() => zoomProcent(page)).toBeGreaterThanOrEqual(399);
    expect(await zoomProcent(page)).toBeLessThanOrEqual(400);
  });

  test('T0-4: fladen bruger touch-action none, så to fingre styrer tavlen og ikke siden', async ({ page }) => {
    const ta = await page.getByTestId('flade').evaluate((el) => getComputedStyle(el).touchAction);
    expect(ta).toBe('none');
  });
});

test.describe('T0-5 realtid mellem to browsere', () => {
  test('T0-5: oprettelse, flytning og sletning af en seddel ses i den anden browser inden for et sekund', async ({ context }) => {
    const relae = new Relae();
    await relae.installer(context);
    const a = await context.newPage();
    const b = await context.newPage();
    for (const p of [a, b]) {
      await p.goto(`/#rum=${RUM_ID}`);
      await visTavle(p);
      await expect(p.getByTestId('forbindelse')).toHaveAttribute('data-status', 'forbundet', { timeout: 5000 });
    }

    const iA = await nySeddel(a, 0.4, 0.4, 'Hej fra A');
    const iB = b.getByTestId('seddel').filter({ hasText: 'Hej fra A' });
    await expect(iB).toBeVisible({ timeout: 1000 });

    const foerB = await boks(iB);
    const m = midte(await boks(iA));
    await traek(a, m, { x: m.x + 50, y: m.y + 30 });
    await expect.poll(async () => (await boks(iB)).x - foerB.x, { timeout: 1000 }).toBeGreaterThan(50 - TOL);

    // Rettelse
    const m2 = midte(await boks(iA));
    await a.mouse.dblclick(m2.x, m2.y);
    await a.getByTestId('seddel-tekst').fill('Rettet af A');
    await a.keyboard.press('Escape');
    await expect(b.getByTestId('seddel').filter({ hasText: 'Rettet af A' })).toBeVisible({ timeout: 1000 });

    // Og den anden vej.
    await nySeddel(b, 0.7, 0.72, 'Svar fra B');
    await expect(a.getByTestId('seddel').filter({ hasText: 'Svar fra B' })).toBeVisible({ timeout: 1000 });

    const m3 = midte(await boks(a.getByTestId('seddel').filter({ hasText: 'Rettet af A' })));
    await a.mouse.click(m3.x, m3.y);
    await a.keyboard.press('Delete');
    await expect(b.getByTestId('seddel').filter({ hasText: 'Rettet af A' })).toHaveCount(0, { timeout: 1000 });
    await expect(b.getByTestId('seddel')).toHaveCount(1);
  });

  test('T0-5: en pil ses i den anden browser inden for et sekund', async ({ context }) => {
    const relae = new Relae();
    await relae.installer(context);
    const a = await context.newPage();
    const b = await context.newPage();
    for (const p of [a, b]) {
      await p.goto(`/#rum=${RUM_ID}`);
      await visTavle(p);
      await expect(p.getByTestId('forbindelse')).toHaveAttribute('data-status', 'forbundet', { timeout: 5000 });
    }
    const s1 = await nySeddel(a, 0.3, 0.3, 'Et');
    const s2 = await nySeddel(a, 0.7, 0.72, 'To');
    await expect(b.getByTestId('seddel')).toHaveCount(2, { timeout: 1000 });
    await a.getByTestId('vaerktoej-pil').click();
    await traek(a, midte(await boks(s1)), midte(await boks(s2)));
    await expect(a.getByTestId('pil')).toHaveCount(1);
    await expect(b.getByTestId('pil')).toHaveCount(1, { timeout: 1000 });
    await expect(b.getByTestId('pil')).toHaveAttribute('data-fra', (await s1.getAttribute('data-id')) ?? '');
  });
});

test.describe('T0-6 lokalt og forbindelsesstatus', () => {
  test('T0-6: uden backend virker tavlen lokalt og viser det tydeligt', async ({ page, context }) => {
    const fremmede = kunSammeVaert(page);
    await page.goto('/');
    await visTavle(page);
    const status = page.getByTestId('forbindelse');
    await expect(status).toBeVisible();
    await expect(status).toHaveAttribute('data-status', 'lokal');
    await expect(status).toHaveText(/\S/);
    const s = await nySeddel(page, 0.35, 0.4, 'Lokal seddel');
    const m = midte(await boks(s));
    await traek(page, m, { x: m.x + 30, y: m.y + 30 });
    await page.mouse.click(m.x + 30, m.y + 30);
    await page.keyboard.press('Delete');
    await expect(page.getByTestId('seddel')).toHaveCount(0);
    expect(await context.cookies()).toEqual([]);
    expect(fremmede).toEqual([]);
  });

  test('T0-6: med et link, men uden forbindelse, ses det tydeligt, og man kan arbejde videre', async ({ page, context }) => {
    const relae = new Relae();
    relae.afvis = true;
    await relae.installer(context);
    await page.goto(`/#rum=${RUM_ID}`);
    await visTavle(page);
    const status = page.getByTestId('forbindelse');
    await expect(status).toHaveAttribute('data-status', 'afbrudt', { timeout: 5000 });
    await expect(status).toBeVisible();
    await expect(status).toHaveText(/\S/);
    await nySeddel(page, 0.4, 0.4, 'Skrevet uden net');
    await expect(status).toHaveAttribute('data-status', /^(afbrudt|forbinder)$/);
    await expect(page.getByTestId('seddel').filter({ hasText: 'Skrevet uden net' })).toBeVisible();
  });

  test('T0-6: ændringer uden forbindelse sendes, når forbindelsen kommer igen', async ({ context }) => {
    const relae = new Relae();
    await relae.installer(context);
    const a = await context.newPage();
    const b = await context.newPage();
    for (const p of [a, b]) {
      await p.goto(`/#rum=${RUM_ID}`);
      await visTavle(p);
      await expect(p.getByTestId('forbindelse')).toHaveAttribute('data-status', 'forbundet', { timeout: 5000 });
    }
    const forbundetTekst = await a.getByTestId('forbindelse').textContent();

    relae.afvis = true;
    await relae.afbrydAlle();
    await expect(a.getByTestId('forbindelse')).toHaveAttribute('data-status', /^(afbrudt|forbinder)$/, { timeout: 5000 });
    await expect(a.getByTestId('forbindelse')).not.toHaveText(forbundetTekst ?? '');

    await nySeddel(a, 0.4, 0.4, 'Lavet offline');
    await expect(b.getByTestId('seddel').filter({ hasText: 'Lavet offline' })).toHaveCount(0);

    relae.afvis = false;
    await expect(a.getByTestId('forbindelse')).toHaveAttribute('data-status', 'forbundet', { timeout: 20_000 });
    await expect(b.getByTestId('forbindelse')).toHaveAttribute('data-status', 'forbundet', { timeout: 20_000 });
    await expect(b.getByTestId('seddel').filter({ hasText: 'Lavet offline' })).toBeVisible({ timeout: 5000 });
  });
});

test.describe('T0-7 hent som PNG', () => {
  test('T0-7: hele tavlen hentes som et gyldigt PNG-billede', async ({ page }) => {
    const fremmede = kunSammeVaert(page);
    await page.goto('/');
    await visTavle(page);
    await nySeddel(page, 0.4, 0.4, 'På billedet');
    // En seddel langt uden for skærmen skal også med.
    const p = await punkt(page, 0.72, 0.75);
    await hjul(page, p.x, p.y, 3000, 0);
    await nySeddel(page, 0.4, 0.4, 'Langt væk');
    const r = await flade(page);
    expect(r.width).toBeGreaterThan(0);

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('hent-png').click()]);
    expect(download.suggestedFilename()).toMatch(/\.png$/i);
    const stroem = await download.createReadStream();
    const dele: Uint8Array[] = [];
    for await (const del of stroem) dele.push(del as Uint8Array);
    const laengde = dele.reduce((n, d) => n + d.length, 0);
    const bytes = new Uint8Array(laengde);
    let o = 0;
    for (const d of dele) {
      bytes.set(d, o);
      o += d.length;
    }
    expect([...bytes.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const bredde = dv.getUint32(16);
    const hoejde = dv.getUint32(20);
    // To sedler ca. 3000 px fra hinanden: billedet skal være bredere end skærmen.
    expect(bredde).toBeGreaterThan(3000);
    expect(hoejde).toBeGreaterThan(100);
    expect(fremmede).toEqual([]);
  });
});
