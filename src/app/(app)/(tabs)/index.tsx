import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { RouteMap } from '../../../components/RouteMap';
import { Stat } from '../../../components/Stat';
import { saveActivity } from '../../../lib/activities';
import { formatDistance, formatDuration, formatPace } from '../../../lib/format';
import { cleanTrack, totalDistanceM } from '../../../lib/geo';
import * as recorder from '../../../lib/recorder';
import { colors } from '../../../lib/theme';

export default function Gravar() {
  const router = useRouter();
  const [rec, setRec] = useState(recorder.getState());
  const [now, setNow] = useState(Date.now());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    recorder.restore();
    return recorder.subscribe(setRec);
  }, []);

  useEffect(() => {
    if (rec.status !== 'recording') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [rec.status]);

  const points = useMemo(() => cleanTrack(rec.points), [rec.points]);
  const distance = totalDistanceM(points);
  const elapsedS =
    rec.startedAt == null
      ? 0
      : ((rec.status === 'paused' && rec.pausedAt ? rec.pausedAt : now) - rec.startedAt - rec.pausedMs) / 1000;
  const pace = distance >= 50 ? elapsedS / (distance / 1000) : null;

  async function onStart() {
    const problem = await recorder.requestPermissions();
    if (problem) {
      Alert.alert('Localização', problem);
      return;
    }
    await recorder.start();
  }

  async function onFinish() {
    const pts = await recorder.finish();
    if (cleanTrack(pts).length < 2) {
      Alert.alert('Corrida muito curta', 'Não houve pontos de GPS suficientes para salvar.');
      return;
    }
    setSaving(true);
    try {
      const id = await saveActivity(pts);
      router.push(`/atividade/${id}`);
    } catch (e) {
      Alert.alert('Erro ao salvar', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  function confirmFinish() {
    Alert.alert('Finalizar corrida?', undefined, [
      { text: 'Continuar', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => recorder.discard() },
      { text: 'Salvar', onPress: onFinish },
    ]);
  }

  return (
    <View style={s.container}>
      <View style={s.map}>
        <RouteMap coords={points} follow />
      </View>
      <View style={s.panel}>
        <Stat big label="Tempo" value={formatDuration(elapsedS)} />
        <View style={s.row}>
          <Stat label="Distância" value={formatDistance(distance)} />
          <Stat label="Pace médio" value={formatPace(pace)} />
        </View>
        {rec.status !== 'idle' && recorder.getMode() === 'foreground' ? (
          <Text style={s.hint}>Mantenha o app aberto na tela: com a tela bloqueada o GPS para de gravar.</Text>
        ) : null}
        {rec.status === 'idle' ? (
          <Pressable style={s.primary} onPress={onStart} disabled={saving}>
            <Text style={s.primaryText}>{saving ? 'Salvando…' : 'Iniciar corrida'}</Text>
          </Pressable>
        ) : (
          <View style={s.row}>
            <Pressable
              style={[s.secondary, { flex: 1 }]}
              onPress={rec.status === 'recording' ? recorder.pause : recorder.resume}
            >
              <Text style={s.secondaryText}>{rec.status === 'recording' ? 'Pausar' : 'Retomar'}</Text>
            </Pressable>
            <Pressable style={[s.primary, { flex: 1 }]} onPress={confirmFinish}>
              <Text style={s.primaryText}>Finalizar</Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  map: { flex: 1 },
  panel: { padding: 16, gap: 8, borderTopWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', gap: 12 },
  primary: { backgroundColor: colors.primary, borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 8 },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  secondary: { borderWidth: 2, borderColor: colors.primary, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 8 },
  hint: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  secondaryText: { color: colors.primary, fontSize: 17, fontWeight: '700' },
});
