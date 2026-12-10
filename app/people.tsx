import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AdminMobileNav } from '../components/AdminMobileNav';
import { EntranceView } from '../components/EntranceView';
import { ServerMessage, userMessage } from '../lib/errors';

const API = Platform.select({ web: '/api/v1', default: process.env.EXPO_PUBLIC_API_BASE_URL?.replace('/identity', '') ?? `http://${Platform.OS === 'android' ? '10.0.2.2' : 'localhost'}:8081/v1` })!;
const IDENTITY = `${API}/identity`;
type Person = { personId: string; documentType: string; documentNumber: string; firstNames: string; lastNames: string; displayName: string; email: string; phone: string | null; category: 'ESTUDIANTE' | 'DOCENTE'; status: 'ACTIVO' | 'INACTIVO'; createdAt: string };
type Confirmation = { title: string; message: string; confirmLabel: string; destructive?: boolean; onConfirm: () => void };
const categories = ['ESTUDIANTE', 'DOCENTE'] as const;
const documentTypes = ['CC', 'TI', 'CE', 'PA'] as const;
const csrfHeaders = (token: string) => ({ 'X-CSRF-Token': token, ...(Platform.OS === 'web' ? {} : { 'X-SGA-Native-Client': 'true' }) });

export default function PeopleScreen() {
  const router = useRouter();
  const desktop = useWindowDimensions().width >= 1000;
  const [people, setPeople] = useState<Person[]>([]);
  const [totalPeople, setTotalPeople] = useState(0);
  const [page, setPage] = useState(0);
  const pageSize = 10;
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'TODOS' | Person['category']>('TODOS');
  const [status, setStatus] = useState<'TODOS' | Person['status']>('TODOS');
  const [csrf, setCsrf] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [saving, setSaving] = useState(false);
  const [documentType, setDocumentType] = useState<(typeof documentTypes)[number]>('CC');
  const [documentNumber, setDocumentNumber] = useState('');
  const [firstNames, setFirstNames] = useState('');
  const [lastNames, setLastNames] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [personCategory, setPersonCategory] = useState<Person['category']>('ESTUDIANTE');
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const query = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (search.trim()) params.set('search', search.trim());
    if (category !== 'TODOS') params.set('category', category);
    if (status !== 'TODOS') params.set('status', status);
    return params.toString();
  }, [search, category, status, page]);

  async function load() {
    setLoading(true);
    try {
      const session = await fetch(`${IDENTITY}/sessions/me`, { credentials: 'include' });
      if (!session.ok) { router.replace('/'); return; }
      const current = await session.json();
      if (current.role !== 'ADMINISTRADOR') { setMessage('Esta vista está disponible para administración.'); setLoading(false); return; }
      setCsrf(current.csrfToken);
      const response = await fetch(`${API}/people?${query}`, { credentials: 'include' });
      const payload = await response.json();
      if (!response.ok) throw new ServerMessage(payload.message ?? 'No se pudieron cargar las personas.');
      setPeople(payload.items ?? []); setTotalPeople(payload.total ?? payload.items.length); setMessage('');
    } catch (error) { setMessage(userMessage(error, 'No se pudo conectar con el servicio.')); }
    finally { setLoading(false); }
  }
  // Refresh people results when the search filters change.
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [query]);

  function openCreate() {
    setEditing(null); setDocumentType('CC'); setDocumentNumber(''); setFirstNames(''); setLastNames(''); setEmail(''); setPhone(''); setPersonCategory('ESTUDIANTE'); setShowForm(true);
  }
  function openEdit(person: Person) {
    setEditing(person); setDocumentType(person.documentType as (typeof documentTypes)[number]); setDocumentNumber(person.documentNumber); setFirstNames(person.firstNames); setLastNames(person.lastNames); setEmail(person.email); setPhone(person.phone ?? ''); setPersonCategory(person.category); setShowForm(true);
  }
  async function savePerson() {
    setSaving(true); setMessage('');
    try {
      const response = await fetch(editing ? `${API}/people/${editing.personId}` : `${API}/people`, {
        method: editing ? 'PATCH' : 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', ...csrfHeaders(csrf) },
        body: JSON.stringify({ documentType, documentNumber, firstNames, lastNames, email, phone: phone || null, category: personCategory }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new ServerMessage(payload?.message ?? 'No fue posible guardar la persona.');
      const aviso = editing ? 'Los datos de la persona se actualizaron.' : `Persona creada. Su identificador es ${payload.personId}.`;
      setShowForm(false); await load(); setMessage(aviso);
    } catch (error) { setMessage(userMessage(error, 'No se pudo guardar la persona.')); }
    finally { setSaving(false); }
  }
  async function toggleStatus(person: Person) {
    setMessage('');
    try {
      const response = await fetch(`${API}/people/${person.personId}/status`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json', ...csrfHeaders(csrf) }, body: JSON.stringify({ status: person.status === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO' }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new ServerMessage(payload?.message ?? 'No fue posible cambiar el estado.');
      const aviso = person.status === 'ACTIVO' ? 'Persona inactivada y acceso sincronizado.' : 'Persona reactivada.';
      await load(); setMessage(aviso);
    } catch (error) { setMessage(userMessage(error, 'No se pudo cambiar el estado.')); }
  }
  async function signOut() { try { const session = await fetch(`${IDENTITY}/sessions/me`, { credentials: 'include' }); const current = await session.json(); await fetch(`${IDENTITY}/sessions/current`, { method: 'DELETE', credentials: 'include', headers: csrfHeaders(current.csrfToken) }); } finally { router.replace('/'); } }

  return <EntranceView style={styles.root}>
    <View style={[styles.topbar,!desktop&&styles.topbarMobile]}><View style={styles.brand}><View style={styles.mark}><Text style={styles.markText}>S</Text></View><Text style={styles.brandTitle}>SGA</Text><Text style={styles.brandSub}>Administración</Text></View><View style={[styles.topActions, !desktop && styles.topActionsMobile]}><Text style={styles.adminPill}>ADMINISTRADORA</Text>{desktop && <Text style={styles.userName}>Laura Restrepo</Text>}<Pressable accessibilityRole="button" accessibilityLabel="Cerrar sesión" onPress={() => void signOut()}><Text style={styles.signOut}>Cerrar sesión</Text></Pressable></View></View>
    {!desktop && <AdminMobileNav active="people" />}
    <View style={[styles.layout, !desktop && styles.layoutMobile]}>
      {desktop && <View style={styles.sidebar}><SideGroup title="PERSONAS"/><SideLink label="Estudiantes" onPress={() => { setCategory('ESTUDIANTE'); router.replace('/people'); }}/><SideLink label="Docentes" onPress={() => { setCategory('DOCENTE'); router.replace('/people'); }}/><SideLink label="Cuentas y roles" onPress={() => router.push('/accounts')}/><SideGroup title="OFERTA ACADÉMICA"/><SideLink label="Períodos" onPress={() => router.push('/academic?section=periods')}/><SideLink label="Cursos" onPress={() => router.push('/academic?section=courses')}/><SideGroup title="MATRÍCULA"/><SideLink label="Matricular" onPress={() => router.push('/academic?section=enrollments')}/><SideLink label="Listas de clase" onPress={() => router.push('/academic?section=enrollments')}/><SideGroup title="PANEL"/><SideLink label="Resumen"/></View>}
      <ScrollView style={[styles.content,!desktop&&styles.contentMobile]} contentContainerStyle={[styles.contentInner, !desktop && styles.contentInnerMobile]} keyboardShouldPersistTaps="handled">
        <Text style={styles.breadcrumb}>Panel › Personas</Text>
        <View style={[styles.headingRow,!desktop&&styles.headingRowMobile]}><View style={styles.headingCopy}><Text accessibilityRole="header" style={styles.title}>Personas</Text><Text style={styles.subtitle}>Administra estudiantes y docentes de la institución.</Text></View><Pressable accessibilityRole="button" style={[styles.primaryButton,!desktop&&styles.primaryButtonMobile]} onPress={openCreate}><Text style={styles.primaryButtonText}>+ Nueva persona</Text></Pressable></View>
        <InfoBox title="Los datos personales se administran separados de las cuentas." text="Cada cuenta se vincula a una persona; desactivar una persona también revoca sus sesiones de acceso."/>
        {showForm && <View style={styles.card}><View style={styles.headingRow}><Text style={styles.sectionTitle}>{editing ? 'Editar persona' : 'Registrar persona'}</Text><Pressable accessibilityRole="button" onPress={() => setShowForm(false)}><Text style={styles.actionLink}>Cancelar</Text></Pressable></View>
          <View style={styles.chips}>{documentTypes.map(item => <Chip key={item} label={item} active={documentType === item} onPress={() => setDocumentType(item)}/>)}</View>
          <TextInput style={styles.input} accessibilityLabel="Número de documento" placeholder="Número de documento" keyboardType="numeric" value={documentNumber} onChangeText={setDocumentNumber}/>
          <View style={[styles.fields, !desktop && styles.fieldsMobile]}><TextInput style={[styles.input, styles.flex]} accessibilityLabel="Nombres" placeholder="Nombres" value={firstNames} onChangeText={setFirstNames}/><TextInput style={[styles.input, styles.flex]} accessibilityLabel="Apellidos" placeholder="Apellidos" value={lastNames} onChangeText={setLastNames}/></View>
          <View style={[styles.fields, !desktop && styles.fieldsMobile]}><TextInput style={[styles.input, styles.flex]} accessibilityLabel="Correo institucional" placeholder="Correo institucional" keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail}/><TextInput style={[styles.input, styles.flex]} accessibilityLabel="Teléfono (opcional)" placeholder="Teléfono (opcional)" keyboardType="phone-pad" value={phone} onChangeText={setPhone}/></View>
          <View style={styles.chips}>{categories.map(item => <Chip key={item} label={item === 'ESTUDIANTE' ? 'Estudiante' : 'Docente'} active={personCategory === item} onPress={() => setPersonCategory(item)}/>)}</View>
          <Pressable accessibilityRole="button" accessibilityLabel={editing ? 'Guardar cambios de la persona' : 'Registrar la persona'} style={[styles.primaryButton, saving && styles.disabled]} disabled={saving} onPress={() => void savePerson()}><Text style={styles.primaryButtonText}>{saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Registrar persona'}</Text></Pressable>
        </View>}
        <View style={[styles.card, styles.filters, !desktop && styles.filtersMobile]}><View style={styles.search}><Text style={styles.filterLabel}>Buscar por nombre, correo o documento</Text><TextInput style={styles.input} accessibilityLabel="Escribe para buscar…" placeholder="Escribe para buscar…" value={search} onChangeText={value=>{setSearch(value);setPage(0);}}/></View><View><Text style={styles.filterLabel}>Categoría</Text><View style={styles.chips}>{(['TODOS', ...categories] as const).map(item => <Chip key={item} label={item === 'TODOS' ? 'Todos' : item === 'ESTUDIANTE' ? 'Estudiante' : 'Docente'} active={category === item} onPress={() => {setCategory(item);setPage(0);}}/>)}</View></View></View>
        <View style={styles.filtersBottom}><Text style={styles.count}>{loading ? 'Cargando…' : `${totalPeople} personas`}</Text><View style={styles.chips}>{(['TODOS','ACTIVO','INACTIVO'] as const).map(item => <Chip key={item} label={item === 'TODOS' ? 'Todos los estados' : item === 'ACTIVO' ? 'Activos' : 'Inactivos'} active={status === item} onPress={() => {setStatus(item);setPage(0);}}/>)}</View></View>
        {message ? <Text accessibilityRole="alert" style={styles.notice}>{message}</Text> : null}
        {loading ? <ActivityIndicator accessibilityLabel="Cargando información" color="#286fc0" style={{margin:28}}/> : <View style={styles.table}><View style={styles.tableIntro}><Text style={styles.tableIntroText}>Registro institucional de personas</Text></View>{desktop && <View style={styles.header}><Text style={[styles.th,styles.colName]}>PERSONA</Text><Text style={[styles.th,styles.colDoc]}>DOCUMENTO</Text><Text style={[styles.th,styles.colCategory]}>CATEGORÍA</Text><Text style={[styles.th,styles.colStatus]}>ESTADO</Text><Text style={[styles.th,styles.colAction]}>ACCIONES</Text></View>}
          {people.map(person => <View key={person.personId} style={[styles.row,!desktop&&styles.rowMobile]}><View style={styles.colName}><Text style={styles.personName}>{person.displayName}</Text><Text style={styles.meta}>{person.email} · ID {person.personId}</Text></View>{desktop&&<Text style={[styles.colDoc,styles.cell]}>{person.documentType} {person.documentNumber}</Text>}<View style={styles.colCategory}><Text style={styles.category}>{person.category==='ESTUDIANTE'?'Estudiante':'Docente'}</Text>{!desktop&&<Text style={styles.meta}>{person.documentType} {person.documentNumber}</Text>}</View><View style={styles.colStatus}><Text accessibilityLabel={`Estado de ${person.displayName}: ${person.status==='ACTIVO'?'activa':'inactiva'}`} style={[styles.status,person.status==='ACTIVO'?styles.active:styles.inactive]}>{person.status==='ACTIVO'?'Activa':'Inactiva'}</Text></View><View style={[styles.colAction,!desktop&&styles.actionsMobile]}><Pressable accessibilityRole="button" accessibilityLabel={`Editar ${person.displayName}`} onPress={()=>openEdit(person)}><Text style={styles.actionLink}>Editar</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`${person.status==='ACTIVO'?'Desactivar':'Reactivar'} a ${person.displayName}`} onPress={()=>setConfirmation({ title: person.status === 'ACTIVO' ? 'Desactivar persona' : 'Reactivar persona', message: person.status === 'ACTIVO' ? `Se inactivará a ${person.displayName} y se revocarán sus sesiones de acceso.` : `Se habilitará nuevamente el acceso de ${person.displayName}.`, confirmLabel: person.status === 'ACTIVO' ? 'Desactivar' : 'Reactivar', destructive: person.status === 'ACTIVO', onConfirm: () => { setConfirmation(null); void toggleStatus(person); } })}><Text style={[styles.actionLink,person.status==='ACTIVO'&&styles.danger]}>{person.status==='ACTIVO'?'Desactivar':'Reactivar'}</Text></Pressable></View></View>)}
          {!people.length&&<Text style={styles.empty}>No hay personas para mostrar con estos filtros.</Text>}</View>}
        {!loading&&totalPeople>pageSize&&<View style={styles.pagination}><Text style={styles.paginationMeta}>Página {page+1} de {Math.ceil(totalPeople/pageSize)} · {totalPeople} registros</Text><View style={styles.paginationControls}><Pressable accessibilityRole="button" accessibilityLabel="Página anterior" disabled={page===0} onPress={()=>setPage(value=>Math.max(0,value-1))} style={[styles.pageButton,page===0&&styles.pageButtonDisabled]}><Text style={styles.pageButtonText}>‹ Anterior</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Página siguiente" disabled={(page+1)*pageSize>=totalPeople} onPress={()=>setPage(value=>value+1)} style={[styles.pageButton,(page+1)*pageSize>=totalPeople&&styles.pageButtonDisabled]}><Text style={styles.pageButtonText}>Siguiente ›</Text></Pressable></View></View>}
        <Text style={styles.footer}>Al inactivar una persona, sus cuentas asociadas y sesiones también se inactivan.</Text>
      </ScrollView>
    </View>
    <ConfirmDialog visible={confirmation !== null} title={confirmation?.title ?? ''} message={confirmation?.message ?? ''} confirmLabel={confirmation?.confirmLabel} destructive={confirmation?.destructive} onCancel={() => setConfirmation(null)} onConfirm={() => confirmation?.onConfirm()} />
  </EntranceView>;
}

function SideGroup({title}:{title:string}){return <Text style={styles.sideGroup}>{title}</Text>}
function SideLink({label,onPress}:{label:string;onPress?:()=>void}){return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.sideLink}><View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.sideDot}/><Text style={styles.sideText}>{label}</Text></Pressable>}
function Chip({label,active,onPress}:{label:string;active:boolean;onPress:()=>void}){return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:active}} onPress={onPress} style={[styles.chip,active&&styles.chipActive]}><Text style={[styles.chipText,active&&styles.chipTextActive]}>{label}</Text></Pressable>}
function InfoBox({title,text}:{title:string;text:string}){return <View style={styles.info}><Text style={styles.infoMark}>i</Text><View style={styles.infoContent}><Text style={styles.infoTitle}>{title}</Text><Text style={styles.infoText}>{text}</Text></View></View>}

