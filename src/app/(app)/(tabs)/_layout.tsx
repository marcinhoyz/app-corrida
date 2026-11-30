import { Tabs } from 'expo-router/js-tabs';
import { colors } from '../../../lib/theme';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.primary }}>
      <Tabs.Screen name="index" options={{ title: 'Gravar' }} />
      <Tabs.Screen name="historico" options={{ title: 'Histórico' }} />
      <Tabs.Screen name="evolucao" options={{ title: 'Evolução' }} />
    </Tabs>
  );
}
