/* eslint-disable react-hooks/set-state-in-effect -- Screen data fetching intentionally initializes view state from effects. */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AdminMobileNav } from '../components/AdminMobileNav';
import { EntranceView } from '../components/EntranceView';
import { ServerMessage, userMessage } from '../lib/errors';

const API = Platform.select({ web: '/api/v1', default: process.env.EXPO_PUBLIC_API_BASE_URL?.replace('/identity', '') ?? `http://${Platform.OS === 'android' ? '10.0.2.2' : 'localhost'}:8081/v1` })!;
const IDENTITY = `${API}/identity`;
function newIdempotencyKey() {
  return `sga-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}
type Period = { periodId: string; code: string; name: string; startDate: string; endDate: string; status: 'PLANEADO' | 'ACTIVO' | 'CERRADO' };
type Course = { courseId: string; periodId: string; periodCode: string; periodName: string; periodStatus: Period['status']; teacherPersonId: string | null; code: string; name: string; credits: number; capacity: number; enrolled: number; status: 'CREADO' | 'DISPONIBLE' | 'INACTIVO' };
type Enrollment = { enrollmentId: string; courseId: string; studentPersonId: string; status: 'ACTIVA' | 'CANCELADA'; enrolledAt: string; cancelledAt: string | null };
type Brand = { institutionName: string; logoUrl: string | null; primaryColor: string; accentColor: string };
type Confirmation = { title: string; message: string; confirmLabel: string; destructive?: boolean; onConfirm: () => void };
type Section = 'periods' | 'courses' | 'enrollments';
const sections: { id: Section; label: string }[] = [{ id: 'periods', label: 'Períodos' }, { id: 'courses', label: 'Cursos' }, { id: 'enrollments', label: 'Matrículas y listas' }];
const csrfHeaders = (token: string) => ({ 'X-CSRF-Token': token, ...(Platform.OS === 'web' ? {} : { 'X-SGA-Native-Client': 'true' }) });

export default function AcademicScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ section?: string }>();
  const desktop = useWindowDimensions().width >= 1000;
  const [section, setSection] = useState<Section>(() => sections.some(item => item.id === params.section) ? params.section as Section : 'periods');
  const [brand, setBrand] = useState<Brand>({ institutionName: 'SGA', logoUrl: null, primaryColor: '#2172b9', accentColor: '#38a886' });
  const [periods, setPeriods] = useState<Period[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [selectedCourse, setSelectedCourse] = useState('');
  const [csrf, setCsrf] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [message, setMessage] = useState('');
  const [formKind, setFormKind] = useState<'' | 'period' | 'course'>('');
  const [editingPeriod, setEditingPeriod] = useState<Period | null>(null);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [periodId, setPeriodId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [teacherPersonId, setTeacherPersonId] = useState('');
  const [credits, setCredits] = useState('3');
  const [capacity, setCapacity] = useState('30');
  const [studentPersonId, setStudentPersonId] = useState('');
  const enrollmentKeys = useRef<Record<string, string>>({});
  const cancellationKeys = useRef<Record<string, string>>({});

  async function request(path: string, init?: RequestInit) {
    const response = await fetch(`${API}${path}`, { credentials: 'include', ...init });
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new ServerMessage(payload?.message ?? 'No fue posible completar la operación.');
    return payload;
  }

  async function load() {
    setLoading(true);
    try {
      const sessionResponse = await fetch(`${IDENTITY}/sessions/me`, { credentials: 'include' });
      if (!sessionResponse.ok) { router.replace('/'); return; }
      const current = await sessionResponse.json();
      if (current.role !== 'ADMINISTRADOR') { setMessage('Esta sección está disponible para administración.'); setLoading(false); return; }
      setCsrf(current.csrfToken);
      const [periodResult, courseResult] = await Promise.all([request('/academic/periods'), request('/academic/courses')]);
      setPeriods(periodResult.items ?? []); setCourses(courseResult.items ?? []);
      const nextCourseId = selectedCourse || courseResult.items.find((item: Course) => item.status === 'DISPONIBLE')?.courseId || courseResult.items[0]?.courseId || '';
      if (nextCourseId) {
        setSelectedCourse(nextCourseId);
        const roster = await request(`/academic/courses/${nextCourseId}/enrollments`);
        setEnrollments(roster.items ?? []);
      } else setEnrollments([]);
      setMessage('');
    } catch (error) { setMessage(userMessage(error, 'No se pudo conectar con el servicio académico.')); }
    finally { setLoading(false); }
  }

  // Load the view once on entry; load() updates state after its network requests.
  // Boot load runs once when the academic workspace opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, []);
  // Sync URL navigation with the selected academic section.
  useEffect(() => { if (sections.some(item => item.id === params.section)) setSection(params.section as Section); }, [params.section]);
  useEffect(() => { void fetch(`${IDENTITY}/branding`).then(response => response.ok ? response.json() : null).then(value => { if (value?.institutionName) setBrand(value); }).catch(() => {}); }, []);
  useEffect(() => {
    if (!selectedCourse) { setEnrollments([]); return; }
    void request(`/academic/courses/${selectedCourse}/enrollments`).then(result => setEnrollments(result.items ?? [])).catch(error => setMessage(userMessage(error, 'No se pudo cargar la lista de clase.')));
  }, [selectedCourse]);

  function openPeriod(period?: Period) {
    setEditingPeriod(period ?? null); setEditingCourse(null); setFormKind('period');
    setCode(period?.code ?? ''); setName(period?.name ?? ''); setStartDate(period?.startDate ?? ''); setEndDate(period?.endDate ?? '');
  }
  function openCourse(course?: Course) {
    const defaultPeriod = periods.find(item => item.status === 'ACTIVO') ?? periods[0];
    setEditingCourse(course ?? null); setEditingPeriod(null); setFormKind('course');
    setPeriodId(course?.periodId ?? defaultPeriod?.periodId ?? ''); setCode(course?.code ?? ''); setName(course?.name ?? '');
    setTeacherPersonId(course?.teacherPersonId ?? ''); setCredits(String(course?.credits ?? 3)); setCapacity(String(course?.capacity ?? 30));
  }

  async function save() {
    setSaving(true); setMessage('');
    try {
      if (formKind === 'period') {
        const body = JSON.stringify({ code, name, startDate, endDate });
        await request(editingPeriod ? `/academic/periods/${editingPeriod.periodId}` : '/academic/periods', { method: editingPeriod ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json', ...csrfHeaders(csrf) }, body });
      } else {
        const body = JSON.stringify({ periodId, teacherPersonId: teacherPersonId || null, code, name, credits: Number(credits), capacity: Number(capacity) });
        await request(editingCourse ? `/academic/courses/${editingCourse.courseId}` : '/academic/courses', { method: editingCourse ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json', ...csrfHeaders(csrf) }, body });
      }
      setFormKind(''); await load(); setMessage('Cambios guardados correctamente.');
    } catch (error) { setMessage(userMessage(error, 'No se pudo guardar.')); }
    finally { setSaving(false); }
  }

  async function changeStatus(path: string, status: string, success: string) {
    setMessage('');
    try { await request(path, { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...csrfHeaders(csrf) }, body: JSON.stringify({ status }) }); await load(); setMessage(success); }
    catch (error) { setMessage(userMessage(error, 'No se pudo cambiar el estado.')); }
  }

  function askStatusChange(title: string, message: string, path: string, status: string, success: string, destructive = false) {
    setConfirmation({ title, message, confirmLabel: destructive ? 'Continuar' : 'Confirmar', destructive, onConfirm: () => { setConfirmation(null); void changeStatus(path, status, success); } });
  }

  async function addEnrollment() {
    setSaving(true); setMessage('');
    const requestId = `${selectedCourse}:${studentPersonId.trim()}`;
    const idempotencyKey = enrollmentKeys.current[requestId] ?? (enrollmentKeys.current[requestId] = newIdempotencyKey());
    try {
      const result = await request(`/academic/courses/${selectedCourse}/enrollments`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey, ...csrfHeaders(csrf) }, body: JSON.stringify({ studentPersonId }) });
      delete enrollmentKeys.current[requestId];
      const aviso = `Matrícula ${result.enrollmentId} confirmada. El cupo se reservó correctamente.`;
      setStudentPersonId(''); await load(); setMessage(aviso);
    } catch (error) { setMessage(userMessage(error, 'No se pudo matricular al estudiante.')); }
    finally { setSaving(false); }
  }

  async function cancelEnrollment(item: Enrollment) {
    const idempotencyKey = cancellationKeys.current[item.enrollmentId] ?? (cancellationKeys.current[item.enrollmentId] = newIdempotencyKey());
    try { await request(`/academic/enrollments/${item.enrollmentId}/cancel`, { method: 'PATCH', headers: { 'Idempotency-Key': idempotencyKey, ...csrfHeaders(csrf) } }); delete cancellationKeys.current[item.enrollmentId]; await load(); setMessage('Matrícula cancelada y cupo liberado.'); }
    catch (error) { setMessage(userMessage(error, 'No se pudo cancelar la matrícula.')); }
  }

  function askCancelEnrollment(item: Enrollment) {
    setConfirmation({ title: 'Cancelar matrícula', message: `Se cancelará la matrícula de la persona ${item.studentPersonId} y se liberará el cupo.`, confirmLabel: 'Cancelar matrícula', destructive: true, onConfirm: () => { setConfirmation(null); void cancelEnrollment(item); } });
  }

  async function signOut() {
    try { await fetch(`${IDENTITY}/sessions/current`, { method: 'DELETE', credentials: 'include', headers: csrfHeaders(csrf) }); }
    finally { router.replace('/'); }
  }

  const title = section === 'periods' ? 'Períodos académicos' : section === 'courses' ? 'Oferta académica' : 'Matrículas y listas de clase';
  const actionTitle = section === 'periods' ? '+ Nuevo período' : section === 'courses' ? '+ Nuevo curso' : '';

  return <EntranceView style={styles.root}>
    <View style={[styles.topbar,!desktop&&styles.topbarMobile]}><View style={styles.brand}>{brand.logoUrl ? <Image accessibilityLabel="Logotipo institucional" source={{uri:brand.logoUrl}} style={styles.logo}/> : <View style={[styles.mark,{backgroundColor:brand.primaryColor}]}><Text style={styles.markText}>{brand.institutionName.slice(0,1).toUpperCase()}</Text></View>}<Text style={styles.brandTitle}>{brand.institutionName}</Text><Text style={styles.brandSub}>Administración</Text></View><View style={[styles.topActions, !desktop && styles.topActionsMobile]}><Text style={styles.adminPill}>ADMINISTRADORA</Text>{desktop && <Text style={styles.userName}>Laura Restrepo</Text>}<Pressable accessibilityRole="button" accessibilityLabel="Cerrar sesión" onPress={() => void signOut()}><Text style={styles.signOut}>Cerrar sesión</Text></Pressable></View></View>
    {!desktop && <AdminMobileNav active={section === 'enrollments' ? 'enrollments' : 'academic'} />}
    <View style={[styles.layout, !desktop && styles.layoutMobile]}>
      {desktop && <View style={styles.sidebar}><Text style={styles.group}>PERSONAS</Text><SideLink label="Estudiantes y docentes" onPress={() => router.push('/people')}/><SideLink label="Cuentas y roles" onPress={() => router.push('/accounts')}/><Text style={styles.group}>OFERTA ACADÉMICA</Text><SideLink label="Períodos" active={section === 'periods'} onPress={() => setSection('periods')}/><SideLink label="Cursos" active={section === 'courses'} onPress={() => setSection('courses')}/><Text style={styles.group}>MATRÍCULA</Text><SideLink label="Matricular" active={section === 'enrollments'} onPress={() => setSection('enrollments')}/><SideLink label="Listas de clase" active={section === 'enrollments'} onPress={() => setSection('enrollments')}/></View>}
      <ScrollView style={[styles.content,!desktop&&styles.contentMobile]} contentContainerStyle={[styles.contentInner, !desktop && styles.contentInnerMobile]} keyboardShouldPersistTaps="handled">
        <Text style={styles.breadcrumb}>Panel › Oferta académica</Text>
        <View style={[styles.headingRow,!desktop&&styles.headingRowMobile]}><View style={styles.headingCopy}><Text accessibilityRole="header" style={styles.title}>{title}</Text><Text style={styles.subtitle}>Gestiona períodos, cursos, cupos y listas de clase.</Text></View>{actionTitle ? <Pressable accessibilityRole="button" accessibilityLabel={actionTitle.replace('+ ', '')} style={[styles.primaryButton,{backgroundColor:brand.primaryColor},!desktop&&styles.primaryButtonMobile]} onPress={() => section === 'periods' ? openPeriod() : openCourse()}><Text style={styles.primaryText}>{actionTitle}</Text></Pressable> : null}</View>
        {!desktop && <View style={styles.tabs}>{sections.map(item => <Pressable accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: section === item.id }} key={item.id} onPress={() => setSection(item.id)} style={[styles.tab, section === item.id && styles.tabActive]}><Text style={[styles.tabText, section === item.id && styles.tabTextActive]}>{item.label}</Text></Pressable>)}</View>}
        <Info title={section === 'enrollments' ? 'El sistema valida cada matrícula antes de confirmar.' : 'La oferta se publica por período académico.'} text={section === 'enrollments' ? 'Se verifica que el período y el curso estén activos, que el estudiante exista y esté activo, que haya cupo y que no supere siete cursos.' : 'Solo puede haber un período activo. Publicar un curso requiere un período activo y la asignación de docentes se valida contra Personas.'}/>
        {message ? <Text accessibilityRole="alert" style={styles.notice}>{message}</Text> : null}
        {formKind ? <View style={styles.card}><View style={styles.headingRow}><Text style={styles.sectionTitle}>{formKind === 'period' ? editingPeriod ? 'Editar período' : 'Crear período' : editingCourse ? 'Editar curso' : 'Crear curso'}</Text><Pressable accessibilityRole="button" onPress={() => setFormKind('')}><Text style={styles.link}>Cancelar</Text></Pressable></View>
          {formKind === 'period' ? <><Field label="Código" placeholder="2026-2" value={code} onChangeText={setCode}/><Field label="Nombre" placeholder="Segundo semestre 2026" value={name} onChangeText={setName}/><View style={[styles.fields, !desktop && styles.fieldsMobile]}><Field label="Fecha de inicio · AAAA-MM-DD" placeholder="2026-07-20" value={startDate} onChangeText={setStartDate}/><Field label="Fecha de cierre · AAAA-MM-DD" placeholder="2026-12-10" value={endDate} onChangeText={setEndDate}/></View></> : <>
            <Text style={styles.label}>Período</Text><View style={styles.chips}>{periods.map(item => <Chip key={item.periodId} label={`${item.code} · ${item.status}`} active={periodId === item.periodId} onPress={() => setPeriodId(item.periodId)}/>)}</View>
            <View style={[styles.fields, !desktop && styles.fieldsMobile]}><Field label="Código del curso" placeholder="MAT-101" value={code} onChangeText={setCode}/><Field label="Nombre del curso" placeholder="Matemáticas I" value={name} onChangeText={setName}/></View>
            <View style={[styles.fields, !desktop && styles.fieldsMobile]}><Field label="ID de persona docente (opcional)" placeholder="ID de docente" value={teacherPersonId} onChangeText={setTeacherPersonId} keyboardType="numeric"/><Field label="Créditos" placeholder="3" value={credits} onChangeText={setCredits} keyboardType="numeric"/><Field label="Cupo" placeholder="30" value={capacity} onChangeText={setCapacity} keyboardType="numeric"/></View>
          </>}
          <Pressable accessibilityRole="button" style={[styles.primaryButton,{backgroundColor:brand.primaryColor}, saving && styles.disabled]} disabled={saving} onPress={() => void save()}><Text style={styles.primaryText}>{saving ? 'Guardando…' : 'Guardar cambios'}</Text></Pressable>
        </View> : null}
        {loading ? <ActivityIndicator accessibilityLabel="Cargando información" color="#286fc0" style={{ margin: 30 }}/> : section === 'periods' ? <View style={styles.listCard}><View style={styles.tableIntro}><Text style={styles.introText}>{periods.length} períodos registrados</Text></View>{desktop && <View style={styles.tableHead}><Text style={[styles.th, styles.periodCol]}>PERÍODO</Text><Text style={[styles.th, styles.dateCol]}>VIGENCIA</Text><Text style={[styles.th, styles.statusCol]}>ESTADO</Text><Text style={[styles.th, styles.actionCol]}>ACCIONES</Text></View>}{periods.map(item => <View key={item.periodId} style={[styles.row, !desktop && styles.rowMobile]}><View style={styles.periodCol}><Text style={styles.rowTitle}>{item.name}</Text><Text style={styles.meta}>{item.code}</Text></View><Text style={[styles.dateCol, styles.cell]}>{item.startDate} — {item.endDate}</Text><View style={styles.statusCol}><Pill label={item.status}/></View><View style={[styles.actionCol, !desktop && styles.actionsMobile]}><Pressable accessibilityRole="button" accessibilityLabel={`Editar el período ${item.code}`} onPress={() => openPeriod(item)}><Text style={styles.link}>Editar</Text></Pressable>{item.status !== 'ACTIVO' && item.status !== 'CERRADO' && <Pressable accessibilityRole="button" accessibilityLabel={`Activar el período ${item.code}`} onPress={() => askStatusChange('Activar período', `El período ${item.code} quedará activo para la operación académica.`, `/academic/periods/${item.periodId}/status`, 'ACTIVO', 'Período activado.')}><Text style={styles.link}>Activar</Text></Pressable>}{item.status === 'ACTIVO' && <Pressable accessibilityRole="button" accessibilityLabel={`Cerrar el período ${item.code}`} onPress={() => askStatusChange('Cerrar período', `Se cerrará ${item.code}. Revisa que el registro de notas y matrículas esté completo.`, `/academic/periods/${item.periodId}/status`, 'CERRADO', 'Período cerrado.', true)}><Text style={styles.danger}>Cerrar</Text></Pressable>}</View></View>)}{!periods.length && <Text style={styles.empty}>Aún no hay períodos académicos.</Text>}</View>
          : section === 'courses' ? <View style={styles.listCard}><View style={styles.tableIntro}><Text style={styles.introText}>{courses.length} cursos · {courses.reduce((sum, item) => sum + item.enrolled, 0)} matrículas activas</Text></View>{desktop && <View style={styles.tableHead}><Text style={[styles.th, styles.courseCol]}>CURSO</Text><Text style={[styles.th, styles.periodSmallCol]}>PERÍODO</Text><Text style={[styles.th, styles.capacityCol]}>OCUPACIÓN</Text><Text style={[styles.th, styles.statusCol]}>ESTADO</Text><Text style={[styles.th, styles.actionCol]}>ACCIONES</Text></View>}{courses.map(item => <View key={item.courseId} style={[styles.row, !desktop && styles.rowMobile]}><View style={styles.courseCol}><Text style={styles.rowTitle}>{item.name}</Text><Text style={styles.meta}>{item.code} · {item.credits} créditos{item.teacherPersonId ? ` · Docente ID ${item.teacherPersonId}` : ' · Sin docente asignado'}</Text></View><Text style={[styles.periodSmallCol, styles.cell]}>{item.periodCode}</Text><View style={styles.capacityCol}><Text style={styles.cell}>{item.enrolled} / {item.capacity}</Text><View style={styles.progress}><View style={[styles.progressFill, { width: `${Math.min(100, item.capacity ? item.enrolled / item.capacity * 100 : 0)}%`, backgroundColor:brand.accentColor }]}/></View></View><View style={styles.statusCol}><Pill label={item.status}/></View><View style={[styles.actionCol, !desktop && styles.actionsMobile]}><Pressable accessibilityRole="button" accessibilityLabel={`Editar el curso ${item.code}`} onPress={() => openCourse(item)}><Text style={styles.link}>Editar</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Cortes de evaluación de ${item.code}`} onPress={() => router.push(`/grading?courseId=${item.courseId}`)}><Text style={styles.link}>Cortes</Text></Pressable>{item.status === 'CREADO' && <Pressable accessibilityRole="button" accessibilityLabel={`Publicar el curso ${item.code}`} onPress={() => askStatusChange('Publicar curso', `${item.name} quedará disponible para matrícula.`, `/academic/courses/${item.courseId}/status`, 'DISPONIBLE', 'Curso publicado.')}><Text style={styles.link}>Publicar</Text></Pressable>}{item.status === 'DISPONIBLE' && <Pressable accessibilityRole="button" accessibilityLabel={`Matricular estudiantes en ${item.code}`} onPress={() => { setSelectedCourse(item.courseId); setSection('enrollments'); }}><Text style={styles.link}>Matricular</Text></Pressable>}{item.status !== 'INACTIVO' && <Pressable accessibilityRole="button" onPress={() => askStatusChange('Inactivar curso', `Se ocultará ${item.name} de la oferta académica.`, `/academic/courses/${item.courseId}/status`, 'INACTIVO', 'Curso inactivado.', true)}><Text style={styles.danger}>Inactivar</Text></Pressable>}</View></View>)}{!courses.length && <Text style={styles.empty}>Crea períodos y cursos para preparar la oferta académica.</Text>}</View>
          : <><View style={[styles.card, styles.enrollCard]}><View style={styles.flex}><Text style={styles.label}>Curso disponible</Text><View style={styles.chips}>{courses.filter(item => item.status === 'DISPONIBLE').map(item => <Chip key={item.courseId} label={`${item.code} · ${item.enrolled}/${item.capacity}`} active={selectedCourse === item.courseId} onPress={() => setSelectedCourse(item.courseId)}/>)}</View></View><Field label="ID de persona estudiante" placeholder="ID del estudiante activo" value={studentPersonId} onChangeText={setStudentPersonId} keyboardType="numeric"/><Pressable accessibilityRole="button" style={[styles.primaryButton,{backgroundColor:brand.primaryColor}, (!selectedCourse || saving) && styles.disabled]} disabled={!selectedCourse || saving} onPress={() => void addEnrollment()}><Text style={styles.primaryText}>{saving ? 'Procesando…' : 'Confirmar matrícula'}</Text></Pressable></View>
            <View style={styles.listCard}><View style={styles.tableIntro}><Text style={styles.introText}>Lista de clase · {courses.find(item => item.courseId === selectedCourse)?.code ?? 'Selecciona un curso'}</Text></View>{desktop && <View style={styles.tableHead}><Text style={[styles.th, styles.studentCol]}>ESTUDIANTE</Text><Text style={[styles.th, styles.dateCol]}>FECHA DE REGISTRO</Text><Text style={[styles.th, styles.statusCol]}>ESTADO</Text><Text style={[styles.th, styles.actionCol]}>ACCIONES</Text></View>}{enrollments.map(item => <View key={item.enrollmentId} style={[styles.row, !desktop && styles.rowMobile]}><View style={styles.studentCol}><Text style={styles.rowTitle}>Persona ID {item.studentPersonId}</Text><Text style={styles.meta}>Matrícula {item.enrollmentId}</Text></View><Text style={[styles.dateCol, styles.cell]}>{new Date(item.enrolledAt).toLocaleString()}</Text><View style={styles.statusCol}><Pill label={item.status}/></View><View style={[styles.actionCol, !desktop && styles.actionsMobile]}>{item.status === 'ACTIVA' && <Pressable accessibilityRole="button" accessibilityLabel={`Cancelar matrícula de persona ${item.studentPersonId}`} onPress={() => askCancelEnrollment(item)}><Text style={styles.danger}>Cancelar</Text></Pressable>}</View></View>)}{!enrollments.length && <Text style={styles.empty}>Selecciona un curso publicado; su lista de clase aparecerá aquí.</Text>}</View></>}
        <Text style={styles.footer}>Las matrículas se confirman con validación de cupo y se conserva el historial al cancelar.</Text>
      </ScrollView>
    </View>
    <ConfirmDialog visible={confirmation !== null} title={confirmation?.title ?? ''} message={confirmation?.message ?? ''} confirmLabel={confirmation?.confirmLabel} destructive={confirmation?.destructive} onCancel={() => setConfirmation(null)} onConfirm={() => confirmation?.onConfirm()} />
  </EntranceView>;
}

