import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { listActivities } from '../../../lib/activities';
import { formatDate, formatDistance, formatDuration, formatPace } from '../../../lib/format';
import { newRecordsIn, type ActivityRow } from '../../../lib/reports';
import { colors } from '../../../lib/theme';

export default function Historico() {
  const router = useRouter();
  const [items, setItems] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listActivities());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <FlatList
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      data={items}
      keyExtractor={(a) => a.id}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      ListEmptyComponent={
        !loading ? (
          <Text style={s.empty}>{error ?? 'Nenhuma corrida ainda. Grave a primeira na aba Gravar.'}</Text>
        ) : undefined
      }
      renderItem={({ item, index }) => {
        const earlier = items.slice(index + 1);
        const pr = earlier.length > 0 && newRecordsIn(item, earlier).length > 0;
        return (
          <Pressable style={s.card} onPress={() => router.push(`/atividade/${item.id}`)}>
            <View style={s.header}>
              <Text style={s.date}>{formatDate(item.started_at)}</Text>
              {pr && <Text style={s.badge}>Recorde</Text>}
            </View>
            <View style={s.row}>
              <Text style={s.value}>{formatDistance(item.distance_m)}</Text>
              <Text style={s.value}>{formatDuration(item.duration_s)}</Text>
              <Text style={s.value}>
                {formatPace(item.distance_m > 0 ? item.duration_s / (item.distance_m / 1000) : null)}
              </Text>
            </View>
          </Pressable>
        );
      }}
    />
  );
}

const s = StyleSheet.create({
  empty: { textAlign: 'center', color: colors.muted, marginTop: 48, fontSize: 15 },
  card: { backgroundColor: colors.background, borderRadius: 12, padding: 16, gap: 8 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  date: { color: colors.muted, fontSize: 14 },
  badge: {
    backgroundColor: colors.primary,
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  value: { fontSize: 18, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] },
});
