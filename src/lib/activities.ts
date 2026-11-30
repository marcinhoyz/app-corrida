import { summarize, type Split, type TrackPoint } from './geo';
import type { ActivityRow } from './reports';
import { supabase } from './supabase';

export type ActivityDetail = ActivityRow & {
  ended_at: string;
  avg_pace_s_per_km: number | null;
  route: [number, number, number | null, number][];
  activity_splits: {
    km: number;
    distance_m: number;
    duration_s: number;
    pace_s_per_km: number;
    elevation_gain_m: number;
  }[];
};

const LIST_COLUMNS =
  'id, started_at, distance_m, duration_s, elevation_gain_m, best_1k_s, best_5k_s, best_10k_s';

export async function listActivities(): Promise<ActivityRow[]> {
  const { data, error } = await supabase
    .from('activities')
    .select(LIST_COLUMNS)
    .order('started_at', { ascending: false });
  if (error) throw error;
  return data as ActivityRow[];
}

export async function getActivity(id: string): Promise<ActivityDetail> {
  const { data, error } = await supabase
    .from('activities')
    .select(`${LIST_COLUMNS}, ended_at, avg_pace_s_per_km, route, activity_splits(*)`)
    .eq('id', id)
    .order('km', { referencedTable: 'activity_splits' })
    .single();
  if (error) throw error;
  return data as unknown as ActivityDetail;
}

/** Calcula o resumo da corrida e salva atividade + parciais. Retorna o id criado. */
export async function saveActivity(points: TrackPoint[]): Promise<string> {
  const s = summarize(points);
  const first = points[0];
  const last = points[points.length - 1];
  const { data, error } = await supabase
    .from('activities')
    .insert({
      started_at: new Date(first.timestamp).toISOString(),
      ended_at: new Date(last.timestamp).toISOString(),
      distance_m: s.distanceM,
      duration_s: s.durationS,
      avg_pace_s_per_km: s.avgPaceSPerKm,
      elevation_gain_m: s.elevationGainM,
      best_1k_s: s.best1kS,
      best_5k_s: s.best5kS,
      best_10k_s: s.best10kS,
      route: points.map((p) => [p.longitude, p.latitude, p.altitude, p.timestamp]),
    })
    .select('id')
    .single();
  if (error) throw error;
  const id = data.id as string;
  if (s.splits.length) {
    const { error: splitErr } = await supabase.from('activity_splits').insert(
      s.splits.map((sp: Split) => ({
        activity_id: id,
        km: sp.km,
        distance_m: sp.distanceM,
        duration_s: sp.durationS,
        pace_s_per_km: sp.paceSPerKm,
        elevation_gain_m: sp.elevationGainM,
      })),
    );
    if (splitErr) throw splitErr;
  }
  return id;
}
