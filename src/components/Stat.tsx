import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../lib/theme';

export function Stat({ label, value, big = false }: { label: string; value: string; big?: boolean }) {
  return (
    <View style={s.box}>
      <Text style={[s.value, big && s.big]}>{value}</Text>
      <Text style={s.label}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', paddingVertical: 8 },
  value: { fontSize: 22, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  big: { fontSize: 40 },
  label: { fontSize: 12, color: colors.muted, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.5 },
});
