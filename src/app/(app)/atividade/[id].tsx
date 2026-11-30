import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RouteMap } from '../../../components/RouteMap';
import { Stat } from '../../../components/Stat';
import { getActivity, listActivities, type ActivityDetail } from '../../../lib/activities';
import { formatDate, formatDistance, formatDuration, formatPace } from '../../../lib/format';
import { newRecordsIn, RECORD_LABELS, type RecordKey } from '../../../lib/reports';
import { colors } from '../../../lib/theme';

export default function Atividade() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [act, setAct] = useState<ActivityDetail | null>(null);
  const [records, setRecords] = useState<RecordKey[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [detail, all] = await Promise.all([getActivity(id), listActivities()]);
        setAct(detail);
        const earlier = all.filter((a) => a.started_at < detail.started_at);
        setRecords(earlier.length ? newRecordsIn(detail, earlier) : []);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [id]);

  if (error) return <Text style={s.error}>{error}</Text>;
  if (!act) return <ActivityIndicator style={{ marginTop: 48 }} color={colors.primary} />;

  const coords = act.route.map(([longitude, latitude]) => ({ latitude, longitude }));
  const fastest = act.activity_splits.length
    ? Math.min(...act.activity_splits.map((sp) => sp.pace_s_per_km))
    : null;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={s.map}>
        <RouteMap coords={coords} />
      </View>
      <View style={s.body}>
        <Text style={s.date}>{formatDate(act.started_at)}</Text>
        {records.length > 0 && (
          <Text style={s.record}>
            Novo recorde: {records.map((k) => `${RECORD_LABELS[k]} em ${formatDuration(act[k]!)}`).join(', ')}
          </Text>
        )}
        <View style={s.row}>
          <Stat label="Distância" value={formatDistance(act.distance_m)} />
          <Stat label="Tempo" value={formatDuration(act.duration_s)} />
        </View>
        <View style={s.row}>
          <Stat label="Pace médio" value={formatPace(act.avg_pace_s_per_km)} />
          <Stat label="Subida" value={`${Math.round(act.elevation_gain_m)} m`} />
        </View>

        <Text style={s.section}>Ritmo por quilômetro</Text>
        {act.activity_splits.map((sp) => {
          const width = fastest ? Math.max(0.15, fastest / sp.pace_s_per_km) : 1;
          return (
            <View key={sp.km} style={s.split}>
              <Text style={s.km}>{sp.distance_m < 999 ? `${(sp.distance_m / 1000).toFixed(2).replace('.', ',')}` : sp.km}</Text>
              <View style={s.barTrack}>
                <View style={[s.bar, { flex: width }]} />
                <View style={{ flex: 1 - width }} />
              </View>
              <Text style={s.pace}>{formatPace(sp.pace_s_per_km)}</Text>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  error: { color: colors.bad, padding: 24 },
  map: { height: 260 },
  body: { padding: 16, gap: 8 },
  date: { color: colors.muted, fontSize: 14 },
  record: { backgroundColor: '#FFF1EA', color: colors.primary, fontWeight: '700', padding: 12, borderRadius: 10 },
  row: { flexDirection: 'row' },
  section: { fontSize: 18, fontWeight: '700', marginTop: 16, marginBottom: 4, color: colors.text },
  split: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  km: { width: 36, color: colors.muted, fontVariant: ['tabular-nums'] },
  barTrack: { flex: 1, flexDirection: 'row', height: 14 },
  bar: { backgroundColor: colors.primary, borderRadius: 4 },
  pace: { width: 84, textAlign: 'right', fontVariant: ['tabular-nums'], color: colors.text },
});
