// Iteration 3: tavlen på telefon, telefon på langs og stor skærm. Ingen vandret scroll, alle
// værktøjer synlige på én skærm, trykflader på mindst 44 px på touch, og kontekstlinjen dækker
// hverken den valgte seddel eller værktøjerne.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { boks, flade, midte, nySeddel, traek, visTavle, type Rekt } from '../acceptance/hjaelp';
import { RUM_ID, Relae } from '../acceptance/relae';

const KNAPPER = [
  'vaerktoej-vaelg',
  'vaerktoej-seddel',
  'vaerktoej-pil',
  'vaerktoej-ramme',
  'vaerktoej-pen',
  'slet',
  'fortryd',
  'gentag',
  'zoom-ud',
  'zoom',
  'zoom-ind',
  'zoom-tilpas',
  'hent-png',
  'hent-pdf',
];

const VISNINGER = [
  { navn: 'telefon 320 × 568', form: 'telefon', viewport: { width: 320, height: 568 }, touch: true },
  { navn: 'telefon 390 × 844', form: 'telefon', viewport: { width: 390, height: 844 }, touch: true },
  { navn: 'telefon på langs 844 × 390', form: 'langs', viewport: { width: 844, height: 390 }, touch: true },
  { navn: 'skærm 1440 × 900', form: 'bred', viewport: { width: 1440, height: 900 }, touch: false },
] as const;

function overlapper(a: Rekt, b: Rekt): boolean {
  return a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
}

function inden(ydre: Rekt, indre: Rekt): boolean {
  return indre.x >= ydre.x - 0.5 && indre.y >= ydre.y - 0.5 && indre.x + indre.width <= ydre.x + ydre.width + 0.5 && indre.y + indre.height <= ydre.y + ydre.height + 0.5;
}

async function vandretScroll(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

/** Knapper og felter i tavlen, der er mindre end 44 × 44 px (kun de synlige). */
async function smaaTrykflader(page: Page): Promise<string[]> {
  return page.getByTestId('tavle').evaluate((t) =>
    [...t.querySelectorAll<HTMLElement>('button, input, [data-testid="haandtag"]')]
      .filter((el) => el.getClientRects().length > 0)
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width < 43.5 || r.height < 43.5)
      .map(({ el, r }) => `${el.dataset.testid ?? el.getAttribute('aria-label') ?? el.tagName} ${Math.round(r.width)}×${Math.round(r.height)}`),
  );
}

async function alleKnapperPaaSkaermen(page: Page): Promise<void> {
  const vp = page.viewportSize();
  if (!vp) throw new Error('ingen viewport');
  const skaerm = { x: 0, y: 0, width: vp.width, height: vp.height };
  const tavle = await boks(page.getByTestId('tavle'));
  expect(inden(skaerm, tavle), 'tavlen skal kunne ses på én skærm').toBe(true);
  for (const id of KNAPPER) {
    const k = page.getByTestId(id);
    await expect(k, id).toBeVisible();
    expect(inden(tavle, await boks(k)), `${id} ligger i tavlen`).toBe(true);
  }
}

async function delTavlen(page: Page, context: import('@playwright/test').BrowserContext): Promise<void> {
  const relae = new Relae();
  await relae.installer(context);
  await page.route('**/api/rum', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: RUM_ID }) }));
  await page.getByTestId('opret-tavle').click();
  await expect(page.getByTestId('forbindelse')).toHaveAttribute('data-status', 'forbundet', { timeout: 5_000 });
}

/** Lægger sedlen, så dens midte står ved (fx, fy) af den synlige flade, og vælger den. */
async function flytOgVaelg(page: Page, seddel: Locator, fx: number, fy: number): Promise<Rekt> {
  const f = await flade(page);
  await traek(page, midte(await boks(seddel)), { x: f.x + f.width * fx, y: f.y + f.height * fy });
  await expect(seddel).toHaveAttribute('data-valgt', 'true');
  await expect(page.getByTestId('kontekst')).toBeVisible();
  return boks(seddel);
}

