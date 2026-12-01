// Cálculos sobre o trajeto gravado pelo GPS. Funções puras, sem dependência de React Native,
// para poderem ser testadas com `node --test`.

export type TrackPoint = {
  latitude: number;
  longitude: number;
  altitude: number | null;
  /** Precisão horizontal em metros, quando o GPS informa. */
  accuracy: number | null;
  /** Milissegundos desde a época Unix. */
  timestamp: number;
  /**
   * Trecho da gravação (aumenta a cada "Retomar"). A distância não é somada entre trechos
   * diferentes, para que o que se andou durante a pausa não entre na corrida.
   */
  segment?: number;
};

const sameSegment = (a: TrackPoint, b: TrackPoint) => (a.segment ?? 0) === (b.segment ?? 0);

export type Split = {
  /** Número do quilômetro, começando em 1. O último pode ser parcial. */
  km: number;
  distanceM: number;
  durationS: number;
  /** Segundos por quilômetro. */
  paceSPerKm: number;
  elevationGainM: number;
};

const EARTH_RADIUS_M = 6_371_000;
/** Pontos com precisão pior que isso são descartados. */
export const MAX_ACCURACY_M = 30;
/** Acima de ~43 km/h é quase certamente um salto do GPS, não corrida. */
const MAX_SPEED_MPS = 12;
/** Ignora variações de altitude menores que isso para não somar ruído do GPS. */
const ELEVATION_NOISE_M = 3;

const toRad = (deg: number) => (deg * Math.PI) / 180;

export function haversineM(
  a: Pick<TrackPoint, 'latitude' | 'longitude'>,
  b: Pick<TrackPoint, 'latitude' | 'longitude'>,
): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/** Remove pontos imprecisos, fora de ordem e saltos impossíveis. */
export function cleanTrack(points: TrackPoint[]): TrackPoint[] {
  const out: TrackPoint[] = [];
  for (const p of points) {
    if (p.accuracy != null && p.accuracy > MAX_ACCURACY_M) continue;
    const prev = out[out.length - 1];
    if (prev && p.timestamp <= prev.timestamp) continue;
    if (prev && sameSegment(prev, p)) {
      const dt = (p.timestamp - prev.timestamp) / 1000;
      if (haversineM(prev, p) / dt > MAX_SPEED_MPS) continue;
    }
    out.push(p);
  }
  return out;
}

/** Distância acumulada (m) em cada ponto do trajeto. */
export function cumulativeDistances(points: TrackPoint[]): number[] {
  const acc: number[] = [];
  let total = 0;
  points.forEach((p, i) => {
    if (i > 0 && sameSegment(points[i - 1], p)) total += haversineM(points[i - 1], p);
    acc.push(total);
  });
  return acc;
}

export function totalDistanceM(points: TrackPoint[]): number {
  const acc = cumulativeDistances(points);
  return acc.length ? acc[acc.length - 1] : 0;
}

export function durationS(points: TrackPoint[]): number {
  if (points.length < 2) return 0;
  return (points[points.length - 1].timestamp - points[0].timestamp) / 1000;
}

/** Ganho de altitude com histerese simples para filtrar ruído. */
export function elevationGainM(points: TrackPoint[]): number {
  let gain = 0;
  let ref: number | null = null;
  for (const p of points) {
    if (p.altitude == null) continue;
    if (ref == null) {
      ref = p.altitude;
      continue;
    }
    const diff = p.altitude - ref;
    if (diff >= ELEVATION_NOISE_M) {
      gain += diff;
      ref = p.altitude;
    } else if (diff <= -ELEVATION_NOISE_M) {
      ref = p.altitude;
    }
  }
  return gain;
}

/** Interpola o instante (ms) em que a distância acumulada atinge `target`. */
function timeAtDistance(points: TrackPoint[], acc: number[], target: number): number {
  for (let i = 1; i < acc.length; i++) {
    if (acc[i] >= target) {
      const seg = acc[i] - acc[i - 1];
      const f = seg > 0 ? (target - acc[i - 1]) / seg : 0;
      return points[i - 1].timestamp + f * (points[i].timestamp - points[i - 1].timestamp);
    }
  }
  return points[points.length - 1].timestamp;
}

function altitudeAtDistance(points: TrackPoint[], acc: number[], target: number): number | null {
  for (let i = 1; i < acc.length; i++) {
    if (acc[i] >= target) {
      const a = points[i - 1].altitude;
      const b = points[i].altitude;
      if (a == null || b == null) return b ?? a;
      const seg = acc[i] - acc[i - 1];
      const f = seg > 0 ? (target - acc[i - 1]) / seg : 0;
      return a + f * (b - a);
    }
  }
  return points[points.length - 1]?.altitude ?? null;
}

/** Parciais por quilômetro. O último parcial é incluído se tiver pelo menos 100 m. */
export function kmSplits(points: TrackPoint[]): Split[] {
  if (points.length < 2) return [];
  const acc = cumulativeDistances(points);
  const total = acc[acc.length - 1];
  const splits: Split[] = [];
  for (let start = 0, km = 1; start < total; start += 1000, km++) {
    const end = Math.min(start + 1000, total);
    const dist = end - start;
    if (dist < 100 && splits.length > 0) break;
    const dur = (timeAtDistance(points, acc, end) - timeAtDistance(points, acc, start)) / 1000;
    const altStart = altitudeAtDistance(points, acc, start);
    const altEnd = altitudeAtDistance(points, acc, end);
    splits.push({
      km,
      distanceM: dist,
      durationS: dur,
      paceSPerKm: dist > 0 ? dur / (dist / 1000) : 0,
      elevationGainM: altStart != null && altEnd != null ? Math.max(0, altEnd - altStart) : 0,
    });
  }
  return splits;
}

/**
 * Melhor tempo (s) para cobrir `targetM` em qualquer trecho contínuo da corrida
 * (janela deslizante com interpolação). Retorna null se a corrida for mais curta.
 */
export function bestEffortS(points: TrackPoint[], targetM: number): number | null {
  if (points.length < 2) return null;
  const acc = cumulativeDistances(points);
  if (acc[acc.length - 1] < targetM) return null;
  let best = Infinity;
  let j = 0;
  for (let i = 0; i < points.length; i++) {
    const startDist = acc[i];
    while (j < acc.length && acc[j] - startDist < targetM) j++;
    if (j >= acc.length) break;
    const end = timeAtDistance(points, acc, startDist + targetM);
    best = Math.min(best, (end - points[i].timestamp) / 1000);
  }
  return Number.isFinite(best) ? best : null;
}

export type ActivitySummary = {
  distanceM: number;
  durationS: number;
  avgPaceSPerKm: number | null;
  elevationGainM: number;
  splits: Split[];
  best1kS: number | null;
  best5kS: number | null;
  best10kS: number | null;
};

export function summarize(raw: TrackPoint[]): ActivitySummary {
  const points = cleanTrack(raw);
  const distanceM = totalDistanceM(points);
  const dur = durationS(points);
  return {
    distanceM,
    durationS: dur,
    avgPaceSPerKm: distanceM >= 50 ? dur / (distanceM / 1000) : null,
    elevationGainM: elevationGainM(points),
    splits: kmSplits(points),
    best1kS: bestEffortS(points, 1000),
    best5kS: bestEffortS(points, 5000),
    best10kS: bestEffortS(points, 10000),
  };
}
