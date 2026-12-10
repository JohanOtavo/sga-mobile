import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ServerMessage, userMessage } from '../lib/errors';

const API_BASE = Platform.select({ web: '/api/v1/identity', default: process.env.EXPO_PUBLIC_API_BASE_URL ?? `http://${Platform.OS === 'android' ? '10.0.2.2' : 'localhost'}:8080/v1/identity` });

export default function RecoverScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function request() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`${API_BASE}/password-reset-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new ServerMessage(payload?.message ?? 'No fue posible procesar la solicitud.');
      setNotice(payload?.message ?? 'Si el correo corresponde a una cuenta activa, recibirás instrucciones.');
    } catch (cause) {
      setError(userMessage(cause, 'No se pudo conectar con el servidor.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Restablece tu acceso</Text>
        <Text style={styles.description}>
          Escribe tu correo institucional y te enviaremos un enlace para elegir una contraseña nueva.
          El enlace caduca a los 30 minutos.
        </Text>

        <Text style={styles.label}>Correo institucional</Text>
        <TextInput
          accessibilityLabel="Correo institucional"
          accessibilityHint="Escribe el correo con el que ingresas al sistema."
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          placeholder="nombre@institucion.edu.co"
          placeholderTextColor="#91a0b4"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          onSubmitEditing={() => void request()}
        />

        {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={busy ? 'Enviando el enlace' : 'Enviar el enlace de restablecimiento'}
          onPress={() => void request()}
          disabled={busy || !email}
          style={({ pressed }) => [styles.submit, pressed && styles.submitPressed, (busy || !email) && styles.disabled]}
        >
          <Text style={styles.submitText}>{busy ? 'Enviando…' : 'Enviar enlace'}</Text>
        </Pressable>

        <Pressable accessibilityRole="button" accessibilityLabel="Volver al inicio de sesión" onPress={() => router.replace('/')} style={styles.back}>
          <Text style={styles.backText}>Volver al inicio de sesión</Text>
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
  input: { height: 47, marginTop: 8, marginBottom: 18, paddingHorizontal: 13, borderWidth: 1, borderColor: '#dfe6f0', borderRadius: 9, backgroundColor: '#fbfcfe', color: '#263c5a', fontSize: 12, outlineOffset: 2 } as never,
  notice: { marginBottom: 14, paddingHorizontal: 13, paddingVertical: 11, borderRadius: 9, borderLeftWidth: 3, borderLeftColor: '#3488d5', backgroundColor: '#e8f1fb', color: '#27496f', fontSize: 11, lineHeight: 17 },
  error: { marginBottom: 14, color: '#9c4450', fontSize: 11, lineHeight: 17 },
  submit: { height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#1d477d' },
  submitPressed: { backgroundColor: '#163a68', transform: [{ scale: .99 }] },
  disabled: { opacity: .54 },
  submitText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  back: { marginTop: 18, alignItems: 'center' },
  backText: { color: '#3479c8', fontSize: 11, fontWeight: '700' },
});
