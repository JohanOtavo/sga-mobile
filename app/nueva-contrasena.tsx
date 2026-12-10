import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ServerMessage, userMessage } from '../lib/errors';

const API_BASE = Platform.select({ web: '/api/v1/identity', default: process.env.EXPO_PUBLIC_API_BASE_URL ?? `http://${Platform.OS === 'android' ? '10.0.2.2' : 'localhost'}:8080/v1/identity` });
const MINIMO = 8;

export default function NewPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === 'string' ? params.token : '';
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const tooShort = password.length > 0 && password.length < MINIMO;
  const mismatch = repeated.length > 0 && password !== repeated;
  const ready = password.length >= MINIMO && password === repeated && Boolean(token);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}/password-resets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: password }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new ServerMessage(payload?.message ?? 'No fue posible cambiar la contraseña.');
      }
      setDone(true);
    } catch (cause) {
      setError(userMessage(cause, 'No se pudo conectar con el servidor.'));
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.title}>Enlace incompleto</Text>
          <Text style={styles.description}>Abre el enlace tal como llegó al correo, sin recortarlo.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Volver al inicio de sesión" onPress={() => router.replace('/')} style={styles.back}>
            <Text style={styles.backText}>Volver al inicio de sesión</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  if (done) {
    return (
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.title}>Contraseña actualizada</Text>
          <Text style={styles.description}>
            Ya puedes entrar con tu contraseña nueva. Por seguridad cerramos las demás sesiones abiertas.
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Ir al inicio de sesión" onPress={() => router.replace('/')} style={styles.submit}>
            <Text style={styles.submitText}>Ir al inicio de sesión</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Elige una contraseña nueva</Text>
        <Text style={styles.description}>Debe tener al menos {MINIMO} caracteres.</Text>

        <Text style={styles.label}>Contraseña nueva</Text>
        <TextInput
          accessibilityLabel="Contraseña nueva"
          accessibilityHint={`Escribe al menos ${MINIMO} caracteres.`}
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          placeholder="Mínimo ocho caracteres"
          placeholderTextColor="#91a0b4"
          secureTextEntry
          autoCapitalize="none"
          textContentType="newPassword"
        />
        {tooShort ? <Text accessibilityRole="alert" style={styles.error}>Faltan caracteres: el mínimo es {MINIMO}.</Text> : null}

        <Text style={styles.label}>Repite la contraseña</Text>
        <TextInput
          accessibilityLabel="Repite la contraseña"
          accessibilityHint="Escribe de nuevo la misma contraseña."
          style={styles.input}
          value={repeated}
          onChangeText={setRepeated}
          placeholder="Escríbela otra vez"
          placeholderTextColor="#91a0b4"
          secureTextEntry
          autoCapitalize="none"
          textContentType="newPassword"
          onSubmitEditing={() => { if (ready) void submit(); }}
        />
        {mismatch ? <Text accessibilityRole="alert" style={styles.error}>Las dos contraseñas no coinciden.</Text> : null}

        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={busy ? 'Guardando la contraseña' : 'Guardar la contraseña nueva'}
          onPress={() => void submit()}
          disabled={busy || !ready}
          style={({ pressed }) => [styles.submit, pressed && styles.submitPressed, (busy || !ready) && styles.disabled]}
        >
          <Text style={styles.submitText}>{busy ? 'Guardando…' : 'Guardar contraseña'}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 22, backgroundColor: '#f4f7fc' },
  card: { width: '100%', maxWidth: 430, padding: 30, borderRadius: 19, borderWidth: 1, borderColor: '#e5ebf3', backgroundColor: '#fff', shadowColor: '#1b3e67', shadowOffset: { width: 0, height: 20 }, shadowOpacity: .1, shadowRadius: 34, elevation: 8 },
  title: { color: '#1c304e', fontSize: 25, fontWeight: '900', letterSpacing: -.7 },
  description: { marginTop: 9, marginBottom: 24, color: '#75849a', fontSize: 12, lineHeight: 19 },
  label: { color: '#374b68', fontSize: 11, fontWeight: '700' },
  input: { height: 47, marginTop: 8, marginBottom: 14, paddingHorizontal: 13, borderWidth: 1, borderColor: '#dfe6f0', borderRadius: 9, backgroundColor: '#fbfcfe', color: '#263c5a', fontSize: 12, outlineOffset: 2 } as never,
  error: { marginTop: -6, marginBottom: 12, color: '#9c4450', fontSize: 11, lineHeight: 17 },
  submit: { height: 48, marginTop: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#1d477d' },
  submitPressed: { backgroundColor: '#163a68', transform: [{ scale: .99 }] },
  disabled: { opacity: .54 },
  submitText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  back: { marginTop: 18, alignItems: 'center' },
  backText: { color: '#3479c8', fontSize: 11, fontWeight: '700' },
});
