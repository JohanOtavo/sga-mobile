/* eslint-disable react-hooks/exhaustive-deps -- Screen data fetching intentionally initializes view state from effects. */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ServerMessage, userMessage } from '../lib/errors';

const API = Platform.select({ web: '/api/v1', default: process.env.EXPO_PUBLIC_API_BASE_URL?.replace('/identity', '') ?? `http://${Platform.OS === 'android' ? '10.0.2.2' : 'localhost'}:8081/v1` })!;
const csrfHeaders = (token: string) => ({ 'X-CSRF-Token': token, ...(Platform.OS === 'web' ? {} : { 'X-SGA-Native-Client': 'true' }) });
type Course = { courseId: string; code: string; name: string; periodName: string };
type Cut = { cutId?: string; number?: number; weight: string; description: string };

export default function GradingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ courseId?: string }>();
  const desktop = useWindowDimensions().width >= 760;
  const [courses, setCourses] = useState<Course[]>([]);
  const [selected, setSelected] = useState(params.courseId ?? '');
  const [cuts, setCuts] = useState<Cut[]>([]);
  const [csrf, setCsrf] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingCuts, setLoadingCuts] = useState(false);
  const [saving, setSaving] = useState(false);
  const [canEdit, setCanEdit] = useState(true);
  const [gradeCount, setGradeCount] = useState(0);
  const [message, setMessage] = useState('');
  const weightTotal = cuts.reduce((sum, cut) => sum + (Number(cut.weight) || 0), 0);
  const totalValid = Math.abs(weightTotal - 100) < 0.001;

  async function request(path: string, init?: RequestInit) {
    const response = await fetch(`${API}${path}`, { credentials: 'include', ...init });
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new ServerMessage(payload?.message ?? 'No fue posible completar la operación.');
    return payload;
  }

  async function loadCuts(courseId: string) {
    setSelected(courseId);
    setLoadingCuts(true);
    setMessage('');
    try {
      const data = await request(`/academic/courses/${courseId}/cuts`);
      setCanEdit(data.canEdit);
      setGradeCount(data.gradeCount);
      setCuts(data.items?.length ? data.items.map((cut: Cut) => ({ ...cut, weight: String(cut.weight) })) : [
        { weight: '40', description: 'Primer corte' },
        { weight: '30', description: 'Segundo corte' },
        { weight: '30', description: 'Tercer corte' },
      ]);
    } catch (error) {
      setMessage(userMessage(error, 'No se cargaron los cortes.'));
    } finally {
      setLoadingCuts(false);
    }
  }

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const session = await fetch(`${API}/identity/sessions/me`, { credentials: 'include' });
        if (!session.ok) { router.replace('/'); return; }
        const current = await session.json();
        if (current.role !== 'ADMINISTRADOR') {
          router.replace(current.role === 'DOCENTE' ? '/teacher' : current.role === 'ESTUDIANTE' ? '/student' : '/');
          return;
        }
        setCsrf(current.csrfToken ?? '');
        const result = await request('/academic/courses');
        if (!mounted) return;
        setCourses(result.items ?? []);
        const initialCourse = params.courseId && result.items.some((course: Course) => course.courseId === params.courseId)
          ? params.courseId : result.items[0]?.courseId;
        if (initialCourse) await loadCuts(initialCourse);
      } catch (error) {
        if (mounted) setMessage(userMessage(error, 'Error de conexión.'));
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  function changeCut(index: number, key: keyof Cut, value: string) {
    setCuts(current => current.map((cut, row) => row === index ? { ...cut, [key]: value } : cut));
  }

  function addCut() {
    if (cuts.length < 10) setCuts(current => [...current, { weight: '', description: '' }]);
  }

  async function save() {
    setSaving(true);
    setMessage('');
    try {
      await request(`/academic/courses/${selected}/cuts`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...csrfHeaders(csrf) },
        body: JSON.stringify({ items: cuts.map(({ weight, description }) => ({ weight: Number(weight), description })) }),
      });
      await loadCuts(selected);
      setMessage('Ponderaciones guardadas correctamente.');
    } catch (error) {
      setMessage(userMessage(error, 'No se pudieron guardar los cortes.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.content, !desktop && styles.contentMobile]} keyboardShouldPersistTaps="handled">
      <Pressable accessibilityRole="button" accessibilityLabel="Volver a cursos" onPress={() => router.replace('/academic?section=courses')} style={styles.backButton}>
        <Text style={styles.link}>← Volver a cursos</Text>
      </Pressable>
      <Text style={styles.eyebrow}>CONFIGURACIÓN ACADÉMICA</Text>
      <Text accessibilityRole="header" style={styles.title}>Cortes y ponderaciones</Text>
      <Text style={styles.subtitle}>Define la estructura de evaluación del curso. Los porcentajes deben sumar exactamente 100%.</Text>
      {message ? <Text accessibilityRole="alert" style={styles.message}>{message}</Text> : null}
      {loading ? <ActivityIndicator accessibilityLabel="Cargando cursos" color="#2474ba" style={{ margin: 30 }} /> : !courses.length ? (
        <View style={styles.card}><Text style={styles.empty}>Crea un curso antes de configurar sus cortes.</Text></View>
      ) : (
        <>
          <Text accessibilityRole="header" style={styles.label}>Curso</Text>
          <ScrollView horizontal={!desktop} contentContainerStyle={styles.courseList} showsHorizontalScrollIndicator={false}>
            {courses.map(course => (
              <Pressable key={course.courseId} accessibilityRole="button" accessibilityLabel={`${course.code}, ${course.name}`} accessibilityState={{ selected: selected === course.courseId }} onPress={() => void loadCuts(course.courseId)} style={[styles.course, selected === course.courseId && styles.courseActive]}>
                <Text style={[styles.courseName, selected === course.courseId && styles.courseNameActive]}>{course.code} · {course.name}</Text>
                <Text style={[styles.coursePeriod, selected === course.courseId && styles.coursePeriodActive]}>{course.periodName}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {loadingCuts ? <ActivityIndicator accessibilityLabel="Cargando ponderaciones" color="#2474ba" style={{ margin: 24 }} /> : (
            <View style={styles.card}>
              {canEdit ? <Text style={styles.info}>Puedes cambiar los cortes hasta que se registre la primera nota.</Text> : <Text style={styles.locked}>Edición bloqueada: ya hay {gradeCount} calificaciones guardadas.</Text>}
              {cuts.map((cut, index) => (
                <View key={cut.cutId ?? `new-${index}`} style={[styles.cutRow, !desktop && styles.cutRowMobile]}>
                  <Text accessibilityLabel={`Corte ${index + 1}`} style={styles.number}>Corte {index + 1}</Text>
                  <TextInput accessibilityLabel={`Descripción del corte ${index + 1}`} editable={canEdit} value={cut.description} onChangeText={value => changeCut(index, 'description', value)} placeholder="Descripción" style={[styles.input, styles.descriptionInput]} />
                  <View style={styles.weightField}>
                    <TextInput accessibilityLabel={`Porcentaje del corte ${index + 1}`} editable={canEdit} value={cut.weight} onChangeText={value => changeCut(index, 'weight', value.replace(',', '.'))} keyboardType="decimal-pad" placeholder="0" style={[styles.input, styles.weightInput]} />
                    <Text style={styles.percent}>%</Text>
                  </View>
                </View>
              ))}
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total de ponderaciones</Text>
                <Text accessibilityLabel={`Total ${weightTotal} por ciento`} style={[styles.totalValue, totalValid ? styles.totalValid : styles.totalInvalid]}>{weightTotal.toFixed(2)}%</Text>
              </View>
              <View style={[styles.actions, !desktop && styles.actionsMobile]}>
                <Pressable accessibilityRole="button" accessibilityLabel="Añadir corte de evaluación" disabled={!canEdit || cuts.length >= 10} onPress={addCut} style={[styles.secondaryButton, (!canEdit || cuts.length >= 10) && styles.disabled]}>
                  <Text style={styles.secondaryText}>+ Añadir corte</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Guardar ponderaciones" disabled={!canEdit || saving || !selected || !totalValid} onPress={() => void save()} style={[styles.primaryButton, (!canEdit || saving || !selected || !totalValid) && styles.disabled]}>
                  <Text style={styles.primaryText}>{saving ? 'Guardando…' : 'Guardar ponderaciones'}</Text>
                </Pressable>
              </View>
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f3f6fb' }, content: { width: '100%', maxWidth: 960, alignSelf: 'center', padding: 30, paddingBottom: 48 }, contentMobile: { width: '100%', padding: 16, paddingBottom: 32 },
  backButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 16, paddingRight: 12 }, link: { color: '#246eb4', fontSize: 12, fontWeight: '700' }, eyebrow: { fontSize: 10, color: '#338b96', fontWeight: '800', letterSpacing: 1.2 }, title: { fontSize: 30, fontWeight: '800', color: '#1c304d', marginTop: 7 }, subtitle: { fontSize: 12, lineHeight: 19, color: '#78869b', marginTop: 7, marginBottom: 20 },
  message: { backgroundColor: '#e2f0fc', color: '#28618d', padding: 12, borderRadius: 9, marginBottom: 15 }, label: { fontSize: 11, color: '#344960', fontWeight: '700', marginBottom: 8 }, courseList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }, course: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#dfe7f1', padding: 12, borderRadius: 10, minWidth: 190, maxWidth: 300 }, courseActive: { backgroundColor: '#183153', borderColor: '#183153' }, courseName: { fontSize: 11, color: '#30425a', fontWeight: '700' }, courseNameActive: { color: '#fff' }, coursePeriod: { color: '#78869b', fontSize: 10, marginTop: 5 }, coursePeriodActive: { color: '#d4e3f2' },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e1e8f0', borderRadius: 14, padding: 18 }, info: { color: '#486780', backgroundColor: '#eef6fc', padding: 11, borderRadius: 8, fontSize: 11, marginBottom: 12 }, locked: { color: '#7c621a', backgroundColor: '#fff5d9', padding: 11, borderRadius: 8, fontSize: 11, marginBottom: 12 }, cutRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 }, cutRowMobile: { flexWrap: 'wrap' }, number: { width: 72, color: '#31445d', fontSize: 11, fontWeight: '800' }, input: { height: 44, borderWidth: 1, borderColor: '#d8e1ec', borderRadius: 8, paddingHorizontal: 11, color: '#203550', fontSize: 12 }, descriptionInput: { flex: 1, minWidth: 170 }, weightField: { flexDirection: 'row', alignItems: 'center', gap: 5 }, weightInput: { width: 88, textAlign: 'right' }, percent: { color: '#66768c', fontSize: 12 }, totalRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 12, borderTopWidth: 1, borderColor: '#e8edf3', marginTop: 12, paddingTop: 14 }, totalLabel: { color: '#5f7087', fontSize: 11 }, totalValue: { minWidth: 78, textAlign: 'right', fontSize: 16, fontWeight: '800' }, totalValid: { color: '#218150' }, totalInvalid: { color: '#b04b3c' },
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 18, gap: 10 }, actionsMobile: { flexDirection: 'column-reverse' }, secondaryButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderColor: '#d4dfeb', borderRadius: 9 }, secondaryText: { color: '#31516d', fontSize: 11, fontWeight: '700' }, primaryButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', backgroundColor: '#1b70b7', paddingHorizontal: 16, borderRadius: 9 }, primaryText: { color: '#fff', fontSize: 11, fontWeight: '800' }, disabled: { opacity: 0.45 }, empty: { padding: 24, textAlign: 'center', color: '#728096' },
});
