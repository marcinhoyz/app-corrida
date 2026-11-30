import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration, formatPace } from './format.ts';
import {
  compareMonths,
  evolutionSummary,
  monthlyStats,
  newRecordsIn,
  personalRecords,
  racePredictions,
  riegel,
  type ActivityRow,
} from './reports.ts';

const run = (id: string, date: string, km: number, paceS: number, best5k: number | null = null): ActivityRow => ({
  id,
  started_at: date,
  distance_m: km * 1000,
  duration_s: km * paceS,
  elevation_gain_m: 10,
  best_1k_s: km >= 1 ? paceS - 10 : null,
  best_5k_s: best5k,
  best_10k_s: null,
});

test('formatação de tempo e pace', () => {
  assert.equal(formatDuration(1660), '27:40');
  assert.equal(formatDuration(3725), '1:02:05');
  assert.equal(formatPace(348), '5:48 /km');
  assert.equal(formatPace(null), '–');
});

test('recordes pessoais pegam o menor tempo', () => {
  const acts = [run('a', '2026-10-01T10:00:00', 5, 370, 1850), run('b', '2026-11-02T10:00:00', 5, 340, 1700)];
  const pr = personalRecords(acts);
  assert.equal(pr.find((r) => r.key === 'best_5k_s')!.activityId, 'b');
  assert.deepEqual(newRecordsIn(acts[1], [acts[0]]), ['best_1k_s', 'best_5k_s']);
  assert.deepEqual(newRecordsIn(acts[0], [acts[1]]), []);
});

test('estatísticas mensais e comparação', () => {
  const acts = [
    run('a', '2026-10-05T10:00:00', 5, 370),
    run('b', '2026-10-12T10:00:00', 5, 370),
    run('c', '2026-11-03T10:00:00', 8, 348),
    run('d', '2026-11-10T10:00:00', 8, 348),
  ];
  const months = monthlyStats(acts);
  assert.equal(months[0].month, '2026-11');
  assert.equal(months[0].runs, 2);
  const cmp = compareMonths(acts, new Date(2026, 10, 20));
  assert.ok(Math.abs(cmp.distanceChange! - 0.6) < 1e-9);
  assert.ok(cmp.paceChange! < 0);
  const text = evolutionSummary(cmp);
  assert.match(text, /6,0 km a mais/);
  assert.match(text, /ritmo melhorou/);
  assert.match(text, /volume subiu rápido/);
});

test('resumo sem dados', () => {
  assert.match(evolutionSummary(compareMonths([], new Date(2026, 10, 20))), /Ainda não há corridas/);
});

test('Riegel: 5 km em 27:40 prevê 10 km perto de 57:40', () => {
  const t = riegel(1660, 5000, 10000);
  assert.ok(Math.abs(t - 3459) < 2);
  const pred = racePredictions([{ key: 'best_5k_s', timeS: 1660, activityId: 'x', date: '' }]);
  assert.equal(pred.length, 2);
});
