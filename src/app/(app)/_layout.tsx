import { Stack } from 'expo-router';

export default function AppLayout() {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="atividade/[id]" options={{ title: 'Atividade', headerBackTitle: 'Voltar' }} />
    </Stack>
  );
}