const styles=StyleSheet.create({root:{flex:1,width:'100%',minWidth:0,backgroundColor:'#f3f6fb'},topbar:{width:'100%',minHeight:62,paddingHorizontal:24,backgroundColor:'#fff',flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderBottomColor:'#e4eaf2'},topbarMobile:{height:'auto',minHeight:96,paddingHorizontal:14,paddingVertical:10,flexDirection:'column',alignItems:'stretch',justifyContent:'center',gap:10},brand:{flexDirection:'row',alignItems:'center',gap:10,minWidth:0,flexWrap:'wrap'},mark:{width:34,height:34,borderRadius:11,backgroundColor:'#2172b9',alignItems:'center',justifyContent:'center',elevation:5},markText:{color:'#fff',fontWeight:'900',fontSize:15},brandTitle:{color:'#193354',fontWeight:'900',fontSize:16},brandSub:{color:'#77869c',fontSize:12},topActions:{flexDirection:'row',alignItems:'center',gap:16},topActionsMobile:{width:'100%',justifyContent:'space-between',flexWrap:'wrap',gap:8},adminPill:{color:'#2769b6',backgroundColor:'#eff6ff',borderColor:'#d9e9fc',overflow:'hidden',borderWidth:1,borderRadius:18,paddingHorizontal:11,paddingVertical:6,fontSize:10,fontWeight:'800'},userName:{color:'#586a82',fontSize:11},signOut:{color:'#77869c',fontSize:11},layout:{flex:1,flexDirection:'row'},layoutMobile:{width:'100%',flexDirection:'column'},sidebar:{width:212,paddingHorizontal:10,paddingVertical:16,backgroundColor:'#12243e',borderRightWidth:1,borderRightColor:'#0d1b30'},sideGroup:{marginTop:12,marginBottom:7,paddingHorizontal:7,color:'#8697ae',fontSize:8,fontWeight:'800',letterSpacing:1.2},sideLink:{height:36,flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:8,borderRadius:9},sideDot:{width:8,height:8,borderWidth:1,borderColor:'#8da1bc',borderRadius:5},sideText:{color:'#c0cad9',fontSize:11},content:{flex:1,minWidth:0},contentMobile:{width:'100%'},contentInner:{flexGrow:1,paddingHorizontal:26,paddingTop:22,width:'100%',minWidth:0,paddingBottom:30},contentInnerMobile:{paddingHorizontal:14,paddingTop:14,paddingBottom:24},breadcrumb:{marginBottom:12,color:'#8090a6',fontSize:10},headingRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,marginBottom:15},headingRowMobile:{alignItems:'stretch',flexDirection:'column',gap:10},headingCopy:{flex:1,minWidth:0},title:{color:'#1c304c',fontSize:25,fontWeight:'900',letterSpacing:-.8},subtitle:{marginTop:3,color:'#77869c',fontSize:12},primaryButton:{minHeight:40,paddingHorizontal:15,borderRadius:9,backgroundColor:'#1e4a80',alignItems:'center',justifyContent:'center',alignSelf:'flex-start'},primaryButtonMobile:{width:'100%',alignSelf:'stretch'},primaryButtonText:{color:'#fff',fontSize:11,fontWeight:'800'},disabled:{opacity:.6},info:{flexDirection:'row',gap:11,marginBottom:13,paddingHorizontal:14,paddingVertical:9,borderLeftWidth:3,borderLeftColor:'#3488d5',borderRadius:10,backgroundColor:'#e1edf9'},infoMark:{color:'#1e4a80',fontWeight:'900',fontSize:14},infoContent:{flex:1,minWidth:0},infoTitle:{color:'#1d3e69',fontSize:11,fontWeight:'800'},infoText:{marginTop:4,color:'#405c7c',fontSize:10,lineHeight:16},card:{marginBottom:10,padding:14,borderWidth:1,borderColor:'#e1e8f1',borderRadius:12,backgroundColor:'#fff'},sectionTitle:{color:'#203550',fontWeight:'800',fontSize:16},input:{minHeight:42,flex:1,paddingHorizontal:11,marginTop:7,marginBottom:7,borderWidth:1,borderColor:'#d9e2ee',borderRadius:8,backgroundColor:'#fff',color:'#253a57',fontSize:11,outlineOffset:2} as never,fields:{flexDirection:'row',gap:9},fieldsMobile:{flexDirection:'column'},flex:{flex:1},chips:{flexDirection:'row',flexWrap:'wrap',gap:6,marginVertical:6},chip:{borderWidth:1,borderColor:'#dbe4ef',borderRadius:18,paddingHorizontal:10,paddingVertical:7,backgroundColor:'#f9fbfd'},chipActive:{backgroundColor:'#e9f3ff',borderColor:'#b8d4f4'},chipText:{color:'#687b94',fontSize:9},chipTextActive:{color:'#1e5d9f',fontWeight:'800'},filters:{flexDirection:'row',alignItems:'flex-end',gap:15},filtersMobile:{flexDirection:'column',alignItems:'stretch'},search:{flex:1},filterLabel:{color:'#334761',fontWeight:'700',fontSize:10},filtersBottom:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap'},count:{color:'#596b82',fontSize:11},notice:{marginVertical:10,color:'#345979',fontSize:11},table:{flexGrow:1,marginTop:8,overflow:'hidden',borderWidth:1,borderColor:'#dfe7f1',borderRadius:13,backgroundColor:'#fff'},tableIntro:{paddingHorizontal:14,paddingVertical:9},tableIntroText:{color:'#6f7d91',fontSize:10},header:{flexDirection:'row',alignItems:'center',paddingVertical:11,paddingHorizontal:12,backgroundColor:'#f4f7fb',borderTopWidth:1,borderBottomWidth:1,borderColor:'#e1e8f1'},th:{color:'#75849a',fontSize:8,fontWeight:'800',letterSpacing:.5},row:{minHeight:46,flexDirection:'row',alignItems:'center',paddingHorizontal:12,paddingVertical:10,borderBottomWidth:1,borderBottomColor:'#e7edf4',gap:8},rowMobile:{flexWrap:'wrap'},colName:{flex:2.3},colDoc:{flex:1.4},colCategory:{flex:1},colStatus:{flex:.8},colAction:{width:156,flexGrow:0,flexShrink:0,flexDirection:'row',justifyContent:'space-between',gap:8},actionsMobile:{flex:1,justifyContent:'flex-start'},cell:{color:'#344860',fontSize:10},personName:{color:'#21344f',fontWeight:'700',fontSize:10},meta:{marginTop:4,color:'#8290a3',fontSize:9},category:{color:'#536a83',fontSize:10},status:{alignSelf:'flex-start',paddingHorizontal:9,paddingVertical:5,borderRadius:16,fontSize:9,fontWeight:'700',overflow:'hidden'},active:{color:'#27804a',backgroundColor:'#e8f6ed'},inactive:{color:'#69717c',backgroundColor:'#f0f2f4'},actionLink:{color:'#2469ac',fontSize:9,textDecorationLine:'underline'},danger:{color:'#af5861'},empty:{paddingVertical:56,paddingHorizontal:28,textAlign:'center',color:'#8190a5',fontSize:11},footer:{marginTop:13,color:'#8a97a9',fontSize:9},pagination:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:10,marginTop:12,paddingHorizontal:2},paginationMeta:{color:'#718099',fontSize:10},paginationControls:{flexDirection:'row',gap:7},pageButton:{minHeight:36,minWidth:92,alignItems:'center',justifyContent:'center',paddingHorizontal:11,borderWidth:1,borderColor:'#dbe4ef',borderRadius:8,backgroundColor:'#fff'},pageButtonDisabled:{opacity:.45},pageButtonText:{color:'#315f98',fontSize:10,fontWeight:'700'}});
