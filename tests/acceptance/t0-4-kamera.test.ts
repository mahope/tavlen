// T0-4: kameraets matematik for panorering og zoom med mus, touchpad og to fingre.
import { describe, expect, test } from 'vitest';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  knib,
  panorer,
  skaermTilVerden,
  verdenTilSkaerm,
  zoomOmkring,
  type Kamera,
  type Punkt,
} from '../../src/tool/geometri';

const start: Kamera = { x: 0, y: 0, zoom: 1 };
function naer(a: Punkt, b: Punkt, tol = 1e-6) {
  expect(Math.abs(a.x - b.x)).toBeLessThan(tol);
  expect(Math.abs(a.y - b.y)).toBeLessThan(tol);
}

describe('T0-4 uendelig flade med panorering og zoom', () => {
  test('T0-4: skærm = (verden − kamera) · zoom, og tilbage igen', () => {
    const k: Kamera = { x: 100, y: -50, zoom: 2 };
    naer(verdenTilSkaerm(k, { x: 110, y: -40 }), { x: 20, y: 20 });
    naer(skaermTilVerden(k, { x: 20, y: 20 }), { x: 110, y: -40 });
    naer(verdenTilSkaerm(start, { x: 5, y: 6 }), { x: 5, y: 6 });
  });

  test('T0-4: panorering flytter indholdet dx, dy pixels uden grænse', () => {
    let k: Kamera = { x: 0, y: 0, zoom: 0.5 };
    const p = { x: 40, y: 40 };
    const foer = verdenTilSkaerm(k, p);
    k = panorer(k, 30, -70);
    naer(verdenTilSkaerm(k, p), { x: foer.x + 30, y: foer.y - 70 });
    for (let i = 0; i < 1000; i++) k = panorer(k, -5000, 5000);
    expect(Number.isFinite(k.x) && Number.isFinite(k.y)).toBe(true);
    naer(verdenTilSkaerm(k, p), { x: foer.x + 30 + 5_000_000, y: foer.y - 70 - 5_000_000 }, 1e-3);
  });

  test('T0-4: zoom omkring markøren holder punktet under markøren stille', () => {
    const k: Kamera = { x: 37, y: -12, zoom: 1 };
    const mus = { x: 300, y: 200 };
    const verden = skaermTilVerden(k, mus);
    const ind = zoomOmkring(k, 1.5, mus);
    expect(ind.zoom).toBeCloseTo(1.5);
    naer(skaermTilVerden(ind, mus), verden, 1e-6);
    const ud = zoomOmkring(ind, 0.5, mus);
    expect(ud.zoom).toBeCloseTo(0.75);
    naer(skaermTilVerden(ud, mus), verden, 1e-6);
  });

  test('T0-4: zoom holdes mellem 10 % og 400 %', () => {
    expect(MIN_ZOOM).toBeCloseTo(0.1);
    expect(MAX_ZOOM).toBeCloseTo(4);
    let k = start;
    for (let i = 0; i < 50; i++) k = zoomOmkring(k, 2, { x: 10, y: 10 });
    expect(k.zoom).toBeCloseTo(MAX_ZOOM);
    for (let i = 0; i < 50; i++) k = zoomOmkring(k, 0.5, { x: 10, y: 10 });
    expect(k.zoom).toBeCloseTo(MIN_ZOOM);
  });

  test('T0-4: to fingre panorerer og zoomer (knib)', () => {
    const k: Kamera = { x: 10, y: 20, zoom: 1 };
    const foer: [Punkt, Punkt] = [{ x: 100, y: 100 }, { x: 200, y: 100 }];
    const efter: [Punkt, Punkt] = [{ x: 50, y: 150 }, { x: 250, y: 150 }];
    const midtVerden = skaermTilVerden(k, { x: 150, y: 100 });
    const ny = knib(k, foer, efter);
    expect(ny.zoom).toBeCloseTo(2);
    naer(verdenTilSkaerm(ny, midtVerden), { x: 150, y: 150 }, 1e-6);

    // Ren panorering med to fingre (samme afstand).
    const flyt = knib(k, foer, [{ x: 130, y: 90 }, { x: 230, y: 90 }]);
    expect(flyt.zoom).toBeCloseTo(1);
    naer(verdenTilSkaerm(flyt, midtVerden), { x: 180, y: 90 }, 1e-6);
  });
});
