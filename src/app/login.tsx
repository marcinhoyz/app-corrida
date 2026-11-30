import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { colors } from '../lib/theme';

export default function Login() {
  const [mode, setMode] = useState<'entrar' | 'criar'>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email || password.length < 6) {
      Alert.alert('Confira os dados', 'Informe o e-mail e uma senha com pelo menos 6 caracteres.');
      return;
    }
    setBusy(true);
    const { data, error } =
      mode === 'entrar'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
    setBusy(false);
    if (error) Alert.alert('Não foi possível continuar', error.message);
    else if (mode === 'criar' && !data.session) {
      Alert.alert('Confirme seu e-mail', 'Enviamos um link de confirmação. Depois é só entrar.');
      setMode('entrar');
    }
  }

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.inner}>
        <Text style={s.title}>Corrida</Text>
        <Text style={s.subtitle}>Seus treinos explicados: o que melhorou e o que fazer em seguida.</Text>
        <TextInput
          style={s.input}
          placeholder="E-mail"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={s.input}
          placeholder="Senha"
          secureTextEntry
          autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'}
          value={password}
          onChangeText={setPassword}
        />
        <Pressable style={[s.button, busy && { opacity: 0.6 }]} onPress={submit} disabled={busy}>
          <Text style={s.buttonText}>{mode === 'entrar' ? 'Entrar' : 'Criar conta'}</Text>
        </Pressable>
        <Pressable onPress={() => setMode(mode === 'entrar' ? 'criar' : 'entrar')}>
          <Text style={s.link}>{mode === 'entrar' ? 'Não tem conta? Criar conta' : 'Já tem conta? Entrar'}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  inner: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 36, fontWeight: '800', color: colors.primary },
  subtitle: { fontSize: 16, color: colors.muted, marginBottom: 16 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 14, fontSize: 16 },
  button: { backgroundColor: colors.primary, borderRadius: 10, padding: 16, alignItems: 'center', marginTop: 4 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  link: { color: colors.primary, textAlign: 'center', marginTop: 8, fontSize: 15 },
});