for (const v of VISNINGER) {
  test.describe(v.navn, () => {
    test.use({ viewport: v.viewport, hasTouch: v.touch, isMobile: v.touch });

    test.beforeEach(async ({ page }) => {
      await page.goto('/');
      await visTavle(page);
    });

    test('ingen vandret scroll, og tavlen og alle værktøjer kan ses på én skærm, også delt', async ({ page, context }) => {
      expect(await vandretScroll(page)).toBeLessThanOrEqual(0);
      await alleKnapperPaaSkaermen(page);
      if (v.touch) expect(await smaaTrykflader(page)).toEqual([]);

      await nySeddel(page, 0.45, 0.45, 'En seddel med en lidt længere tekst');
      await page.getByTestId('seddel').click();
      expect(await vandretScroll(page)).toBeLessThanOrEqual(0);
      if (v.touch) expect(await smaaTrykflader(page)).toEqual([]);

      await delTavlen(page, context);
      await visTavle(page);
      expect(await vandretScroll(page)).toBeLessThanOrEqual(0);
      await alleKnapperPaaSkaermen(page);
      await expect(page.getByRole('button', { name: 'Kopiér link', exact: true })).toBeVisible();
      if (v.touch) expect(await smaaTrykflader(page)).toEqual([]);
    });

    test('kontekstlinjen dækker hverken den valgte seddel eller værktøjerne', async ({ page }) => {
      const seddel = await nySeddel(page, 0.5, 0.5, 'Flyt mig');
      const grupper = page.locator('.tavle-gruppe');
      // Øverst og nederst på fladen, hvor de svævende værktøjer står på en telefon.
      for (const [fx, fy] of [
        [0.25, 0.12],
        [0.5, 0.82],
        [0.85, 0.5],
      ] as const) {
        const s = await flytOgVaelg(page, seddel, fx, fy);
        const k = await boks(page.getByTestId('kontekst'));
        expect(overlapper(k, s), `kontekstlinjen over sedlen ved ${fx}, ${fy}`).toBe(false);
        expect(inden(await flade(page), k), 'kontekstlinjen er på fladen').toBe(true);
        for (const g of await grupper.all()) expect(overlapper(k, await boks(g)), `kontekstlinjen over værktøjerne ved ${fx}, ${fy}`).toBe(false);
      }
    });

    test('pennens farver dækker ikke værktøjerne, og hjælpen står fri af dem', async ({ page }) => {
      await page.getByTestId('vaerktoej-pen').click();
      const k = await boks(page.getByTestId('kontekst'));
      const hjaelp = await boks(page.locator('.tavle-hint'));
      for (const g of await page.locator('.tavle-gruppe').all()) {
        const gb = await boks(g);
        expect(overlapper(k, gb)).toBe(false);
        expect(overlapper(hjaelp, gb)).toBe(false);
      }
      expect(overlapper(k, hjaelp)).toBe(false);
    });

    if (v.form === 'telefon')
      test('værktøjerne står i bunden af tavlen, hvor tommelfingeren er, og zoom øverst', async ({ page }) => {
        const tavle = await boks(page.getByTestId('tavle'));
        const f = await flade(page);
        for (const id of ['vaerktoej-vaelg', 'vaerktoej-seddel', 'vaerktoej-pen', 'slet', 'fortryd'])
          expect(midte(await boks(page.getByTestId(id))).y, id).toBeGreaterThan(tavle.y + tavle.height * 0.75);
        expect(midte(await boks(page.getByTestId('zoom'))).y).toBeLessThan(f.y + f.height * 0.25);
        // Kun én række over fladen (status og deling): fladen får resten.
        expect(f.height).toBeGreaterThan(tavle.height - 70);
      });

    if (v.form === 'langs')
      test('på langs står værktøjerne lodret i siderne, og fladen får hele højden', async ({ page }) => {
        const vaelg = await boks(page.getByTestId('vaerktoej-vaelg'));
        const pen = await boks(page.getByTestId('vaerktoej-pen'));
        expect(Math.abs(vaelg.x - pen.x)).toBeLessThan(1);
        expect(pen.y).toBeGreaterThan(vaelg.y + 4 * 40);
        const zoomInd = await boks(page.getByTestId('zoom-ind'));
        const zoomUd = await boks(page.getByTestId('zoom-ud'));
        expect(Math.abs(zoomInd.x - zoomUd.x)).toBeLessThan(1);
        const f = await flade(page);
        expect(vaelg.x).toBeLessThan(f.x + f.width * 0.15);
        expect(zoomInd.x).toBeGreaterThan(f.x + f.width * 0.85);
        expect(f.height).toBeGreaterThan(v.viewport.height * 0.9);
      });

    if (v.form === 'bred')
      test('på en stor skærm står værktøjerne samlet på én række midt over en stor flade', async ({ page }) => {
        const tavle = await boks(page.getByTestId('tavle'));
        const linje = await boks(page.getByRole('toolbar'));
        const y = midte(await boks(page.getByTestId('vaerktoej-vaelg'))).y;
        for (const id of KNAPPER) expect(Math.abs(midte(await boks(page.getByTestId(id))).y - y), id).toBeLessThan(1);
        expect(Math.abs(midte(linje).x - midte(tavle).x)).toBeLessThan(2);
        expect(Math.abs(midte(await boks(page.getByTestId('forbindelse'))).y - y)).toBeLessThan(2);
        expect(Math.abs(midte(await boks(page.getByTestId('opret-tavle'))).y - y)).toBeLessThan(2);
        const f = await flade(page);
        expect(tavle.width).toBeGreaterThan(v.viewport.width * 0.9);
        expect(f.height).toBeGreaterThan(v.viewport.height * 0.8);
      });

    if (v.touch)
      test('hjælpen på touch viser ingen tastegenveje, og tekstfelter har mindst 16 px skrift', async ({ page, context }) => {
        await expect(page.getByText('Tavlen er tom')).toBeVisible();
        await expect(page.getByText('Vælg Seddel, og tryk på tavlen for at skrive.')).toBeVisible();
        await expect(page.locator('[data-testid="flade"] kbd:visible')).toHaveCount(0);
        await page.getByTestId('vaerktoej-seddel').tap();
        await expect(page.getByText('Tryk på tavlen for at lægge en seddel.')).toBeVisible();
        await expect(page.getByText('Klik på tavlen for at lægge en seddel.')).toBeHidden();
        const f = await flade(page);
        await page.touchscreen.tap(f.x + f.width * 0.5, f.y + f.height * 0.7);
        const felt = page.getByTestId('seddel-tekst');
        await expect(felt).toBeFocused();
        expect(parseFloat(await felt.evaluate((el) => getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
        // Før tastaturet kommer, er sedlen flyttet op i den øverste del af fladen.
        const sb = await boks(page.getByTestId('seddel'));
        expect(sb.y + sb.height).toBeLessThan(f.y + f.height * 0.5);
        await felt.fill('Hej');
        await page.keyboard.press('Escape');
        await delTavlen(page, context);
        const link = page.getByTestId('tavle-link');
        expect(parseFloat(await link.evaluate((el) => getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
      });
  });
}

test.describe('skærm uden touch', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('hjælpen viser tastegenvejene N og A', async ({ page }) => {
    await page.goto('/');
    await visTavle(page);
    await expect(page.locator('[data-testid="flade"] kbd:visible')).toHaveCount(2);
    await expect(page.getByText('Vælg Seddel, og klik på tavlen for at skrive.')).toBeVisible();
  });
});
