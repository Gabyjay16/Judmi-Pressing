import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampScale,
  clampTranslate,
  getTouchDistance,
  getTouchMidpoint,
  zoomAroundPoint,
} from './zoomMath';

test('clampScale enforces min 1x and max 4x bounds', () => {
  assert.equal(clampScale(0.4), 1);
  assert.equal(clampScale(2.5), 2.5);
  assert.equal(clampScale(6.2), 4);
  assert.equal(clampScale(Number.NaN), 1);
});

test('getTouchDistance and getTouchMidpoint compute geometry accurately', () => {
  assert.equal(getTouchDistance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  assert.deepEqual(getTouchMidpoint({ x: 10, y: 20 }, { x: 30, y: 60 }), { x: 20, y: 40 });
});

test('clampTranslate resets to zero at 1x and bounds pan to scaled viewport', () => {
  assert.deepEqual(clampTranslate({ x: 120, y: -90 }, 1, { width: 400, height: 600 }), {
    x: 0,
    y: 0,
  });

  // At 2x on 400x600 container, maxOffset is +/-200 x +/-300
  assert.deepEqual(clampTranslate({ x: 350, y: -450 }, 2, { width: 400, height: 600 }), {
    x: 200,
    y: -300,
  });
});

test('zoomAroundPoint preserves focal point when zooming from 1x to 2x', () => {
  const next = zoomAroundPoint(
    { x: 0, y: 0 },
    1,
    2,
    { x: 50, y: -40 },
    { width: 400, height: 600 }
  );
  assert.deepEqual(next, { x: -50, y: 40 });
});
