// Relatórios de evolução: recordes, comparação mês a mês, previsão de prova e resumo em texto.
// Funções puras sobre a lista de atividades vinda do Supabase.

import { formatDistance, formatDuration, formatPace, formatPercent } from './format.ts';

export type ActivityRow = {
  id: string;
  started_at: string;
  distance_m: number;
  duration_s: number;
  elevation_gain_m: number;
  best_1k_s: number | null;
  best_5k_s: number | null;
  best_10k_s: number | null;
};

export type RecordKey = 'best_1k_s' | 'best_5k_s' | 'best_10k_s';
export const RECORD_LABELS: Record<RecordKey, string> = {
  best_1k_s: '1 km',
  best_5k_s: '5 km',
  best_10k_s: '10 km',
};

export type PersonalRecord = { key: RecordKey; timeS: number; activityId: string; date: string };

export function personalRecords(activities: ActivityRow[]): PersonalRecord[] {
  const out: PersonalRecord[] = [];
  for (const key of Object.keys(RECORD_LABELS) as RecordKey[]) {
    let best: PersonalRecord | null = null;
    for (const a of activities) {
      const t = a[key];
      if (t != null && (best == null || t < best.timeS)) {
        best = { key, timeS: t, activityId: a.id, date: a.started_at };
      }
    }
    if (best) out.push(best);
  }
  return out;
}

/** Recordes que `activity` bateu em relação às atividades anteriores a ela. */
export function newRecordsIn(activity: ActivityRow, previous: ActivityRow[]): RecordKey[] {
  const prevBest = personalRecords(previous.filter((a) => a.id !== activity.id));
  return (Object.keys(RECORD_LABELS) as RecordKey[]).filter((key) => {
    const t = activity[key];
    if (t == null) return false;
    const old = prevBest.find((r) => r.key === key);
    return old == null || t < old.timeS;
  });
}

export type MonthStats = {
  /** "AAAA-MM" no fuso local. */
  month: string;
  runs: number;
  distanceM: number;
  durationS: number;
  avgPaceSPerKm: number | null;
  elevationGainM: number;
};

export function monthKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Totais por mês, do mais recente para o mais antigo. */
export function monthlyStats(activities: ActivityRow[]): MonthStats[] {
  const map = new Map<string, MonthStats>();
  for (const a of activities) {
    const key = monthKey(a.started_at);
    const m = map.get(key) ?? {
      month: key,
      runs: 0,
      distanceM: 0,
      durationS: 0,
      avgPaceSPerKm: null,
      elevationGainM: 0,
    };
    m.runs += 1;
    m.distanceM += a.distance_m;
    m.durationS += a.duration_s;
    m.elevationGainM += a.elevation_gain_m;
    map.set(key, m);
  }
  const list = [...map.values()].map((m) => ({
    ...m,
    avgPaceSPerKm: m.distanceM > 0 ? m.durationS / (m.distanceM / 1000) : null,
  }));
  return list.sort((a, b) => b.month.localeCompare(a.month));
}

export type MonthComparison = {
  current: MonthStats;
  previous: MonthStats | null;
  /** Variação relativa; pace negativo = mais rápido. */
  distanceChange: number | null;
  paceChange: number | null;
  runsChange: number | null;
};

const rel = (now: number | null, before: number | null) =>
  now != null && before != null && before > 0 ? (now - before) / before : null;

/** Compara o mês de `now` com o mês anterior. */
export function compareMonths(activities: ActivityRow[], now: Date = new Date()): MonthComparison {
  const curKey = monthKey(now.toISOString());
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevKey = monthKey(prevDate.toISOString());
  const stats = monthlyStats(activities);
  const empty: MonthStats = {
    month: curKey,
    runs: 0,
    distanceM: 0,
    durationS: 0,
    avgPaceSPerKm: null,
    elevationGainM: 0,
  };
  const current = stats.find((s) => s.month === curKey) ?? empty;
  const previous = stats.find((s) => s.month === prevKey) ?? null;
  return {
    current,
    previous,
    distanceChange: rel(current.distanceM, previous?.distanceM ?? null),
    paceChange: rel(current.avgPaceSPerKm, previous?.avgPaceSPerKm ?? null),
    runsChange: rel(current.runs, previous?.runs ?? null),
  };
}

/** Fórmula de Riegel: T2 = T1 × (D2 / D1)^1,06. */
export function riegel(t1S: number, d1M: number, d2M: number): number {
  return t1S * Math.pow(d2M / d1M, 1.06);
}

/** Previsão para 10 km e 21,1 km a partir do melhor recorde disponível (preferindo o mais longo). */
export function racePredictions(records: PersonalRecord[]): { distanceM: number; timeS: number }[] {
  const base =
    records.find((r) => r.key === 'best_10k_s') ??
    records.find((r) => r.key === 'best_5k_s') ??
    records.find((r) => r.key === 'best_1k_s');
  if (!base) return [];
  const d1 = { best_1k_s: 1000, best_5k_s: 5000, best_10k_s: 10000 }[base.key];
  return [10000, 21097].map((d2) => ({ distanceM: d2, timeS: riegel(base.timeS, d1, d2) }));
}

/** Parágrafo automático com conclusão e sugestão, baseado em regras simples. */
export function evolutionSummary(cmp: MonthComparison): string {
  const { current, previous } = cmp;
  if (current.runs === 0 && !previous) {
    return 'Ainda não há corridas suficientes para comparar. Grave alguns treinos e volte aqui.';
  }
  if (current.runs === 0) {
    return `Você ainda não correu este mês. No mês passado foram ${previous!.runs} treinos e ${formatDistance(previous!.distanceM)}. Que tal sair hoje?`;
  }
  const parts: string[] = [];
  parts.push(
    `Este mês você fez ${current.runs} ${current.runs === 1 ? 'corrida' : 'corridas'} e somou ${formatDistance(current.distanceM)}, com pace médio de ${formatPace(current.avgPaceSPerKm)}.`,
  );
  if (!previous) {
    parts.push('Não há dados do mês passado para comparar ainda.');
    return parts.join(' ');
  }
  const diffKm = (current.distanceM - previous.distanceM) / 1000;
  if (Math.abs(diffKm) >= 0.5) {
    parts.push(
      `Isso é ${Math.abs(diffKm).toFixed(1).replace('.', ',')} km ${diffKm > 0 ? 'a mais' : 'a menos'} que no mês passado.`,
    );
  }
  const pc = cmp.paceChange;
  if (pc != null && Math.abs(pc) >= 0.02) {
    const faster = pc < 0;
    parts.push(
      `Seu ritmo ${faster ? 'melhorou' : 'piorou'} (${formatPace(previous.avgPaceSPerKm)} → ${formatPace(current.avgPaceSPerKm)}, ${formatPercent(pc)}).`,
    );
  } else if (pc != null) {
    parts.push('Seu ritmo ficou estável.');
  }
  // Sugestão
  const dc = cmp.distanceChange;
  if (dc != null && dc > 0.3) {
    parts.push('O volume subiu rápido: mantenha alguns treinos leves para reduzir o risco de lesão.');
  } else if (pc != null && pc > 0.02) {
    parts.push('Sugestão: inclua um treino de tiros curtos por semana para recuperar velocidade.');
  } else if (dc != null && dc < -0.2) {
    parts.push('Sugestão: tente voltar à frequência de treinos do mês passado.');
  } else {
    parts.push('Continue assim e tente aumentar o volume aos poucos, no máximo 10% por semana.');
  }
  return parts.join(' ');
}

export { formatDuration };
