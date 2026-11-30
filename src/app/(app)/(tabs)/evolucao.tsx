import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { listActivities } from '../../../lib/activities';
import { formatDate, formatDistance, formatDuration, formatMonth, formatPace, formatPercent } from '../../../lib/format';
import {
  compareMonths,
  evolutionSummary,
  monthlyStats,
  personalRecords,
  racePredictions,
  RECORD_LABELS,
  type ActivityRow,
} from '../../../lib/reports';
import { supabase } from '../../../lib/supabase';
import { colors } from '../../../lib/theme';

function Change({ ratio, lowerIsBetter = false }: { ratio: number | null; lowerIsBetter?: boolean }) {
  if (ratio == null) return <Text style={s.muted}>–</Text>;
  const good = lowerIsBetter ? ratio < 0 : ratio > 0;
  return <Text style={{ color: Math.abs(ratio) < 0.005 ? colors.muted : good ? colors.good : colors.bad, fontWeight: '700' }}>{formatPercent(ratio)}</Text>;
}

export default function Evolucao() {
  const [items, setItems] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listActivities());
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const cmp = compareMonths(items);
  const records = personalRecords(items);
  const predictions = racePredictions(records);
  const months = monthlyStats(items).slice(0, 6);

  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={{ padding: 16, gap: 16 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <View style={s.card}>
        <Text style={s.title}>Relatório de evolução</Text>
        <Text style={s.summary}>{evolutionSummary(cmp)}</Text>
      </View>

      <View style={s.card}>
        <Text style={s.title}>
          {formatMonth(cmp.current.month)} vs. {cmp.previous ? formatMonth(cmp.previous.month) : 'mês anterior'}
        </Text>
        <View style={s.tableRow}>
          <Text style={s.cellLabel}>Corridas</Text>
          <Text style={s.cell}>{cmp.current.runs}</Text>
          <Change ratio={cmp.runsChange} />
        </View>
        <View style={s.tableRow}>
          <Text style={s.cellLabel}>Distância</Text>
          <Text style={s.cell}>{formatDistance(cmp.current.distanceM)}</Text>
          <Change ratio={cmp.distanceChange} />
        </View>
        <View style={s.tableRow}>
          <Text style={s.cellLabel}>Pace médio</Text>
          <Text style={s.cell}>{formatPace(cmp.current.avgPaceSPerKm)}</Text>
          <Change ratio={cmp.paceChange} lowerIsBetter />
        </View>
      </View>

      <View style={s.card}>
        <Text style={s.title}>Recordes pessoais</Text>
        {records.length === 0 && <Text style={s.muted}>Corra pelo menos 1 km para ter o primeiro recorde.</Text>}
        {records.map((r) => (
          <View key={r.key} style={s.tableRow}>
            <Text style={s.cellLabel}>{RECORD_LABELS[r.key]}</Text>
            <Text style={s.cell}>{formatDuration(r.timeS)}</Text>
            <Text style={s.muted}>{formatDate(r.date)}</Text>
          </View>
        ))}
        {predictions.length > 0 && (
          <Text style={[s.muted, { marginTop: 8 }]}>
            Previsão (fórmula de Riegel):{' '}
            {predictions.map((p) => `${p.distanceM === 10000 ? '10 km' : '21 km'} em ${formatDuration(p.timeS)}`).join(' · ')}
          </Text>
        )}
      </View>

      {months.length > 0 && (
        <View style={s.card}>
          <Text style={s.title}>Últimos meses</Text>
          {months.map((m) => (
            <View key={m.month} style={s.tableRow}>
              <Text style={s.cellLabel}>{formatMonth(m.month)}</Text>
              <Text style={s.cell}>{formatDistance(m.distanceM)}</Text>
              <Text style={s.muted}>{formatPace(m.avgPaceSPerKm)}</Text>
            </View>
          ))}
        </View>
      )}

      <Pressable onPress={() => supabase.auth.signOut()}>
        <Text style={s.signOut}>Sair da conta</Text>
      </Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.background, borderRadius: 12, padding: 16, gap: 8 },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  summary: { fontSize: 15, lineHeight: 22, color: colors.text },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  cellLabel: { flex: 1, color: colors.muted },
  cell: { flex: 1, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] },
  muted: { color: colors.muted },
  signOut: { textAlign: 'center', color: colors.bad, padding: 12 },
});
