import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestEffortS, cleanTrack, elevationGainM, haversineM, kmSplits, summarize, type TrackPoint } from './geo.ts';

// ~1 grau de latitude = 111 195 m. Gera um trajeto em linha reta para o norte.
const M_PER_DEG = 111_195;

function straightRun(segments: { meters: number; paceSPerKm: number }[], stepM = 10): TrackPoint[] {
  const pts: TrackPoint[] = [];
  let lat = -23.55;
  let t = 1_700_000_000_000;
  pts.push({ latitude: lat, longitude: -46.63, altitude: 760, accuracy: 5, timestamp: t });
  for (const seg of segments) {
    for (let d = 0; d < seg.meters; d += stepM) {
      lat += stepM / M_PER_DEG;
      t += (stepM / 1000) * seg.paceSPerKm * 1000;
      pts.push({ latitude: lat, longitude: -46.63, altitude: 760, accuracy: 5, timestamp: t });
    }
  }
  return pts;
}

test('haversine mede 1 km ao longo do meridiano', () => {
  const d = haversineM({ latitude: 0, longitude: 0 }, { latitude: 1000 / M_PER_DEG, longitude: 0 });
  assert.ok(Math.abs(d - 1000) < 1);
});

test('cleanTrack descarta pontos imprecisos e saltos', () => {
  const pts = straightRun([{ meters: 100, paceSPerKm: 300 }]);
  const bad = [...pts];
  bad.splice(3, 0, { ...pts[3], accuracy: 80 });
  bad.splice(6, 0, { ...pts[5], latitude: pts[5].latitude + 0.01, timestamp: pts[5].timestamp + 500 });
  assert.equal(cleanTrack(bad).length, pts.length);
});

test('parciais por km com ritmos diferentes', () => {
  const pts = straightRun([
    { meters: 1000, paceSPerKm: 360 },
    { meters: 1000, paceSPerKm: 300 },
    { meters: 500, paceSPerKm: 300 },
  ]);
  const s = kmSplits(pts);
  assert.equal(s.length, 3);
  assert.ok(Math.abs(s[0].paceSPerKm - 360) < 1);
  assert.ok(Math.abs(s[1].paceSPerKm - 300) < 1);
  assert.ok(Math.abs(s[2].distanceM - 500) < 2);
});

test('melhor esforço encontra o trecho mais rápido no meio da corrida', () => {
  const pts = straightRun([
    { meters: 2000, paceSPerKm: 400 },
    { meters: 1000, paceSPerKm: 250 },
    { meters: 2000, paceSPerKm: 400 },
  ]);
  const best = bestEffortS(pts, 1000)!;
  assert.ok(Math.abs(best - 250) < 1, `esperado ~250, veio ${best}`);
  assert.equal(bestEffortS(pts, 10_000), null);
});

test('ganho de altitude ignora ruído pequeno', () => {
  const base = straightRun([{ meters: 100, paceSPerKm: 300 }]);
  const noisy = base.map((p, i) => ({ ...p, altitude: 760 + (i % 2) }));
  assert.equal(elevationGainM(noisy), 0);
  const hill = base.map((p, i) => ({ ...p, altitude: 760 + i }));
  assert.ok(elevationGainM(hill) >= 9);
});

test('summarize calcula 5 km a 6:00/km', () => {
  const sum = summarize(straightRun([{ meters: 5010, paceSPerKm: 360 }]));
  assert.ok(Math.abs(sum.distanceM - 5010) < 5);
  assert.ok(Math.abs(sum.avgPaceSPerKm! - 360) < 1);
  assert.ok(Math.abs(sum.best5kS! - 1800) < 3);
  assert.equal(sum.best10kS, null);
  assert.equal(sum.splits.length, 5); // os 10 m finais não viram parcial
});

test('distância andada durante a pausa não entra na corrida', () => {
  const before = straightRun([{ meters: 1000, paceSPerKm: 300 }]);
  const last = before[before.length - 1];
  // Durante a pausa a pessoa andou 300 m. Os pontos depois do "Retomar" vêm em outro trecho,
  // com o tempo da pausa já descontado (como o recorder faz).
  const after = straightRun([{ meters: 1000, paceSPerKm: 300 }]).map((p) => ({
    ...p,
    latitude: p.latitude + (last.latitude - before[0].latitude) + 300 / M_PER_DEG,
    timestamp: p.timestamp + (last.timestamp - before[0].timestamp) + 2000,
    segment: 1,
  }));
  const s = summarize([...before, ...after]);
  assert.ok(Math.abs(s.distanceM - 2000) < 5, `distância ${s.distanceM}`);
  assert.equal(cleanTrack([...before, ...after]).length, before.length + after.length);
  assert.ok(Math.abs((s.avgPaceSPerKm ?? 0) - 300) < 3, `pace ${s.avgPaceSPerKm}`);
});
