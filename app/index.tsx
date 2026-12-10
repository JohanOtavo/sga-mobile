import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ServerMessage, userMessage } from '../lib/errors';

const API_BASE = Platform.select({ web: '/api/v1/identity', default: process.env.EXPO_PUBLIC_API_BASE_URL ?? `http://${Platform.OS === 'android' ? '10.0.2.2' : 'localhost'}:8080/v1/identity` });

export default function SignInScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ reset?: string }>();
  const [branding, setBranding] = useState({ institutionName: 'SGA', logoUrl: null as string | null, primaryColor: '#183153', accentColor: '#25B8B0' });
  const { width } = useWindowDimensions();
  const desktop = width >= 960;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // El correo de restablecimiento apunta a la raiz con ?reset=TOKEN (ADR-012).
  useEffect(() => {
    const token = typeof params.reset === 'string' ? params.reset : '';
    if (token) router.replace(`/nueva-contrasena?token=${encodeURIComponent(token)}`);
  }, [params.reset, router]);

  useEffect(() => {
    fetch(`${API_BASE}/branding`).then(response => response.ok ? response.json() : null).then(value => { if (value) setBranding(value); }).catch(() => undefined);
  }, []);

  async function signIn() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new ServerMessage(payload?.message ?? 'No fue posible iniciar sesión. Verifica tus datos.');
      const session = await fetch(`${API_BASE}/sessions/me`, { credentials: 'include' });
      if (!session.ok) throw new ServerMessage('La sesión inició, pero no se pudo identificar el perfil.');
      const current = await session.json();
      router.replace(current.role === 'ADMINISTRADOR' ? '/accounts' : current.role === 'DOCENTE' ? '/teacher' : '/student');
    } catch (cause) {
      setError(userMessage(cause, 'No se pudo conectar con el servidor.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={[styles.page, desktop ? styles.pageDesktop : styles.pageMobile]}>
        <View style={styles.topbar}>
          <View style={styles.brand}>
            {branding.logoUrl ? <Image source={{ uri: branding.logoUrl }} style={styles.brandMark} resizeMode="contain" /> : <LinearGradient colors={[branding.accentColor, '#2376d5', branding.primaryColor]} style={styles.brandMark}><Text style={styles.brandLetter}>S</Text></LinearGradient>}
            <Text style={styles.brandName}>{branding.institutionName}{desktop ? <Text style={styles.brandCaption}> Gestión académica</Text> : null}</Text>
          </View>
          <View style={styles.secure}><View style={styles.secureDot} /><Text style={styles.secureText}>ACCESO INSTITUCIONAL</Text></View>
        </View>

        <View style={[styles.content, desktop ? styles.contentDesktop : styles.contentMobile]}>
          <View style={[styles.intro, !desktop && styles.introMobile]}>
            <Text style={styles.eyebrow}>PLATAFORMA ACADÉMICA</Text>
            <Text style={[styles.title, !desktop && styles.titleMobile]}>Todo tu mundo académico, <Text style={[styles.titleAccent, { color: branding.accentColor }]}>en un solo lugar.</Text></Text>
            <Text style={styles.description}>Una experiencia clara para acompañar cada etapa del aprendizaje, desde la matrícula hasta los resultados.</Text>
            <View style={styles.featureList}>
              <Feature number="01" title="Información conectada" detail="Personas, cursos y períodos en contexto." />
              <Feature number="02" title="Seguimiento sencillo" detail="Consulta avances sin perder el hilo." />
              <Feature number="03" title="Acceso protegido" detail="Tus datos acompañan tu identidad." />
            </View>
            {desktop && <View style={styles.previewWrap}>
              <View style={styles.orbitOne} /><View style={styles.orbitTwo} />
              <View style={styles.previewCard}>
                <View style={styles.previewHeader}><View><Text style={styles.previewOverline}>RESUMEN ACADÉMICO</Text><Text style={styles.previewTitle}>Tu semestre, en equilibrio</Text></View><View style={styles.previewBadge}><Text style={styles.previewBadgeText}>● ACTIVO</Text></View></View>
                <View style={styles.previewDivider} />
                <View style={styles.metricRow}><Metric value="04" label="Cursos" /><Metric value="12" label="Créditos" /><Metric value="4.2" label="Promedio" /></View>
                <View style={styles.progressTrack}><View style={styles.progressFill} /></View>
                <Text style={styles.previewFoot}>Progreso del período <Text style={styles.previewPercent}>68%</Text></Text>
              </View>
            </View>}
          </View>

          <View style={styles.formColumn}>
            <View style={styles.loginCard}>
              <View style={styles.cardIcon}><Text style={styles.cardIconText}>↗</Text></View>
              <Text style={styles.formEyebrow}>BIENVENIDO DE NUEVO</Text>
              <Text accessibilityRole="header" style={styles.formTitle}>Inicia sesión</Text>
              <Text style={styles.formDescription}>Ingresa con tu correo institucional para continuar.</Text>

              <Text style={styles.label}>Correo institucional</Text>
              <TextInput accessibilityLabel="Correo institucional" accessibilityHint="Escribe el correo registrado en tu institución." style={styles.input} value={email} onChangeText={setEmail} placeholder="nombre@institucion.edu.co" placeholderTextColor="#91a0b4" autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />

              <View style={styles.passwordLabel}><Text style={styles.label}>Contraseña</Text><Pressable accessibilityRole="link" accessibilityLabel="Restablecer la contraseña" onPress={() => router.push('/recuperar')}><Text style={styles.forgot}>¿La olvidaste?</Text></Pressable></View>
              <TextInput accessibilityLabel="Contraseña" accessibilityHint="Escribe tu contraseña institucional." style={styles.input} value={password} onChangeText={setPassword} placeholder="Ingresa tu contraseña" placeholderTextColor="#91a0b4" secureTextEntry autoCapitalize="none" textContentType="password" onSubmitEditing={() => void signIn()} />

              {error ? <Text accessibilityRole="alert" style={styles.message}>{error}</Text> : null}
              <Pressable accessibilityRole="button" accessibilityLabel={busy ? 'Validando acceso' : 'Ingresar al sistema'} onPress={() => void signIn()} disabled={busy || !email || !password} style={({ pressed }) => [styles.submit, pressed && styles.submitPressed, (busy || !email || !password) && styles.submitDisabled]}>
                <Text style={styles.submitText}>{busy ? 'Validando acceso…' : 'Ingresar al sistema'}</Text><Text style={styles.submitArrow}>→</Text>
              </Pressable>
              <View style={styles.cardFoot}><Text style={styles.cardFootText}>¿Necesitas ayuda?</Text><Text style={styles.supportLink}> Contacta a soporte institucional</Text></View>
            </View>
            <Text style={styles.privacy}>Tus datos se usan únicamente para gestionar tu experiencia académica.</Text>
          </View>
        </View>

        <View style={styles.footer}><Text style={styles.footerText}>© 2026 SGA · Sistema de Gestión Académica</Text><Text style={styles.footerText}>Una plataforma para aprender y avanzar</Text></View>
      </View>
    </ScrollView>
  );
}

function Feature({ number, title, detail }: { number: string; title: string; detail: string }) {
  return <View style={styles.feature}><Text style={styles.featureNumber}>{number}</Text><View><Text style={styles.featureTitle}>{title}</Text><Text style={styles.featureDetail}>{detail}</Text></View></View>;
}

function Metric({ value, label }: { value: string; label: string }) {
  return <View style={styles.metric}><Text style={styles.metricValue}>{value}</Text><Text style={styles.metricLabel}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, backgroundColor: '#f4f7fc' },
  page: { flex: 1, width: '100%', maxWidth: 1440, alignSelf: 'center', paddingHorizontal: 52 },
  pageDesktop: { minHeight: 1024 },
  pageMobile: { minHeight: '100%', paddingHorizontal: 22 },
  topbar: { height: 82, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#e4eaf2' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  brandMark: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', shadowColor: '#20508c', shadowOffset: { width: 0, height: 8 }, shadowOpacity: .26, shadowRadius: 12, elevation: 7 },
  brandLetter: { color: '#fff', fontWeight: '900', fontSize: 17 },
  brandName: { color: '#183153', fontWeight: '800', fontSize: 17, letterSpacing: -.35 },
  brandCaption: { color: '#71819b', fontWeight: '500', fontSize: 13, marginLeft: 6 },
  secure: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  secureDot: { width: 7, height: 7, borderRadius: 5, backgroundColor: '#31b887' },
  secureText: { color: '#7b8ba2', fontSize: 10, letterSpacing: 1.05, fontWeight: '700' },
  content: { flex: 1, alignItems: 'center' },
  contentDesktop: { flexDirection: 'row', justifyContent: 'space-between', gap: 64, paddingVertical: 62 },
  contentMobile: { flexDirection: 'column-reverse', gap: 28, paddingVertical: 24 },
  intro: { flex: 1, maxWidth: 650, justifyContent: 'center', paddingBottom: 16 },
  introMobile: { alignSelf: 'stretch', paddingBottom: 0 },
  eyebrow: { marginBottom: 17, color: '#487ab7', fontSize: 10, letterSpacing: 2, fontWeight: '800' },
  title: { maxWidth: 610, marginBottom: 18, color: '#172b49', fontSize: 55, lineHeight: 62, letterSpacing: -2.5, fontWeight: '900' },
  titleMobile: { fontSize: 36, lineHeight: 42, letterSpacing: -1.4 },
  titleAccent: { color: '#3678cb' },
  description: { maxWidth: 500, color: '#718099', fontSize: 15, lineHeight: 25 },
  featureList: { marginTop: 28, gap: 16 },
  feature: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  featureNumber: { width: 30, paddingTop: 2, color: '#67aab9', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  featureTitle: { color: '#2d4463', fontSize: 13, fontWeight: '700' },
  featureDetail: { marginTop: 3, color: '#8795a9', fontSize: 12 },
  previewWrap: { position: 'relative', height: 224, justifyContent: 'center', marginTop: 30, marginLeft: 45 },
  orbitOne: { position: 'absolute', width: 330, height: 200, left: 18, top: 8, borderRadius: 150, borderWidth: 1, borderColor: 'rgba(72,139,207,.16)', transform: [{ rotate: '-9deg' }] },
  orbitTwo: { position: 'absolute', width: 390, height: 206, left: -5, top: 22, borderRadius: 150, borderWidth: 1, borderColor: 'rgba(67,193,193,.13)', transform: [{ rotate: '8deg' }] },
  previewCard: { width: 390, maxWidth: '90%', padding: 20, borderRadius: 17, backgroundColor: 'rgba(255,255,255,.96)', borderWidth: 1, borderColor: '#e4ebf4', shadowColor: '#193c69', shadowOffset: { width: 0, height: 22 }, shadowOpacity: .13, shadowRadius: 32, elevation: 9, transform: [{ rotate: '-1.4deg' }] },
  previewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  previewOverline: { color: '#8290a4', fontSize: 8, letterSpacing: 1.2, fontWeight: '800' },
  previewTitle: { marginTop: 6, color: '#223a5d', fontSize: 14, fontWeight: '800' },
  previewBadge: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20, backgroundColor: '#e8f8f2' },
  previewBadgeText: { color: '#25866a', fontSize: 8, fontWeight: '800' },
  previewDivider: { height: 1, marginVertical: 15, backgroundColor: '#edf1f6' },
  metricRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10 },
  metric: { alignItems: 'center', gap: 3 },
  metricValue: { color: '#1c3c67', fontSize: 21, fontWeight: '900' },
  metricLabel: { color: '#8290a4', fontSize: 10 },
  progressTrack: { height: 6, marginTop: 17, borderRadius: 5, backgroundColor: '#ebf0f6' },
  progressFill: { width: '68%', height: 6, borderRadius: 5, backgroundColor: '#42bbb4' },
  previewFoot: { marginTop: 8, color: '#8492a6', fontSize: 9 },
  previewPercent: { color: '#2a6fab', fontWeight: '800' },
  formColumn: { width: '100%', maxWidth: 430, justifyContent: 'center' },
  loginCard: { padding: 30, borderRadius: 19, borderWidth: 1, borderColor: '#e5ebf3', backgroundColor: '#fff', shadowColor: '#1b3e67', shadowOffset: { width: 0, height: 20 }, shadowOpacity: .1, shadowRadius: 34, elevation: 8 },
  cardIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 22, borderRadius: 13, backgroundColor: '#edf5ff' },
  cardIconText: { color: '#3678c8', fontSize: 20, fontWeight: '800' },
  formEyebrow: { marginBottom: 7, color: '#5894ba', fontSize: 9, letterSpacing: 1.7, fontWeight: '800' },
  formTitle: { color: '#1c304e', fontSize: 29, fontWeight: '900', letterSpacing: -.8 },
  formDescription: { marginTop: 7, marginBottom: 27, color: '#8592a5', fontSize: 12, lineHeight: 19 },
  label: { color: '#374b68', fontSize: 11, fontWeight: '700' },
  input: { height: 47, marginTop: 8, marginBottom: 20, paddingHorizontal: 13, borderWidth: 1, borderColor: '#dfe6f0', borderRadius: 9, backgroundColor: '#fbfcfe', color: '#263c5a', fontSize: 12, outlineOffset: 2 } as never,
  passwordLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  forgot: { color: '#3479c8', fontSize: 10, fontWeight: '700' },
  message: { marginTop: -7, marginBottom: 12, color: '#7a5961', fontSize: 11, lineHeight: 17 },
  submit: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 9, backgroundColor: '#1d477d', shadowColor: '#214b7b', shadowOffset: { width: 0, height: 7 }, shadowOpacity: .19, shadowRadius: 12, elevation: 4 },
  submitPressed: { backgroundColor: '#163a68', transform: [{ scale: .99 }] },
  submitDisabled: { opacity: .54 },
  submitText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  submitArrow: { color: '#8fe3de', fontSize: 17, fontWeight: '800' },
  cardFoot: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 20 },
  cardFootText: { color: '#8995a6', fontSize: 10 },
  supportLink: { color: '#3678bf', fontSize: 10, fontWeight: '700' },
  privacy: { marginTop: 14, paddingHorizontal: 8, color: '#8b98aa', textAlign: 'center', fontSize: 10, lineHeight: 16 },
  footer: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#e5ebf3' },
  footerText: { color: '#8a97a9', fontSize: 10 },
});