function SideLink({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) { return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: Boolean(active) }} onPress={onPress} style={[styles.sideLink, active && styles.sideActive]}><View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.sideDot, active && styles.sideDotActive]}/><Text style={[styles.sideText, active && styles.sideTextActive]}>{label}</Text></Pressable>; }
function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) { return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} style={styles.input} {...props}/></View>; }
function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) { return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={onPress} style={[styles.chip, active && styles.chipActive]}><Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text></Pressable>; }
function Pill({ label }: { label: string }) { const green = label === 'ACTIVO' || label === 'DISPONIBLE' || label === 'ACTIVA'; const gold = label === 'PLANEADO' || label === 'CREADO'; return <Text accessibilityLabel={`Estado: ${label}`} style={[styles.pill, green ? styles.pillGreen : gold ? styles.pillGold : styles.pillGray]}>{label}</Text>; }
function Info({ title, text }: { title: string; text: string }) { return <View style={styles.info}><Text style={styles.infoMark}>i</Text><View style={styles.infoContent}><Text style={styles.infoTitle}>{title}</Text><Text style={styles.infoText}>{text}</Text></View></View>; }

const styles = StyleSheet.create({
  root:{flex:1,width:'100%',minWidth:0,backgroundColor:'#f3f6fb'}, topbar:{height:62,paddingHorizontal:24,backgroundColor:'#fff',flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderBottomColor:'#e4eaf2'},topbarMobile:{height:'auto',minHeight:96,paddingHorizontal:14,paddingVertical:10,flexDirection:'column',alignItems:'stretch',justifyContent:'center',gap:10}, brand:{flexDirection:'row',alignItems:'center',gap:10,minWidth:0,flexWrap:'wrap'},mark:{width:34,height:34,borderRadius:11,backgroundColor:'#2172b9',alignItems:'center',justifyContent:'center',elevation:5},logo:{width:34,height:34,borderRadius:10,resizeMode:'contain'},markText:{color:'#fff',fontWeight:'900',fontSize:15},brandTitle:{color:'#193354',fontWeight:'900',fontSize:16},brandSub:{color:'#77869c',fontSize:12},topActions:{flexDirection:'row',alignItems:'center',gap:16},topActionsMobile:{width:'100%',justifyContent:'space-between',flexWrap:'wrap',gap:8},adminPill:{color:'#2769b6',backgroundColor:'#eff6ff',overflow:'hidden',borderWidth:1,borderColor:'#d9e9fc',borderRadius:18,paddingHorizontal:11,paddingVertical:6,fontSize:10,fontWeight:'800'},userName:{color:'#586a82',fontSize:11},signOut:{color:'#77869c',fontSize:11},
  layout:{flex:1,flexDirection:'row'},layoutMobile:{width:'100%',flexDirection:'column'},sidebar:{width:212,paddingHorizontal:10,paddingVertical:16,backgroundColor:'#12243e',borderRightWidth:1,borderRightColor:'#0d1b30'},group:{marginTop:12,marginBottom:7,paddingHorizontal:7,color:'#8697ae',fontSize:8,fontWeight:'800',letterSpacing:1.2},sideLink:{height:36,flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:8,borderRadius:9},sideActive:{backgroundColor:'#1c3658',borderLeftWidth:3,borderLeftColor:'#49a8e8'},sideDot:{width:8,height:8,borderWidth:1,borderColor:'#8da1bc',borderRadius:5},sideDotActive:{backgroundColor:'#56d2c1',borderColor:'#56d2c1'},sideText:{color:'#c0cad9',fontSize:11},sideTextActive:{color:'#fff',fontWeight:'800'},
  content:{flex:1,minWidth:0},contentMobile:{width:'100%'},contentInner:{flexGrow:1,paddingHorizontal:26,paddingTop:22,width:'100%',minWidth:0,paddingBottom:30},contentInnerMobile:{paddingHorizontal:14,paddingTop:14,paddingBottom:24},breadcrumb:{marginBottom:12,color:'#8090a6',fontSize:10},headingRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,marginBottom:15},headingRowMobile:{alignItems:'stretch',flexDirection:'column',gap:10},headingCopy:{flex:1,minWidth:0},title:{color:'#1c304c',fontSize:25,fontWeight:'900',letterSpacing:-.8},subtitle:{marginTop:3,color:'#77869c',fontSize:12},primaryButton:{minHeight:40,paddingHorizontal:15,borderRadius:9,backgroundColor:'#1e4a80',alignItems:'center',justifyContent:'center',alignSelf:'flex-start'},primaryButtonMobile:{width:'100%',alignSelf:'stretch'},primaryText:{color:'#fff',fontSize:11,fontWeight:'800'},disabled:{opacity:.55},tabs:{flexDirection:'row',flexWrap:'wrap',gap:7,marginBottom:12},tab:{paddingHorizontal:11,paddingVertical:9,borderRadius:20,borderWidth:1,borderColor:'#dbe4ef',backgroundColor:'#fff'},tabActive:{backgroundColor:'#e8f2ff',borderColor:'#b6d1f1'},tabText:{fontSize:10,color:'#687b94'},tabTextActive:{fontWeight:'800',color:'#1e5d9f'},
  info:{flexDirection:'row',gap:11,marginBottom:13,paddingHorizontal:14,paddingVertical:9,borderLeftWidth:3,borderLeftColor:'#3488d5',borderRadius:10,backgroundColor:'#e1edf9'},infoMark:{color:'#1e4a80',fontWeight:'900',fontSize:14},infoContent:{flex:1,minWidth:0},infoTitle:{color:'#1d3e69',fontSize:11,fontWeight:'800'},infoText:{marginTop:4,color:'#405c7c',fontSize:10,lineHeight:16},notice:{marginVertical:9,color:'#345979',fontSize:11},card:{marginBottom:10,padding:14,borderWidth:1,borderColor:'#e1e8f1',borderRadius:12,backgroundColor:'#fff'},sectionTitle:{color:'#203550',fontWeight:'800',fontSize:16},fields:{flexDirection:'row',gap:10},fieldsMobile:{flexDirection:'column'},field:{flex:1,minWidth:120,marginBottom:8},label:{color:'#334761',fontWeight:'700',fontSize:10},input:{minHeight:42,paddingHorizontal:11,marginTop:6,marginBottom:4,borderWidth:1,borderColor:'#d9e2ee',borderRadius:8,backgroundColor:'#fff',color:'#253a57',fontSize:11,outlineOffset:2} as never,flex:{flex:1},chips:{flexDirection:'row',flexWrap:'wrap',gap:6,marginVertical:7},chip:{borderWidth:1,borderColor:'#dbe4ef',borderRadius:18,paddingHorizontal:10,paddingVertical:7,backgroundColor:'#f9fbfd'},chipActive:{backgroundColor:'#e9f3ff',borderColor:'#b8d4f4'},chipText:{color:'#687b94',fontSize:9},chipTextActive:{color:'#1e5d9f',fontWeight:'800'},link:{color:'#2469ac',fontSize:9,textDecorationLine:'underline'},danger:{color:'#af5861',fontSize:9,textDecorationLine:'underline'},
  listCard:{flexGrow:1,marginTop:4,overflow:'hidden',borderWidth:1,borderColor:'#dfe7f1',borderRadius:13,backgroundColor:'#fff'},tableIntro:{paddingHorizontal:14,paddingVertical:9},introText:{color:'#6f7d91',fontSize:10},tableHead:{flexDirection:'row',alignItems:'center',paddingVertical:11,paddingHorizontal:12,backgroundColor:'#f4f7fb',borderTopWidth:1,borderBottomWidth:1,borderColor:'#e1e8f1'},th:{color:'#75849a',fontSize:8,fontWeight:'800',letterSpacing:.5},row:{minHeight:46,flexDirection:'row',alignItems:'center',paddingHorizontal:12,paddingVertical:10,borderBottomWidth:1,borderBottomColor:'#e7edf4',gap:9},rowMobile:{flexWrap:'wrap'},periodCol:{flex:2},dateCol:{flex:1.5},statusCol:{flex:.8},actionCol:{flex:1.3,flexDirection:'row',justifyContent:'flex-end',gap:10},courseCol:{flex:2.2},periodSmallCol:{flex:.7},capacityCol:{flex:1},studentCol:{flex:1.8},actionsMobile:{flex:1,justifyContent:'flex-start'},rowTitle:{color:'#21344f',fontWeight:'700',fontSize:10},meta:{marginTop:4,color:'#8290a3',fontSize:9},cell:{color:'#344860',fontSize:10},pill:{alignSelf:'flex-start',paddingHorizontal:9,paddingVertical:5,borderRadius:16,fontSize:8,fontWeight:'800',overflow:'hidden'},pillGreen:{color:'#27804a',backgroundColor:'#e8f6ed'},pillGold:{color:'#946900',backgroundColor:'#fff5d9'},pillGray:{color:'#69717c',backgroundColor:'#f0f2f4'},progress:{height:4,marginTop:5,backgroundColor:'#ecf0f4',borderRadius:3,overflow:'hidden'},progressFill:{height:4,backgroundColor:'#38a886'},empty:{paddingVertical:56,paddingHorizontal:28,textAlign:'center',color:'#8190a5',fontSize:11},enrollCard:{gap:9},footer:{marginTop:13,color:'#8a97a9',fontSize:9}
});
