import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateHarvest, irrigationAdvice, ValidationError } from '../src/crops.js';

const field = { crop: 'maize', areaHectares: 2, rainfallMm7d: 10, avgTempC: 20 };

test('irrigation: deficit is demand minus rain, in litres for the area', () => {
  assert.deepEqual(irrigationAdvice(field), {
    crop: 'maize', demandMm: 35, deficitMm: 25, litres: 500_000, irrigate: true,
  });
});

test('irrigation: heat above 25C raises demand by 3% per degree', () => {
  assert.equal(irrigationAdvice({ ...field, avgTempC: 35 }).demandMm, 45.5);
});

test('irrigation: enough rain means no irrigation', () => {
  const r = irrigationAdvice({ ...field, rainfallMm7d: 80 });
  assert.equal(r.irrigate, false);
  assert.equal(r.litres, 0);
});

test('irrigation: crop name is case-insensitive', () => {
  assert.equal(irrigationAdvice({ ...field, crop: ' Maize ' }).crop, 'maize');
});

test('irrigation: rejects unknown crops and bad numbers', () => {
  for (const bad of [
    { crop: 'kale' }, { crop: undefined }, { crop: '__proto__' }, { areaHectares: 0 }, { areaHectares: '2' },
    { rainfallMm7d: -1 }, { avgTempC: 99 }, { avgTempC: NaN },
  ]) {
    assert.throws(() => irrigationAdvice({ ...field, ...bad }), ValidationError, JSON.stringify(bad));
  }
});

test('harvest: adds the crop maturity period to the planting date', () => {
  assert.deepEqual(estimateHarvest('tomato', '2026-03-01'), {
    crop: 'tomato', plantingDate: '2026-03-01', daysToMaturity: 80, harvestDate: '2026-05-20',
  });
});

test('harvest: rejects unknown crops and invalid dates', () => {
  assert.throws(() => estimateHarvest('kale', '2026-03-01'), ValidationError);
  for (const d of ['2026-02-30', '03/01/2026', '', null, '2026-13-01']) {
    assert.throws(() => estimateHarvest('rice', d), ValidationError, String(d));
  }
});
